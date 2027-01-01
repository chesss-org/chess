import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES, dayOf, puzzleOf } from './puzzle.model.ts';
import { PuzzleVm } from './puzzle.vm.ts';
import type { PuzzleProgress } from '../data/puzzle.store.ts';

const DAY = 24 * 3600 * 1000;
const NOW = 20_000 * DAY;

const fakeStore = (saved: PuzzleProgress | null = null) => ({
  get: () => saved,
  save: (progress: PuzzleProgress) => void (saved = progress),
});

const play = (vm: PuzzleVm, uci: string) => {
  vm.click(uci.slice(0, 2));
  vm.click(uci.slice(2));
};

test('every puzzle can be solved on the board', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (let day = 0; day < PUZZLES; day++) {
    const vm = new PuzzleVm(fakeStore(), day * DAY);
    const [first, , mate] = puzzleOf(day).moves;
    play(vm, first);
    t.mock.timers.tick(1000);
    play(vm, mate);
    assert.equal(vm.status.value, 'solved', `puzzle ${day}`);
  }
});

test('a wrong move leaves the board as it is', () => {
  const vm = new PuzzleVm(fakeStore(), NOW);
  const before = vm.board.value;
  const { side, moves } = puzzleOf(dayOf(NOW));
  const cell = Object.keys(before[side]).find((from) => {
    vm.click(from);
    return vm.selection.value.moves.some((to) => from + to !== moves[0]);
  });
  const to = vm.selection.value.moves.find((to) => cell + to !== moves[0]);
  vm.click(to ?? '');
  assert.equal(vm.status.value, 'wrong');
  assert.equal(vm.board.value, before);
});

test('a streak grows once a day and breaks after a missed day', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = fakeStore();
  const solve = (time: number) => {
    const vm = new PuzzleVm(store, time);
    const [first, , mate] = puzzleOf(dayOf(time)).moves;
    play(vm, first);
    t.mock.timers.tick(1000);
    play(vm, mate);
    return vm.streak.value;
  };
  assert.equal(solve(NOW), 1);
  assert.equal(solve(NOW), 1);
  assert.equal(solve(NOW + DAY), 2);
  assert.equal(new PuzzleVm(store, NOW + 3 * DAY).streak.value, 0);
  assert.equal(solve(NOW + 3 * DAY), 1);
  assert.equal(store.get()?.best, 2);
});
