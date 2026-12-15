export type {
  JudgingMode,
  LeaderMode,
  PublicPlayer,
  PublicRoomState,
  PublicSubmission,
  RoomConfig,
  RoomPhase,
  RoundAward,
  RoundSummary,
  ServerMessage,
} from '../../src/games/scavenger/types';

import type { RoomConfig, RoomPhase, RoundSummary } from '../../src/games/scavenger/types';

export interface Player {
  id: string;
  sessionToken: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  score: number;
  joinedAt: number;
  disconnectedAt: number | null;
  spectatingRound: number | null;
}

export interface SubmissionMeta {
  id: string;
  playerId: string;
  roundNumber: number;
  serverReceivedAt: number;
  arrivalRank: number;
  isValid: boolean;
  contentType: 'image/jpeg' | 'image/webp' | 'image/png';
  byteSize: number;
}

export interface RoomState {
  roomCode: string;
  phase: RoomPhase;
  config: RoomConfig;
  roundNumber: number;
  rotationQueue: string[];
  rotationCursor: number;
  currentLeaderId: string | null;
  currentObjective: string | null;
  phaseEndsAt: number | null;
  players: Record<string, Player>;
  submissions: Record<string, SubmissionMeta>; // keyed by playerId
  votes: Record<string, string>; // voterPlayerId -> submissionId
  lastRoundSummary: RoundSummary | null;
  lastActivityAt: number;
  createdAt: number;
}

export type ClientMessage =
  | { type: 'UPDATE_CONFIG'; config: Partial<RoomConfig> }
  | { type: 'START_GAME' }
  | { type: 'SET_OBJECTIVE'; objective: string }
  | { type: 'CAST_VOTE'; submissionId: string }
  | { type: 'TOGGLE_SUBMISSION_VALID'; submissionId: string; isValid: boolean }
  | { type: 'LEADER_PICK_WINNER'; submissionId: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'END_GAME' }
  | { type: 'PLAY_AGAIN' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'CLOSE_ROOM' }
  | { type: 'PING' };
