import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ComputerGame } from '../../data/computer-game.store.ts';
import { ComputerVm } from './computer.vm.ts';

const fakeStore = (saved: ComputerGame | null = null) => ({
  get: () => saved,
  save: (game: ComputerGame) => void (saved = game),
  clear: () => void (saved = null),
});

// An engine that answers with the given moves.
const setup = (replies: string[], saved?: ComputerGame) => {
  const store = fakeStore(saved);
  const engine = {
    search: async () => {
      const best = replies.shift();
      if (!best) throw new Error('No more moves');
      return { best, score: 0 };
    },
    close: () => undefined,
  };
  const vm = new ComputerVm({
    store,
    loadEngine: async () => engine,
    random: () => 0.99,
    pauseMs: 0,
  });
  return { vm, store };
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 10));
const play = async (vm: ComputerVm, ...moves: string[]) => {
  for (const move of moves) {
    vm.click(move.slice(0, 2));
    vm.click(move.slice(2));
    await settled();
  }
};
const names = (vm: ComputerVm) => vm.history.plies.value.map((p) => p.notation);

test('the computer answers, and a mate ends the game', async () => {
  const { vm, store } = setup(['e7e5', 'b8c6', 'g8f6']);
  vm.start('hard', 'w');
  await play(vm, 'e2e4', 'd1h5', 'f1c4');
  assert.equal(store.get()?.moves.length, 6);
  await play(vm, 'h5f7');
  assert.deepEqual(names(vm), [
    'e4',
    'e5',
    'Qh5',
    'Nc6',
    'Bc4',
    'Nf6',
    'Qxf7#',
  ]);
  assert.deepEqual(vm.result.value, {
    outcome: 'win',
    reason: 'by checkmate',
  });
  assert.equal(store.get(), null);
});

test('only legal moves are offered', async () => {
  const { vm } = setup(['e7e5', 'd8h4', 'a7a6']);
  vm.start('hard', 'w');
  await play(vm, 'e2e4', 'f2f4');
  vm.click('e1');
  assert.deepEqual(vm.selection.value.moves, ['e2']);
  vm.click('a2');
  assert.deepEqual(vm.selection.value.moves, []);
});

test('castling, en passant and promotion reach the board', async () => {
  const replies = ['a7a6', 'd7d5', 'a6a5', 'a5a4', 'a4a3', 'a3b2'];
  const { vm } = setup(replies);
  vm.start('hard', 'w');
  await play(vm, 'e2e4', 'e4e5', 'e5d6', 'g1f3', 'f1e2', 'e1g1');
  const { w, b } = vm.board.value;
  assert.equal(w.g1, 'Kn');
  assert.equal(w.f1, 'R2');
  assert.equal(b.d5, undefined);
  assert.equal(names(vm)[4], 'exd6');

  replies.push('b2a1q', 'h7h6');
  await play(vm, 'd6c7');
  assert.equal(vm.board.value.b.a1, 'Q3');
  await play(vm, 'c7d8');
  assert.deepEqual(vm.promotion.value?.cell, 'd8');
  vm.promote('K');
  assert.equal(vm.board.value.w.d8, 'K7');
});

test('a saved game goes on, and the computer moves if it is its turn', async () => {
  const saved = { level: 'hard', side: 'b' as const, moves: ['e2e4', 'e7e5'] };
  const { vm } = setup(['g1f3'], saved);
  await settled();
  assert.deepEqual(names(vm), ['e4', 'e5', 'Nf3']);
});

test('an engine that fails can be tried again', async () => {
  const replies: string[] = [];
  const { vm } = setup(replies);
  vm.start('hard', 'b');
  await settled();
  assert.equal(vm.failed.value, true);
  replies.push('e2e4');
  vm.retry();
  await settled();
  assert.equal(vm.failed.value, false);
  assert.deepEqual(names(vm), ['e4']);
});

test('a late answer does not reach the next game', async () => {
  const { vm } = setup(['e2e4', 'd2d4']);
  vm.start('hard', 'b');
  vm.surrender();
  vm.start('hard', 'b');
  await settled();
  assert.equal(vm.history.plies.value.length, 1);
});
