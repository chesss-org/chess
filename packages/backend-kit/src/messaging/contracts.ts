export type GameEndReason =
  'surrender' | 'timeout' | 'draw' | 'mate' | 'stalemate' | 'playerLeave';

export type GameEndedPlayer = {
  userId: number;
  name: string;
  side: 'w' | 'b';
  authorized: boolean;
  isWinner: boolean;
};

export type GameEndedEvent = {
  matchId: string;
  gameId: number;
  tournamentId?: number;
  reason: GameEndReason;
  isDraw: boolean;
  endedAt: string;
  config: {
    side: 'w' | 'b' | 'rand';
    time: number;
    timeIncrement: number;
    bet: number;
  };
  moves: unknown[];
  players: GameEndedPlayer[];
};
