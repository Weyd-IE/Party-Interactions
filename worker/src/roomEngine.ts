import type {
  Player,
  PublicRoomState,
  RoomConfig,
  RoomState,
  RoundAward,
  RoundSummary,
  SubmissionMeta,
} from './types';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const MAX_PHOTO_BYTES = 400 * 1024;
export const PICK_OBJECTIVE_SEC = 60;
export const IDLE_LOBBY_MS = 30 * 60 * 1000;
export const EMPTY_ROOM_MS = 5 * 60 * 1000;
export const GAME_OVER_EXPIRE_MS = 10 * 60 * 1000;
export const HOST_FAILOVER_MS = 60 * 1000;
export const LEADER_DISCONNECT_GRACE_MS = 15 * 1000;
export const WINNER_POINTS = 100;
export const FIRST_SPEED_BONUS = 30;
export const SECOND_SPEED_BONUS = 15;

export const DEFAULT_CONFIG: RoomConfig = {
  leaderMode: 'alternating',
  judgingMode: 'voting',
  totalRounds: 5,
  huntDurationSec: 90,
  voteDurationSec: 45,
  maxPlayers: 16,
};

export function generateRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export function detectImageContentType(
  bytes: Uint8Array
): 'image/jpeg' | 'image/webp' | 'image/png' | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function createInitialRoomState(
  roomCode: string,
  host: Player,
  now: number
): RoomState {
  return {
    roomCode,
    phase: 'LOBBY',
    config: { ...DEFAULT_CONFIG },
    roundNumber: 0,
    rotationQueue: [host.id],
    rotationCursor: 0,
    currentLeaderId: null,
    currentObjective: null,
    phaseEndsAt: null,
    players: { [host.id]: host },
    submissions: {},
    votes: {},
    lastRoundSummary: null,
    lastActivityAt: now,
    createdAt: now,
  };
}

export function sanitizeConfigPatch(
  current: RoomConfig,
  patch: Partial<RoomConfig>
): RoomConfig {
  const clamp = (val: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(val)));

  return {
    leaderMode:
      patch.leaderMode === 'permanent' || patch.leaderMode === 'alternating'
        ? patch.leaderMode
        : current.leaderMode,
    judgingMode:
      patch.judgingMode === 'voting' || patch.judgingMode === 'leader_only'
        ? patch.judgingMode
        : current.judgingMode,
    totalRounds:
      typeof patch.totalRounds === 'number' && Number.isFinite(patch.totalRounds)
        ? clamp(patch.totalRounds, 1, 20)
        : current.totalRounds,
    huntDurationSec:
      typeof patch.huntDurationSec === 'number' && Number.isFinite(patch.huntDurationSec)
        ? clamp(patch.huntDurationSec, 30, 300)
        : current.huntDurationSec,
    voteDurationSec:
      typeof patch.voteDurationSec === 'number' && Number.isFinite(patch.voteDurationSec)
        ? clamp(patch.voteDurationSec, 15, 120)
        : current.voteDurationSec,
    maxPlayers:
      typeof patch.maxPlayers === 'number' && Number.isFinite(patch.maxPlayers)
        ? clamp(patch.maxPlayers, 2, 16)
        : current.maxPlayers,
  };
}

export function recomputeArrivalRanks(submissions: Record<string, SubmissionMeta>): void {
  const ordered = Object.values(submissions).sort(
    (a, b) => a.serverReceivedAt - b.serverReceivedAt || a.id.localeCompare(b.id)
  );
  ordered.forEach((sub, idx) => {
    sub.arrivalRank = idx + 1;
  });
}

export function pruneDisconnectedLobbyPlayers(state: RoomState, now: number): boolean {
  if (state.phase !== 'LOBBY') return false;
  let removed = false;
  for (const [id, p] of Object.entries(state.players)) {
    if (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= HOST_FAILOVER_MS) {
      delete state.players[id];
      removed = true;
    }
  }
  if (removed) {
    state.rotationQueue = state.rotationQueue.filter((id) => Boolean(state.players[id]));
  }
  return removed;
}

export async function readBodyUpTo(
  request: Request,
  maxBytes: number
): Promise<Uint8Array | null> {
  const stream = request.body;
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export function getHostPlayer(state: RoomState): Player | null {
  return Object.values(state.players).find((p) => p.isHost) ?? null;
}

export function promoteConnectedHostIfNeeded(state: RoomState, now: number): boolean {
  const host = getHostPlayer(state);
  if (
    host &&
    (host.connected || (host.disconnectedAt !== null && now - host.disconnectedAt < HOST_FAILOVER_MS))
  ) {
    return false;
  }
  const candidates = Object.values(state.players)
    .filter((p) => p.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt);
  if (candidates.length === 0) return false;

  for (const p of Object.values(state.players)) {
    p.isHost = false;
  }
  candidates[0].isHost = true;
  return true;
}

export function computeNextAlarmAt(
  state: RoomState,
  connectedCount: number,
  now: number
): number {
  const deadlines: number[] = [];

  if (state.phaseEndsAt && state.phaseEndsAt > now) {
    deadlines.push(state.phaseEndsAt);
  }

  if (connectedCount === 0) {
    deadlines.push(state.lastActivityAt + EMPTY_ROOM_MS);
  } else if (state.phase === 'GAME_OVER') {
    deadlines.push(state.lastActivityAt + GAME_OVER_EXPIRE_MS);
  } else {
    deadlines.push(state.lastActivityAt + IDLE_LOBBY_MS);
  }

  // Schedule host failover (and LOBBY ghost pruning) for disconnected players
  if (connectedCount > 0) {
    const host = getHostPlayer(state);
    if (host && !host.connected && host.disconnectedAt !== null) {
      deadlines.push(host.disconnectedAt + HOST_FAILOVER_MS);
    }
    if (state.phase === 'LOBBY') {
      for (const p of Object.values(state.players)) {
        if (!p.connected && p.disconnectedAt !== null) {
          deadlines.push(p.disconnectedAt + HOST_FAILOVER_MS);
        }
      }
    }
  }

  // Schedule leader skip/reassignment if current leader is disconnected during objective pick or leader_only judging
  const leaderCanBlock =
    state.phase === 'PICKING_OBJECTIVE' ||
    (state.phase === 'JUDGING' && state.config.judgingMode === 'leader_only');
  if (leaderCanBlock && state.currentLeaderId && connectedCount > 0) {
    const leader = state.players[state.currentLeaderId];
    if (leader && !leader.connected && leader.disconnectedAt !== null) {
      deadlines.push(leader.disconnectedAt + LEADER_DISCONNECT_GRACE_MS);
    }
  }

  return Math.max(Math.min(...deadlines), now + 1000);
}

export function pickNextLeader(state: RoomState): string | null {
  if (state.config.leaderMode === 'permanent') {
    const host = getHostPlayer(state);
    if (host && host.connected) return host.id;
    const connected = Object.values(state.players)
      .filter((p) => p.connected)
      .sort((a, b) => a.joinedAt - b.joinedAt);
    return connected[0]?.id ?? host?.id ?? null;
  }

  // Alternating mode: walk rotationQueue starting at rotationCursor, skipping disconnected players
  const queue = state.rotationQueue.filter((id) => Boolean(state.players[id]));
  if (queue.length === 0) return null;

  for (let offset = 0; offset < queue.length; offset++) {
    const idx = (state.rotationCursor + offset) % queue.length;
    const candidate = state.players[queue[idx]];
    if (candidate && candidate.connected) {
      state.rotationCursor = (idx + 1) % queue.length;
      return candidate.id;
    }
  }
  return queue[0];
}

export function getEligibleSubmitters(state: RoomState): Player[] {
  return Object.values(state.players).filter(
    (p) =>
      p.connected &&
      p.id !== state.currentLeaderId &&
      p.spectatingRound !== state.roundNumber
  );
}

export function getEligibleVoters(state: RoomState): Player[] {
  const validSubs = Object.values(state.submissions).filter((s) => s.isValid);
  return Object.values(state.players).filter((p) => {
    if (!p.connected || p.spectatingRound === state.roundNumber) return false;
    // A player can only vote if there is at least one valid submission that isn't their own
    return validSubs.some((s) => s.playerId !== p.id);
  });
}

export function canCastVote(
  state: RoomState,
  voterId: string,
  submissionId: string
): { ok: true } | { ok: false; error: string } {
  if (state.phase !== 'JUDGING' || state.config.judgingMode !== 'voting') {
    return { ok: false, error: 'Voting is not open right now.' };
  }
  const voter = state.players[voterId];
  if (!voter) return { ok: false, error: 'Player not found.' };
  if (voter.spectatingRound === state.roundNumber) {
    return { ok: false, error: 'Spectators cannot vote in this round.' };
  }
  if (state.votes[voterId]) {
    return { ok: false, error: 'You have already voted in this round.' };
  }
  const target = Object.values(state.submissions).find((s) => s.id === submissionId);
  if (!target || !target.isValid) {
    return { ok: false, error: 'Submission not found.' };
  }
  if (target.playerId === voterId) {
    return { ok: false, error: 'You cannot vote for your own photo.' };
  }
  return { ok: true };
}

export function resolveRound(
  state: RoomState,
  leaderWinnerSubmissionId?: string
): RoundSummary {
  const allSubs: SubmissionMeta[] = Object.values(state.submissions).sort(
    (a, b) => a.serverReceivedAt - b.serverReceivedAt || a.arrivalRank - b.arrivalRank
  );
  const validSubs = allSubs.filter((s) => s.isValid);

  // Count votes per submission
  const voteCounts = new Map<string, number>();
  for (const subId of Object.values(state.votes)) {
    voteCounts.set(subId, (voteCounts.get(subId) ?? 0) + 1);
  }

  let winnerSub: SubmissionMeta | null = null;
  if (validSubs.length === 1) {
    winnerSub = validSubs[0];
  } else if (validSubs.length > 1) {
    if (state.config.judgingMode === 'leader_only' && leaderWinnerSubmissionId) {
      winnerSub = validSubs.find((s) => s.id === leaderWinnerSubmissionId) ?? validSubs[0];
    } else {
      // Voting mode: highest votes, tie broken by earliest valid serverReceivedAt (then arrivalRank)
      const ranked = [...validSubs].sort((a, b) => {
        const va = voteCounts.get(a.id) ?? 0;
        const vb = voteCounts.get(b.id) ?? 0;
        if (vb !== va) return vb - va;
        if (a.serverReceivedAt !== b.serverReceivedAt) {
          return a.serverReceivedAt - b.serverReceivedAt;
        }
        return a.arrivalRank - b.arrivalRank;
      });
      winnerSub = ranked[0];
    }
  }

  const firstValidId = validSubs[0]?.id ?? null;
  const secondValidId = validSubs[1]?.id ?? null;

  const awards: RoundAward[] = allSubs.map((sub) => {
    const player = state.players[sub.playerId];
    let points = 0;
    const reasons: string[] = [];

    if (sub.isValid) {
      if (winnerSub && sub.id === winnerSub.id) {
        points += WINNER_POINTS;
        reasons.push(`Round winner (+${WINNER_POINTS})`);
      }
      if (sub.id === firstValidId) {
        points += FIRST_SPEED_BONUS;
        reasons.push(`1st submission (+${FIRST_SPEED_BONUS})`);
      } else if (sub.id === secondValidId) {
        points += SECOND_SPEED_BONUS;
        reasons.push(`2nd submission (+${SECOND_SPEED_BONUS})`);
      }
    } else {
      reasons.push('Marked invalid');
    }

    if (player && points > 0) {
      player.score += points;
    }

    return {
      playerId: sub.playerId,
      playerName: player?.name ?? 'Unknown',
      submissionId: sub.id,
      pointsAwarded: points,
      reasons,
      votes: voteCounts.get(sub.id) ?? 0,
      arrivalRank: sub.arrivalRank,
      isValid: sub.isValid,
    };
  });

  const winnerPlayer = winnerSub ? state.players[winnerSub.playerId] : null;
  const summary: RoundSummary = {
    roundNumber: state.roundNumber,
    objective: state.currentObjective ?? '',
    winnerSubmissionId: winnerSub?.id ?? null,
    winnerPlayerId: winnerSub?.playerId ?? null,
    winnerPlayerName: winnerPlayer?.name ?? null,
    awards,
  };

  state.lastRoundSummary = summary;
  return summary;
}

export function toPublicRoomState(state: RoomState, viewerId: string): PublicRoomState {
  const players = Object.values(state.players)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      connected: p.connected,
      score: p.score,
      hasSubmitted: Boolean(state.submissions[p.id]),
      hasVoted: Boolean(state.votes[p.id]),
      isSpectating: p.spectatingRound === state.roundNumber && state.phase !== 'LOBBY',
    }));

  const isAnonymousVoting =
    state.phase === 'JUDGING' && state.config.judgingMode === 'voting';
  const showResults = state.phase === 'ROUND_RESULTS' || state.phase === 'GAME_OVER';

  const voteCounts = new Map<string, number>();
  if (showResults) {
    for (const subId of Object.values(state.votes)) {
      voteCounts.set(subId, (voteCounts.get(subId) ?? 0) + 1);
    }
  }

  const submissions =
    state.phase === 'HUNTING'
      ? []
      : Object.values(state.submissions)
          .sort((a, b) => a.arrivalRank - b.arrivalRank)
          .map((s) => ({
            id: s.id,
            roundNumber: s.roundNumber,
            arrivalRank: s.arrivalRank,
            isValid: s.isValid,
            isOwn: s.playerId === viewerId,
            playerId: isAnonymousVoting ? null : s.playerId,
            playerName: isAnonymousVoting ? null : state.players[s.playerId]?.name ?? null,
            votes: showResults ? voteCounts.get(s.id) ?? 0 : null,
          }));

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    config: state.config,
    roundNumber: state.roundNumber,
    currentLeaderId: state.currentLeaderId,
    currentObjective: state.currentObjective,
    phaseEndsAt: state.phaseEndsAt,
    players,
    submissions,
    lastRoundSummary: state.lastRoundSummary,
    viewerId,
    viewerVoteSubmissionId: state.votes[viewerId] ?? null,
  };
}
