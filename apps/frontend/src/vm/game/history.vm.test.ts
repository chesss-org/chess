import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CompletedMove, PlayedMove, Side } from '@chess/contract';
import { HistoryVm } from './history.vm.ts';

const move = (
  side: Side,
  figure: string,
  prevCell: string,
  cell: string,
  effect: Partial<CompletedMove> = {},
): PlayedMove => ({
  update: { side, figure, prevCell, cell },
  effect: { mate: null, shah: null, strike: null, ...effect },
});
const strike = (strikedSide: Side, figure: string, cell: string) => ({
  strike: { strikedSide, figure, cell },
});
const names = (vm: HistoryVm) => vm.plies.value.map((ply) => ply.notation);

const GAME = [
  move('w', 'pawn5', 'e2', 'e4'),
  move('b', 'pawn4', 'd7', 'd5'),
  move('w', 'pawn5', 'e4', 'd5', strike('b', 'pawn4', 'd5')),
  move('b', 'Q', 'd8', 'd5', strike('w', 'pawn5', 'd5')),
  move('w', 'K2', 'g1', 'f3'),
  move('b', 'Q', 'd5', 'e4', { shah: { shachedSide: 'w', byFigure: 'Q' } }),
  move('w', 'B2', 'f1', 'e2'),
  move('b', 'K1', 'b8', 'c6'),
  move('w', 'Kn', 'e1', 'g1', {
    castling: { figure: 'R2', from: 'h1', to: 'f1' },
  }),
];

test('writes the moves in standard notation', () => {
  const vm = new HistoryVm();
  vm.load(GAME);
  assert.deepEqual(names(vm), [
    'e4',
    'd5',
    'exd5',
    'Qxd5',
    'Nf3',
    'Qe4+',
    'Be2',
    'Nc6',
    'O-O',
  ]);
});

test('says which of two knights moved, and what a pawn became', () => {
  const vm = new HistoryVm();
  vm.load([
    move('w', 'K2', 'g1', 'f3'),
    move('b', 'pawn1', 'a7', 'a6'),
    move('w', 'pawn4', 'd2', 'd3'),
    move('b', 'pawn1', 'a6', 'a5'),
    move('w', 'K1', 'b1', 'd2'),
    move('b', 'pawn1', 'a2', 'a1', {
      promotedTo: 'K3',
      mate: { matedSide: 'w', byFigure: 'K3' },
    }),
  ]);
  assert.equal(names(vm)[4], 'Nbd2');
  assert.equal(names(vm)[5], 'a1=N#');
});

test('follows the last move until an earlier one is chosen', () => {
  const vm = new HistoryVm();
  vm.load(GAME.slice(0, 2));
  assert.equal(vm.count.value, 2);

  vm.show(1);
  vm.add(GAME[2]);
  assert.equal(vm.count.value, 1);
  assert.equal(vm.position.value.board.b.d7, 'pawn4');

  vm.show(3);
  vm.add(GAME[3]);
  assert.equal(vm.count.value, 4);
  assert.equal(vm.lastCell.value, 'd5');
  assert.deepEqual(vm.position.value.striked, { w: ['pawn5'], b: ['pawn4'] });

  vm.show(-1);
  assert.equal(vm.position.value.board.w.e2, 'pawn5');
});

test('counts a move that comes twice only once', () => {
  const vm = new HistoryVm();
  vm.load(GAME.slice(0, 2));
  vm.add(GAME[1]);
  assert.equal(vm.plies.value.length, 2);
});
