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

const NO_EFFECT = { strike: null, shah: null, mate: null };

test('castling is offered and moves the rook too', () => {
  const { channel, vm } = setup();
  vm.reset({ w: { e1: 'Kn', h1: 'R2', a1: 'R1', b1: 'K1' }, b: {} }, 'w');
  vm.click('e1');
  assert.ok(vm.selection.value.moves.includes('g1'));
  assert.ok(!vm.selection.value.moves.includes('c1'));
  channel.push(Game.boardUpdate, {
    update: { figure: 'Kn', cell: 'g1', prevCell: 'e1', side: 'w' },
    effect: { ...NO_EFFECT, castling: { figure: 'R2', from: 'h1', to: 'f1' } },
    clock,
  });
  assert.deepEqual(vm.board.value.w, {
    g1: 'Kn',
    f1: 'R2',
    a1: 'R1',
    b1: 'K1',
  });
});

test('en passant is offered only right after the double step', () => {
  const { channel, vm } = setup();
  vm.reset({ w: { e5: 'pawn5' }, b: { d7: 'pawn4', a7: 'pawn1' } }, 'w');
  const step = (figure: string, prevCell: string, cell: string) =>
    channel.push(Game.boardUpdate, {
      update: { figure, cell, prevCell, side: 'b' },
      effect: NO_EFFECT,
      clock,
    });
  step('pawn4', 'd7', 'd5');
  vm.click('e5');
  assert.ok(vm.selection.value.moves.includes('d6'));
  step('pawn1', 'a7', 'a6');
  vm.click('e5');
  assert.ok(!vm.selection.value.moves.includes('d6'));
});

test('a pawn on the last rank asks for a figure, then becomes it', () => {
  const { channel, vm } = setup();
  vm.reset({ w: { a7: 'pawn1' }, b: {} }, 'w');
  vm.click('a7');
  vm.click('a8');
  assert.deepEqual(vm.promotion.value, { figure: 'pawn1', cell: 'a8' });
  assert.deepEqual(channel.emitted, []);
  vm.promote('K');
  assert.equal(vm.promotion.value, null);
  assert.deepEqual(channel.emitted, [
    {
      event: Emit.figureMove,
      args: [{ gameId: 3, figure: 'pawn1', cell: 'a8', promotion: 'K' }],
    },
  ]);
  channel.push(Game.boardUpdate, {
    update: { figure: 'pawn1', cell: 'a8', prevCell: 'a7', side: 'w' },
    effect: { ...NO_EFFECT, promotedTo: 'K3' },
    clock,
  });
  assert.deepEqual(vm.board.value.w, { a8: 'K3' });
});
