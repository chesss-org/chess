import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, GameEnd, type InitedGameData } from '@chess/contract';
import { FakeChannel } from '../game-channel.fake.ts';
import { GameVm } from './game.vm.ts';

const start = () => {
  const channel = new FakeChannel();
  const vm = new GameVm({
    channel,
    anonGames: { add: () => undefined },
    isAuthorized: () => true,
  });
  channel.push(Game.init, {
    board: { w: { a1: 'Kn', b1: 'R1' }, b: { h8: 'Kn' } },
    gameId: 1,
    side: 'b',
    maxTime: 1,
    timeIncrement: 0,
    clock: { w: 1, b: 1, running: null, serverNow: 0 },
  } satisfies InitedGameData);
  return { channel, vm };
};

test('reports who won, or a draw', () => {
  const { channel, vm } = start();
  assert.equal(vm.result.value, null);
  channel.push(Game.end, {
    reason: GameEnd.surrender,
    winner: true,
    game: {} as never,
  });
  assert.deepEqual(vm.result.value, { outcome: 'win', reason: 'surrender' });
  channel.push(Game.end, { reason: GameEnd.stalemate, game: {} as never });
  assert.deepEqual(vm.result.value, { outcome: 'draw', reason: 'stalemate' });
  vm.dispose();
});

test('reports a mate, which comes with the last move', () => {
  const { channel, vm } = start();
  channel.push(Game.boardUpdate, {
    effect: {
      mate: { matedSide: 'b', byFigure: 'R1' },
      shah: null,
      strike: null,
    },
    update: { figure: 'R1', cell: 'b8', prevCell: 'b1', side: 'w' },
    clock: { w: 1, b: 1, running: null, serverNow: 1 },
  });
  assert.deepEqual(vm.result.value, { outcome: 'loss', reason: 'mate' });
  vm.dispose();
});
