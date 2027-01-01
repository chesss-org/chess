import { isRated, ratingChange } from '../../src/game-history/rating.model';

describe('rating', () => {
  it.each([
    [1200, 1200, 1, 16],
    [1200, 1200, 0.5, 0],
    [1200, 1200, 0, -16],
    [1200, 1600, 1, 29],
    [1600, 1200, 1, 3],
    [1600, 1200, 0.5, -13],
  ] as const)(
    'should change %i against %i with score %d by %i',
    (own, opponent, score, change) => {
      expect(ratingChange(own, opponent, score)).toBe(change);
    },
  );

  it('should not rate a game that ended before both sides moved', () => {
    expect(isRated([{}])).toBe(false);
    expect(isRated([{}, {}])).toBe(true);
  });
});
