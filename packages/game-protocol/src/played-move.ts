import type { CompletedMove, Move, PlayedMove } from '@chess/contract';

// A move as the game stores it, in Redis and in Postgres.
export type StoredMove = Move & CompletedMove;

export const playedMoves = (moves: StoredMove[]): PlayedMove[] =>
  moves.map(({ side, figure, from, to, ...effect }) => ({
    update: { side, figure, prevCell: from, cell: to },
    effect: {
      mate: effect.mate ?? null,
      shah: effect.shah ?? null,
      strike: effect.strike ?? null,
      stalemate: effect.stalemate ?? false,
      castling: effect.castling ?? null,
      promotedTo: effect.promotedTo ?? null,
    },
  }));
