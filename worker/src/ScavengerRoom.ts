import { DurableObject } from 'cloudflare:workers';
import {
  canCastVote,
  createInitialRoomState,
  detectImageContentType,
  getEligibleSubmitters,
  getEligibleVoters,
  MAX_PHOTO_BYTES,
  PICK_OBJECTIVE_SEC,
  pickNextLeader,
  promoteConnectedHostIfNeeded,
  resolveRound,
  sanitizeConfigPatch,
  toPublicRoomState,
} from './roomEngine';
import type { ClientMessage, Player, RoomState, ServerMessage } from './types';

const IDLE_LOBBY_MS = 30 * 60 * 1000;
const EMPTY_ROOM_MS = 5 * 60 * 1000;
const GAME_OVER_EXPIRE_MS = 10 * 60 * 1000;
const LEADER_DISCONNECT_GRACE_MS = 15 * 1000;

interface SocketAttachment {
  playerId: string;
}

export class ScavengerRoom extends DurableObject<unknown> {
  private state: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          state_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS photos (
          id TEXT PRIMARY KEY,
          round_number INTEGER NOT NULL,
          content_type TEXT NOT NULL,
          data BLOB NOT NULL
        );
      `);
      const row = this.ctx.storage.sql
        .exec<{ state_json: string }>('SELECT state_json FROM room_meta WHERE id = 1')
        .toArray()[0];
      if (row) {
        this.state = JSON.parse(row.state_json) as RoomState;
      }
    });
  }

  private persistState(): void {
    if (!this.state) return;
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_meta (id, state_json) VALUES (1, ?)',
      JSON.stringify(this.state)
    );
  }

  private clearPhotos(): void {
    this.ctx.storage.sql.exec('DELETE FROM photos');
  }

  private getConnectedCount(): number {
    return this.ctx.getWebSockets().length;
  }

  private async scheduleNextAlarm(): Promise<void> {
    if (!this.state) return;
    const now = Date.now();
    const deadlines: number[] = [];

    if (this.state.phaseEndsAt && this.state.phaseEndsAt > now) {
      deadlines.push(this.state.phaseEndsAt);
    }

    if (this.getConnectedCount() === 0) {
      deadlines.push(this.state.lastActivityAt + EMPTY_ROOM_MS);
    } else if (this.state.phase === 'GAME_OVER') {
      deadlines.push(this.state.lastActivityAt + GAME_OVER_EXPIRE_MS);
    } else {
      deadlines.push(this.state.lastActivityAt + IDLE_LOBBY_MS);
    }

    // If current leader is disconnected during objective pick, check after 15s grace
    if (this.state.phase === 'PICKING_OBJECTIVE' && this.state.currentLeaderId) {
      const leader = this.state.players[this.state.currentLeaderId];
      if (leader && !leader.connected && leader.disconnectedAt) {
        deadlines.push(leader.disconnectedAt + LEADER_DISCONNECT_GRACE_MS);
      }
    }

    const earliest = Math.min(...deadlines);
    await this.ctx.storage.setAlarm(Math.max(earliest, now + 1000));
  }

  private sendToSocket(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket already closed
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      this.sendToSocket(ws, {
        type: 'STATE',
        state: toPublicRoomState(this.state, att.playerId),
      });
    }
  }

  private async destroyRoom(reason: string): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      this.sendToSocket(ws, { type: 'ROOM_CLOSED', reason });
      try {
        ws.close(1000, reason);
      } catch {
        // Ignore close errors
      }
    }
    this.state = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private authenticateToken(token: string | null): Player | null {
    if (!this.state || !token) return null;
    return (
      Object.values(this.state.players).find((p) => p.sessionToken === token) ?? null
    );
  }

  private startNextRound(now: number): void {
    if (!this.state) return;
    this.clearPhotos();
    this.state.submissions = {};
    this.state.votes = {};
    this.state.currentObjective = null;

    if (this.state.roundNumber >= this.state.config.totalRounds) {
      this.state.phase = 'GAME_OVER';
      this.state.phaseEndsAt = null;
      this.state.lastActivityAt = now;
      return;
    }

    this.state.roundNumber += 1;
    // Clear spectator flags for the new round
    for (const p of Object.values(this.state.players)) {
      p.spectatingRound = null;
    }
    this.state.currentLeaderId = pickNextLeader(this.state);
    this.state.phase = 'PICKING_OBJECTIVE';
    this.state.phaseEndsAt = now + PICK_OBJECTIVE_SEC * 1000;
    this.state.lastActivityAt = now;
  }

  private enterJudgingOrResults(now: number): void {
    if (!this.state) return;
    const subCount = Object.keys(this.state.submissions).length;

    if (subCount === 0) {
      resolveRound(this.state);
      this.state.phase = 'ROUND_RESULTS';
      this.state.phaseEndsAt = null;
      this.state.lastActivityAt = now;
      return;
    }

    // In voting mode with only 1 submission, auto-award so the lone submitter cannot deadlock
    if (subCount === 1 && this.state.config.judgingMode === 'voting') {
      resolveRound(this.state);
      this.state.phase = 'ROUND_RESULTS';
      this.state.phaseEndsAt = null;
      this.state.lastActivityAt = now;
      return;
    }

    this.state.phase = 'JUDGING';
    this.state.phaseEndsAt =
      this.state.config.judgingMode === 'voting'
        ? now + this.state.config.voteDurationSec * 1000
        : null;
    this.state.lastActivityAt = now;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Initialize a new room
    if (request.method === 'POST' && pathname.endsWith('/init')) {
      if (this.state) {
        return Response.json({ error: 'Room already exists.' }, { status: 409 });
      }
      const body = (await request.json()) as { roomCode: string; displayName: string };
      const name = (body.displayName ?? '').trim().slice(0, 20);
      if (!name) {
        return Response.json({ error: 'Display name is required.' }, { status: 400 });
      }
      const now = Date.now();
      const host: Player = {
        id: crypto.randomUUID(),
        sessionToken: crypto.randomUUID(),
        name,
        isHost: true,
        connected: false,
        score: 0,
        joinedAt: now,
        disconnectedAt: null,
        spectatingRound: null,
      };
      this.state = createInitialRoomState(body.roomCode, host, now);
      this.persistState();
      await this.scheduleNextAlarm();

      return Response.json({
        roomCode: this.state.roomCode,
        playerId: host.id,
        sessionToken: host.sessionToken,
        state: toPublicRoomState(this.state, host.id),
      });
    }

    // 2. Join an existing room
    if (request.method === 'POST' && pathname.endsWith('/join')) {
      if (!this.state) {
        return Response.json({ error: 'Room not found.' }, { status: 404 });
      }
      if (this.state.phase === 'GAME_OVER') {
        return Response.json({ error: 'This game has already ended.' }, { status: 400 });
      }
      const currentCount = Object.keys(this.state.players).length;
      if (currentCount >= this.state.config.maxPlayers) {
        return Response.json({ error: 'This room is full.' }, { status: 400 });
      }

      const body = (await request.json()) as { displayName: string };
      const name = (body.displayName ?? '').trim().slice(0, 20);
      if (!name) {
        return Response.json({ error: 'Display name is required.' }, { status: 400 });
      }

      const now = Date.now();
      const player: Player = {
        id: crypto.randomUUID(),
        sessionToken: crypto.randomUUID(),
        name,
        isHost: false,
        connected: false,
        score: 0,
        joinedAt: now,
        disconnectedAt: null,
        spectatingRound: this.state.phase === 'LOBBY' ? null : this.state.roundNumber,
      };
      this.state.players[player.id] = player;
      this.state.rotationQueue.push(player.id);
      this.state.lastActivityAt = now;
      this.persistState();
      this.broadcastState();
      await this.scheduleNextAlarm();

      return Response.json({
        roomCode: this.state.roomCode,
        playerId: player.id,
        sessionToken: player.sessionToken,
        state: toPublicRoomState(this.state, player.id),
      });
    }

    // 3. WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      if (!this.state) {
        return new Response('Room not found.', { status: 404 });
      }
      const token = url.searchParams.get('token');
      const player = this.authenticateToken(token);
      if (!player) {
        return new Response('Unauthorized.', { status: 403 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      // Close any previous stale socket for this same player
      for (const existing of this.ctx.getWebSockets()) {
        const att = existing.deserializeAttachment() as SocketAttachment | null;
        if (att?.playerId === player.id) {
          try {
            existing.close(1000, 'Reconnected');
          } catch {
            // Ignore
          }
        }
      }

      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ playerId: player.id } satisfies SocketAttachment);

      player.connected = true;
      player.disconnectedAt = null;
      this.state.lastActivityAt = Date.now();
      this.persistState();
      this.broadcastState();
      await this.scheduleNextAlarm();

      return new Response(null, { status: 101, webSocket: client });
    }

    // 4. Upload temporary photo
    if (request.method === 'POST' && pathname.endsWith('/photos')) {
      if (!this.state) {
        return Response.json({ error: 'Room not found.' }, { status: 404 });
      }
      const authHeader = request.headers.get('Authorization') ?? '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const player = this.authenticateToken(token);
      if (!player) {
        return Response.json({ error: 'Unauthorized.' }, { status: 403 });
      }
      if (this.state.phase !== 'HUNTING') {
        return Response.json({ error: 'Submissions are closed.' }, { status: 400 });
      }
      if (player.id === this.state.currentLeaderId) {
        return Response.json(
          { error: 'The round leader cannot submit a photo.' },
          { status: 400 }
        );
      }
      if (player.spectatingRound === this.state.roundNumber) {
        return Response.json(
          { error: 'You will join as a player on the next round.' },
          { status: 400 }
        );
      }

      const buffer = await request.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_PHOTO_BYTES) {
        return Response.json(
          { error: 'Photo must be under 400 KB.' },
          { status: 413 }
        );
      }
      const bytes = new Uint8Array(buffer);
      const contentType = detectImageContentType(bytes);
      if (!contentType) {
        return Response.json(
          { error: 'Only JPEG, WebP, or PNG images are supported.' },
          { status: 415 }
        );
      }

      const now = Date.now();
      const existing = this.state.submissions[player.id];
      const submissionId = existing?.id ?? crypto.randomUUID();
      const arrivalRank =
        existing?.arrivalRank ?? Object.keys(this.state.submissions).length + 1;

      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO photos (id, round_number, content_type, data) VALUES (?, ?, ?, ?)',
        submissionId,
        this.state.roundNumber,
        contentType,
        bytes
      );

      this.state.submissions[player.id] = {
        id: submissionId,
        playerId: player.id,
        roundNumber: this.state.roundNumber,
        serverReceivedAt: existing?.serverReceivedAt ?? now,
        arrivalRank,
        isValid: true,
        contentType,
        byteSize: bytes.byteLength,
      };
      this.state.lastActivityAt = now;

      // If all eligible connected players have submitted, advance immediately to judging
      const eligible = getEligibleSubmitters(this.state);
      const allSubmitted =
        eligible.length > 0 && eligible.every((p) => Boolean(this.state!.submissions[p.id]));
      if (allSubmitted) {
        this.enterJudgingOrResults(now);
      }

      this.persistState();
      this.broadcastState();
      await this.scheduleNextAlarm();

      return Response.json({ submissionId, arrivalRank });
    }

    // 5. Fetch temporary photo (room-scoped, authenticated, no-store)
    const photoMatch = pathname.match(/\/photos\/([a-zA-Z0-9-]+)$/);
    if (request.method === 'GET' && photoMatch) {
      if (!this.state) {
        return new Response('Not found', { status: 404 });
      }
      const authHeader = request.headers.get('Authorization') ?? '';
      const token =
        (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ??
        url.searchParams.get('token');
      const player = this.authenticateToken(token);
      if (!player) {
        return new Response('Forbidden', { status: 403 });
      }

      const photoId = photoMatch[1];
      const row = this.ctx.storage.sql
        .exec<{ content_type: string; data: ArrayBuffer }>(
          'SELECT content_type, data FROM photos WHERE id = ?',
          photoId
        )
        .toArray()[0];

      if (!row) {
        return new Response('Not found', { status: 404 });
      }

      return new Response(row.data, {
        status: 200,
        headers: {
          'Content-Type': row.content_type,
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          Pragma: 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (!this.state || typeof rawMessage !== 'string') return;
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    const player = this.state.players[att.playerId];
    if (!player) return;

    let msg: ClientMessage;
    try {
      msg = JSON.parse(rawMessage) as ClientMessage;
    } catch {
      return;
    }

    const now = Date.now();
    this.state.lastActivityAt = now;

    switch (msg.type) {
      case 'PING': {
        this.sendToSocket(ws, { type: 'PONG' });
        return;
      }

      case 'UPDATE_CONFIG': {
        if (!player.isHost || this.state.phase !== 'LOBBY') {
          this.sendToSocket(ws, {
            type: 'ERROR',
            message: 'Only the host can change settings in the lobby.',
          });
          return;
        }
        this.state.config = sanitizeConfigPatch(this.state.config, msg.config);
        break;
      }

      case 'START_GAME': {
        if (!player.isHost || this.state.phase !== 'LOBBY') return;
        const connectedCount = Object.values(this.state.players).filter((p) => p.connected).length;
        if (connectedCount < 2) {
          this.sendToSocket(ws, {
            type: 'ERROR',
            message: 'At least 2 connected players are needed to start.',
          });
          return;
        }
        for (const p of Object.values(this.state.players)) {
          p.score = 0;
        }
        this.state.roundNumber = 0;
        this.state.rotationCursor = 0;
        this.state.lastRoundSummary = null;
        this.startNextRound(now);
        break;
      }

      case 'SET_OBJECTIVE': {
        if (
          this.state.phase !== 'PICKING_OBJECTIVE' ||
          this.state.currentLeaderId !== player.id
        ) {
          return;
        }
        const objective = (msg.objective ?? '').trim().slice(0, 120);
        if (!objective) {
          this.sendToSocket(ws, {
            type: 'ERROR',
            message: 'Please enter an item to find.',
          });
          return;
        }
        this.state.currentObjective = objective;
        this.state.phase = 'HUNTING';
        this.state.phaseEndsAt = now + this.state.config.huntDurationSec * 1000;
        break;
      }

      case 'CAST_VOTE': {
        const check = canCastVote(this.state, player.id, msg.submissionId);
        if (!check.ok) {
          this.sendToSocket(ws, { type: 'ERROR', message: check.error });
          return;
        }
        this.state.votes[player.id] = msg.submissionId;

        const eligibleVoters = getEligibleVoters(this.state);
        const allVoted =
          eligibleVoters.length > 0 &&
          eligibleVoters.every((p) => Boolean(this.state!.votes[p.id]));
        if (allVoted) {
          resolveRound(this.state);
          this.state.phase = 'ROUND_RESULTS';
          this.state.phaseEndsAt = null;
        }
        break;
      }

      case 'TOGGLE_SUBMISSION_VALID': {
        if (
          this.state.phase !== 'JUDGING' ||
          this.state.config.judgingMode !== 'leader_only' ||
          this.state.currentLeaderId !== player.id
        ) {
          return;
        }
        const sub = Object.values(this.state.submissions).find(
          (s) => s.id === msg.submissionId
        );
        if (sub) {
          sub.isValid = Boolean(msg.isValid);
        }
        break;
      }

      case 'LEADER_PICK_WINNER': {
        if (
          this.state.phase !== 'JUDGING' ||
          this.state.config.judgingMode !== 'leader_only' ||
          this.state.currentLeaderId !== player.id
        ) {
          return;
        }
        resolveRound(this.state, msg.submissionId);
        this.state.phase = 'ROUND_RESULTS';
        this.state.phaseEndsAt = null;
        break;
      }

      case 'NEXT_ROUND': {
        if (this.state.phase !== 'ROUND_RESULTS') return;
        if (!player.isHost && player.id !== this.state.currentLeaderId) return;
        this.startNextRound(now);
        break;
      }

      case 'END_GAME': {
        if (!player.isHost) return;
        this.clearPhotos();
        this.state.submissions = {};
        this.state.votes = {};
        this.state.phase = 'GAME_OVER';
        this.state.phaseEndsAt = null;
        break;
      }

      case 'PLAY_AGAIN': {
        if (!player.isHost || this.state.phase !== 'GAME_OVER') return;
        this.clearPhotos();
        for (const p of Object.values(this.state.players)) {
          p.score = 0;
          p.spectatingRound = null;
        }
        this.state.phase = 'LOBBY';
        this.state.roundNumber = 0;
        this.state.currentLeaderId = null;
        this.state.currentObjective = null;
        this.state.submissions = {};
        this.state.votes = {};
        this.state.lastRoundSummary = null;
        this.state.phaseEndsAt = null;
        break;
      }

      case 'CLOSE_ROOM': {
        if (!player.isHost) return;
        await this.destroyRoom('The host closed the room.');
        return;
      }
    }

    this.persistState();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    if (!this.state) return;
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    const player = this.state.players[att.playerId];
    if (!player) return;

    // Only mark disconnected if no other socket is open for this player
    const stillConnected = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
      return otherAtt?.playerId === player.id;
    });

    if (!stillConnected) {
      const now = Date.now();
      player.connected = false;
      player.disconnectedAt = now;
      this.state.lastActivityAt = now;
      this.persistState();
      this.broadcastState();
      await this.scheduleNextAlarm();
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  async alarm(): Promise<void> {
    if (!this.state) return;
    const now = Date.now();

    // 1. Expiration & cleanup checks
    if (
      this.getConnectedCount() === 0 &&
      now >= this.state.lastActivityAt + EMPTY_ROOM_MS
    ) {
      await this.destroyRoom('Room expired after inactivity.');
      return;
    }
    if (
      this.state.phase === 'GAME_OVER' &&
      now >= this.state.lastActivityAt + GAME_OVER_EXPIRE_MS
    ) {
      await this.destroyRoom('Room expired.');
      return;
    }
    if (now >= this.state.lastActivityAt + IDLE_LOBBY_MS) {
      await this.destroyRoom('Room expired after inactivity.');
      return;
    }

    // 2. Host transfer if host disconnected >60s
    promoteConnectedHostIfNeeded(this.state, now);

    // 3. Disconnected leader skip during PICKING_OBJECTIVE
    if (this.state.phase === 'PICKING_OBJECTIVE' && this.state.currentLeaderId) {
      const leader = this.state.players[this.state.currentLeaderId];
      const leaderTimedOut =
        this.state.phaseEndsAt !== null && now >= this.state.phaseEndsAt;
      const leaderOfflinePastGrace =
        leader &&
        !leader.connected &&
        leader.disconnectedAt !== null &&
        now >= leader.disconnectedAt + LEADER_DISCONNECT_GRACE_MS;

      if (leaderTimedOut || leaderOfflinePastGrace) {
        this.state.currentLeaderId = pickNextLeader(this.state);
        this.state.phaseEndsAt = now + PICK_OBJECTIVE_SEC * 1000;
        this.state.lastActivityAt = now;
      }
    }

    // 4. Phase timer expirations
    if (this.state.phaseEndsAt !== null && now >= this.state.phaseEndsAt) {
      if (this.state.phase === 'HUNTING') {
        this.enterJudgingOrResults(now);
      } else if (this.state.phase === 'JUDGING') {
        resolveRound(this.state);
        this.state.phase = 'ROUND_RESULTS';
        this.state.phaseEndsAt = null;
        this.state.lastActivityAt = now;
      }
    }

    this.persistState();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }
}
