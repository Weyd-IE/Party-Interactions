import { describe, expect, it } from 'vitest';
import {
  canCastVote,
  computeNextAlarmAt,
  createInitialRoomState,
  detectImageContentType,
  EMPTY_ROOM_MS,
  HOST_FAILOVER_MS,
  LEADER_DISCONNECT_GRACE_MS,
  pickNextLeader,
  pruneDisconnectedLobbyPlayers,
  readBodyUpTo,
  recomputeArrivalRanks,
  resolveRound,
  toPublicRoomState,
} from './roomEngine';
import type { Player } from './types';

function makePlayer(id: string, name: string, isHost = false, connected = true): Player {
  return {
    id,
    sessionToken: `tok-${id}`,
    name,
    isHost,
    connected,
    score: 0,
    joinedAt: Number(id.replace(/\D/g, '')) || 1,
    disconnectedAt: connected ? null : 1000,
    spectatingRound: null,
  };
}

describe('detectImageContentType', () => {
  it('accepts JPEG, PNG, and WebP magic bytes and rejects HTML/SVG', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const svg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');

    expect(detectImageContentType(jpeg)).toBe('image/jpeg');
    expect(detectImageContentType(png)).toBe('image/png');
    expect(detectImageContentType(webp)).toBe('image/webp');
    expect(detectImageContentType(svg)).toBeNull();
  });
});

describe('Scavenger Hunt rotation, voting, scoring, and anonymity', () => {
  it('rotates leaders fairly in alternating mode and skips disconnected players', () => {
    const p1 = makePlayer('p1', 'Alice', true, true);
    const p2 = makePlayer('p2', 'Bob', false, false); // disconnected
    const p3 = makePlayer('p3', 'Cara', false, true);
    const state = createInitialRoomState('ABCD', p1, 1000);
    state.players.p2 = p2;
    state.players.p3 = p3;
    state.rotationQueue = ['p1', 'p2', 'p3'];

    expect(pickNextLeader(state)).toBe('p1');
    expect(pickNextLeader(state)).toBe('p3'); // skips disconnected p2
    expect(pickNextLeader(state)).toBe('p1');
  });

  it('prevents self-voting and duplicate voting, and breaks ties by serverReceivedAt', () => {
    const p1 = makePlayer('p1', 'Alice', true);
    const p2 = makePlayer('p2', 'Bob');
    const p3 = makePlayer('p3', 'Cara');
    const state = createInitialRoomState('ABCD', p1, 1000);
    state.players.p2 = p2;
    state.players.p3 = p3;
    state.phase = 'JUDGING';
    state.roundNumber = 1;
    state.currentLeaderId = 'p1';
    state.currentObjective = 'A red mug';
    state.submissions = {
      p2: {
        id: 'sub-p2',
        playerId: 'p2',
        roundNumber: 1,
        serverReceivedAt: 2000,
        arrivalRank: 1,
        isValid: true,
        contentType: 'image/jpeg',
        byteSize: 1000,
      },
      p3: {
        id: 'sub-p3',
        playerId: 'p3',
        roundNumber: 1,
        serverReceivedAt: 2500,
        arrivalRank: 2,
        isValid: true,
        contentType: 'image/jpeg',
        byteSize: 1000,
      },
    };

    // Anonymized during voting, but viewer still knows which photo is their own
    const pubVoting = toPublicRoomState(state, 'p2');
    expect(pubVoting.submissions.every((s) => s.playerId === null && s.playerName === null)).toBe(
      true
    );
    expect(pubVoting.submissions.find((s) => s.id === 'sub-p2')?.isOwn).toBe(true);
    expect(pubVoting.submissions.find((s) => s.id === 'sub-p3')?.isOwn).toBe(false);

    // Self-vote blocked
    expect(canCastVote(state, 'p2', 'sub-p2').ok).toBe(false);

    // Valid votes resulting in 1-1 tie
    expect(canCastVote(state, 'p2', 'sub-p3').ok).toBe(true);
    state.votes.p2 = 'sub-p3';
    // Duplicate vote blocked
    expect(canCastVote(state, 'p2', 'sub-p3').ok).toBe(false);

    expect(canCastVote(state, 'p3', 'sub-p2').ok).toBe(true);
    state.votes.p3 = 'sub-p2';

    const summary = resolveRound(state);
    // Tie broken by earliest serverReceivedAt -> p2 wins (+100 winner + 30 1st)
    expect(summary.winnerPlayerId).toBe('p2');
    expect(state.players.p2.score).toBe(130);
    expect(state.players.p3.score).toBe(15); // 2nd valid submission bonus
  });

  it('excludes invalid submissions from winning and speed bonuses in leader_only mode', () => {
    const p1 = makePlayer('p1', 'Alice', true);
    const p2 = makePlayer('p2', 'Bob');
    const p3 = makePlayer('p3', 'Cara');
    const state = createInitialRoomState('ABCD', p1, 1000);
    state.players.p2 = p2;
    state.players.p3 = p3;
    state.config.judgingMode = 'leader_only';
    state.phase = 'JUDGING';
    state.roundNumber = 1;
    state.currentLeaderId = 'p1';
    state.submissions = {
      p2: {
        id: 'sub-p2',
        playerId: 'p2',
        roundNumber: 1,
        serverReceivedAt: 2000,
        arrivalRank: 1,
        isValid: false, // rejected by leader
        contentType: 'image/jpeg',
        byteSize: 1000,
      },
      p3: {
        id: 'sub-p3',
        playerId: 'p3',
        roundNumber: 1,
        serverReceivedAt: 2500,
        arrivalRank: 2,
        isValid: true,
        contentType: 'image/jpeg',
        byteSize: 1000,
      },
    };

    const summary = resolveRound(state, 'sub-p3');
    expect(summary.winnerPlayerId).toBe('p3');
    expect(state.players.p2.score).toBe(0);
    expect(state.players.p3.score).toBe(130); // winner + 1st valid
  });

  it('schedules alarms for host failover, leader_only judging disconnect, and empty rooms', () => {
    const now = 10_000;
    const host = makePlayer('p1', 'Alice', true, false);
    host.disconnectedAt = now;
    const p2 = makePlayer('p2', 'Bob', false, true);
    const state = createInitialRoomState('ABCD', host, now);
    state.players.p2 = p2;

    // Host disconnected in LOBBY -> alarm scheduled at host failover (+60s), not 30m idle
    expect(computeNextAlarmAt(state, 1, now)).toBe(now + HOST_FAILOVER_MS);

    // Leader disconnected in leader_only JUDGING -> alarm scheduled at 15s grace
    state.phase = 'JUDGING';
    state.config.judgingMode = 'leader_only';
    state.currentLeaderId = host.id;
    expect(computeNextAlarmAt(state, 1, now)).toBe(now + LEADER_DISCONNECT_GRACE_MS);

    // Empty room -> alarm scheduled at EMPTY_ROOM_MS
    p2.connected = false;
    expect(computeNextAlarmAt(state, 0, now)).toBe(now + EMPTY_ROOM_MS);
  });

  it('resolves cleanly with no winner when all submissions are marked invalid', () => {
    const p1 = makePlayer('p1', 'Alice', true);
    const p2 = makePlayer('p2', 'Bob');
    const state = createInitialRoomState('ABCD', p1, 1000);
    state.players.p2 = p2;
    state.config.judgingMode = 'leader_only';
    state.phase = 'JUDGING';
    state.roundNumber = 1;
    state.currentLeaderId = 'p1';
    state.submissions = {
      p2: {
        id: 'sub-p2',
        playerId: 'p2',
        roundNumber: 1,
        serverReceivedAt: 2000,
        arrivalRank: 1,
        isValid: false,
        contentType: 'image/jpeg',
        byteSize: 1000,
      },
    };

    const summary = resolveRound(state);
    expect(summary.winnerPlayerId).toBeNull();
    expect(state.players.p2.score).toBe(0);
  });

  it('recomputes arrival ranks when a player replaces their photo and prunes lobby ghosts', async () => {
    const subs = {
      p2: {
        id: 'sub-p2',
        playerId: 'p2',
        roundNumber: 1,
        serverReceivedAt: 3000, // replaced later than p3
        arrivalRank: 1,
        isValid: true,
        contentType: 'image/jpeg' as const,
        byteSize: 1000,
      },
      p3: {
        id: 'sub-p3',
        playerId: 'p3',
        roundNumber: 1,
        serverReceivedAt: 2000,
        arrivalRank: 2,
        isValid: true,
        contentType: 'image/jpeg' as const,
        byteSize: 1000,
      },
    };
    recomputeArrivalRanks(subs);
    expect(subs.p3.arrivalRank).toBe(1);
    expect(subs.p2.arrivalRank).toBe(2);

    // Streaming body cap rejects oversized chunked uploads without buffering past maxBytes
    const big = new Request('https://example.com/photos', {
      method: 'POST',
      body: new Uint8Array(50),
    });
    expect(await readBodyUpTo(big, 40)).toBeNull();

    const small = new Request('https://example.com/photos', {
      method: 'POST',
      body: new Uint8Array(30),
    });
    expect((await readBodyUpTo(small, 40))?.byteLength).toBe(30);

    // Lobby ghost pruning removes players disconnected >= 60s
    const host = makePlayer('p1', 'Alice', true, true);
    const ghost = makePlayer('p2', 'Ghost', false, false);
    ghost.disconnectedAt = 1000;
    const state = createInitialRoomState('ABCD', host, 1000);
    state.players.p2 = ghost;
    state.rotationQueue.push('p2');
    expect(pruneDisconnectedLobbyPlayers(state, 1000 + HOST_FAILOVER_MS)).toBe(true);
    expect(state.players.p2).toBeUndefined();
    expect(state.rotationQueue).toEqual(['p1']);
  });
});
