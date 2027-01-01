import { pairUp } from '../../src/tournaments/pairing.model';
import type { Candidate } from '../../src/tournaments/pairing.model';

const player = (userId: number, rest: Partial<Candidate> = {}): Candidate => ({
  userId,
  name: `p${userId}`,
  games: 0,
  whites: 0,
  lastOpponentId: null,
  ...rest,
});
const ids = (pairs: Candidate[][]) =>
  pairs.map((pair) => pair.map(({ userId }) => userId));

describe('pairUp', () => {
  it('should pair neighbours and leave the last one of an odd list', () => {
    const players = [1, 2, 3, 4, 5].map((id) => player(id));
    expect(ids(pairUp(players, false))).toStrictEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it('should skip the last opponent when somebody else is free', () => {
    const players = [
      player(1, { lastOpponentId: 2 }),
      player(2, { lastOpponentId: 1 }),
      player(3),
      player(4),
    ];
    expect(ids(pairUp(players, true))).toStrictEqual([
      [1, 3],
      [2, 4],
    ]);
  });

  it('should repeat a pair only when rematches are allowed', () => {
    const players = [
      player(1, { lastOpponentId: 2 }),
      player(2, { lastOpponentId: 1 }),
    ];
    expect(pairUp(players, false)).toStrictEqual([]);
    expect(ids(pairUp(players, true))).toStrictEqual([[1, 2]]);
  });

  it('should give white to the player who had it less often', () => {
    const players = [
      player(1, { games: 1, whites: 1 }),
      player(2, { games: 1, whites: 0 }),
    ];
    expect(ids(pairUp(players, false))).toStrictEqual([[2, 1]]);
  });
});
