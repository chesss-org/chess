const K = 32;
// A game where one side never moved says nothing about strength.
const MIN_MOVES = 2;

export const isRated = (moves: unknown[]) => moves.length >= MIN_MOVES;

// Elo. The other player changes by the same number with the opposite sign.
export const ratingChange = (
  rating: number,
  opponentRating: number,
  score: 0 | 0.5 | 1,
): number => {
  const expected = 1 / (1 + 10 ** ((opponentRating - rating) / 400));
  return Math.round(K * (score - expected));
};
