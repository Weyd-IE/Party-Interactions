export type RoomPhase =
  | 'LOBBY'
  | 'PICKING_OBJECTIVE'
  | 'HUNTING'
  | 'JUDGING'
  | 'ROUND_RESULTS'
  | 'GAME_OVER';

export type LeaderMode = 'permanent' | 'alternating';
export type JudgingMode = 'voting' | 'leader_only';

export interface RoomConfig {
  leaderMode: LeaderMode;
  judgingMode: JudgingMode;
  totalRounds: number;
  huntDurationSec: number;
  voteDurationSec: number;
  maxPlayers: number;
}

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

export interface RoundAward {
  playerId: string;
  playerName: string;
  submissionId: string;
  pointsAwarded: number;
  reasons: string[];
  votes: number;
  arrivalRank: number;
  isValid: boolean;
}

export interface RoundSummary {
  roundNumber: number;
  objective: string;
  winnerSubmissionId: string | null;
  winnerPlayerId: string | null;
  winnerPlayerName: string | null;
  awards: RoundAward[];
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

export interface PublicPlayer {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  score: number;
  hasSubmitted: boolean;
  hasVoted: boolean;
  isSpectating: boolean;
}

export interface PublicSubmission {
  id: string;
  roundNumber: number;
  arrivalRank: number;
  isValid: boolean;
  playerId: string | null; // null while anonymized during Voting Mode
  playerName: string | null;
  votes: number | null; // null until ROUND_RESULTS
}

export interface PublicRoomState {
  roomCode: string;
  phase: RoomPhase;
  config: RoomConfig;
  roundNumber: number;
  currentLeaderId: string | null;
  currentObjective: string | null;
  phaseEndsAt: number | null;
  players: PublicPlayer[];
  submissions: PublicSubmission[];
  lastRoundSummary: RoundSummary | null;
  viewerId: string;
  viewerVoteSubmissionId: string | null;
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
  | { type: 'CLOSE_ROOM' }
  | { type: 'PING' };

export type ServerMessage =
  | { type: 'STATE'; state: PublicRoomState }
  | { type: 'ERROR'; message: string }
  | { type: 'ROOM_CLOSED'; reason: string }
  | { type: 'PONG' };
