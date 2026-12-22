import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Game, type BoardUpdate } from '@chess/contract';
import { FakeChannel } from '../game-channel.fake.ts';
import { BoardVm } from './board.vm.ts';

const clock = { w: 0, b: 0, running: null, serverNow: 0 };

const setup = () => {
  const channel = new FakeChannel();
  const vm = new BoardVm(channel, () => 3);
  vm.reset({ w: { e2: 'pawn5', d1: 'Q' }, b: { d7: 'pawn4', e3: 'B1' } }, 'w');
  return { channel, vm };
};

test('selecting an own figure highlights its moves, clicking a target moves it', () => {
  const { channel, vm } = setup();
  vm.click('e2');
  assert.equal(vm.selection.value.cell, 'e2');
  assert.ok(vm.selection.value.moves.length > 0);
  vm.click('d7');
  assert.equal(vm.selection.value.cell, 'e2');
  const target = vm.selection.value.moves[0];
  vm.click(target);
  assert.deepEqual(channel.emitted, [
    {
      event: Emit.figureMove,
      args: [{ gameId: 3, figure: 'pawn5', cell: target }],
    },
  ]);
  assert.equal(vm.selection.value.cell, null);
});

test('board update moves the figure, removes the striked one and records it', () => {
  const { channel, vm } = setup();
  const before = vm.board.value;
  const update: BoardUpdate = {
    update: { figure: 'Q', cell: 'e3', prevCell: 'd1', side: 'w' },
    effect: {
      strike: { cell: 'e3', figure: 'B1', strikedSide: 'b' },
      shah: { shachedSide: 'b' },
    } as BoardUpdate['effect'],
    clock,
  };
  channel.push(Game.boardUpdate, update);
  assert.deepEqual(vm.board.value, {
    w: { e2: 'pawn5', e3: 'Q' },
    b: { d7: 'pawn4' },
  });
  assert.deepEqual(vm.striked.value, { w: [], b: ['B1'] });
  assert.deepEqual(vm.shah.value, { shachedSide: 'b' });
  assert.notEqual(vm.board.value, before);
  assert.deepEqual(before.w, { e2: 'pawn5', d1: 'Q' });
});
