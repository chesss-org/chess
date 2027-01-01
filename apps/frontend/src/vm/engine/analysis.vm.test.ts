import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import type { PlayedMove } from '@chess/contract';
import { START, addPly, type Ply } from '../game/history.model.ts';
import { HistoryVm } from '../game/history.vm.ts';
import { AnalysisVm } from './analysis.vm.ts';
import { judge } from './judge.model.ts';
import { toEngineMove, toPlayedMove } from './played-move.model.ts';

const played = (moves: string[]): PlayedMove[] => {
  const chess = new Chess();
  const plies = moves.reduce<Ply[]>((before, move) => {
    const { board } = before.at(-1)?.position ?? START;
    return addPly(before, toPlayedMove(board, chess.move(move)));
  }, []);
  return plies.map((ply) => ply.move);
};

const setup = (moves: string[], results: { best: string; score: number }[]) => {
  const history = new HistoryVm();
  history.load(played(moves));
  let closed = 0;
  const vm = new AnalysisVm({
    history,
    loadEngine: async () => ({
      search: async () => results.shift() ?? { best: '', score: 0 },
      close: () => void closed++,
    }),
  });
  return { vm, history, closed: () => closed };
};

test('marks the move that allows a mate and names a better one', async () => {
  const { vm, history, closed } = setup(
    ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
    [
      { best: 'e2e4', score: 30 },
      { best: 'e7e5', score: 60 },
      { best: 'b1c3', score: -60 },
      { best: 'd8h4', score: Infinity },
    ],
  );
  await vm.start();
  assert.equal(vm.status.value, 'done');
  assert.deepEqual(
    vm.marks.value.map((mark) => mark?.verdict ?? null),
    [null, null, 'blunder', null],
  );
  assert.equal(vm.count('w', 'blunder'), 1);
  assert.equal(vm.count('b', 'blunder'), 0);
  history.show(3);
  assert.equal(vm.current.value?.better.notation, 'Nc3');
  assert.equal(closed(), 1);
});

test('a lost pawn matters in an equal game, not in a won one', () => {
  assert.equal(judge(0, -60), null);
  assert.equal(judge(0, -120), 'mistake');
  assert.equal(judge(0, -250), 'blunder');
  assert.equal(judge(900, 700), null);
  assert.equal(judge(-Infinity, -Infinity), null);
  assert.equal(judge(Infinity, 900), null);
});

test('reports a game that it cannot replay', async () => {
  const { vm, history, closed } = setup(['e2e4'], []);
  const [move] = played(['e2e4']);
  history.load([
    { ...move, update: { ...move.update, prevCell: 'e2', cell: 'e5' } },
  ]);
  await vm.start();
  assert.equal(vm.status.value, 'failed');
  assert.equal(closed(), 1);
});

test('writes a promotion for the engine', () => {
  const [move] = played(['e2e4']);
  const promoted = {
    update: { ...move.update, prevCell: 'a7', cell: 'a8' },
    effect: { ...move.effect, promotedTo: 'K3' },
  };
  assert.equal(toEngineMove(promoted), 'a7a8n');
});
