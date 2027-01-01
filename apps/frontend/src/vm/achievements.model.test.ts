import { test } from 'node:test';
import assert from 'node:assert/strict';
import { achievements, bestStreak, isEarned } from './achievements.model.ts';
import { anonProfile, type GameRow, type Profile } from './profile.model.ts';

const game = (id: number, ratingChange: number | null): GameRow => ({
  id,
  time: 5,
  inc: 0,
  sidepick: 'w',
  ratingChange,
});

const profile = (changes: Partial<Profile> = {}): Profile => ({
  ...anonProfile(1, []),
  ...changes,
});

const earned = (...args: Parameters<typeof achievements>) =>
  achievements(...args)
    .filter(isEarned)
    .map(({ title }) => title);

test('a new player has no badges', () => {
  assert.deepEqual(earned(profile(), null), []);
});

test('wins earn badges at 1 and 10', () => {
  assert.deepEqual(earned(profile({ wins: 1 }), null), ['First win']);
  assert.deepEqual(earned(profile({ wins: 10 }), null), [
    'First win',
    'Regular',
  ]);
});

test('a rating badge stays after the rating falls', () => {
  // 1200, 1290, 1310, unrated, 1250
  const games = [90, 20, null, -60].map((change, i) => game(i, change));
  assert.deepEqual(earned(profile({ rating: 1250, games }), null), ['Climber']);
});

test('the best puzzle streak counts, not the current one', () => {
  assert.equal(bestStreak({ day: 9, streak: 1, best: 7 }), 7);
  assert.deepEqual(earned(profile(), { day: 9, streak: 1, best: 7 }), [
    'Warmed up',
    'Full week',
  ]);
});

test('a streak saved before the best one existed still counts', () => {
  assert.equal(bestStreak({ day: 9, streak: 4 }), 4);
});
