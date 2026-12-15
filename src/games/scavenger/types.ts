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
  isOwn: boolean;
  playerId: string | null;
  playerName: string | null;
  votes: number | null;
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

export interface SessionCredentials {
  roomCode: string;
  playerId: string;
  sessionToken: string;
}

export type ServerMessage =
  | { type: 'STATE'; state: PublicRoomState }
  | { type: 'ERROR'; message: string }
  | { type: 'ROOM_CLOSED'; reason: string }
  | { type: 'PONG' };
