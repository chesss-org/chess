export type Verdict = 'mistake' | 'blunder';

// How sure a win is, from -1 to 1. The curve and both limits below are from Lichess, fitted to real games:
// losing a pawn matters in an equal position, and not with an extra queen.
const chance = (centipawns: number) =>
  2 / (1 + Math.exp(-0.00368208 * centipawns)) - 1;

const BLUNDER = 0.3;
const MISTAKE = 0.2;

// Both scores are for the player who moved: with the best move, and after the move played.
export const judge = (best: number, played: number): Verdict | null => {
  const lost = chance(best) - chance(played);
  if (lost >= BLUNDER) return 'blunder';
  return lost >= MISTAKE ? 'mistake' : null;
};
