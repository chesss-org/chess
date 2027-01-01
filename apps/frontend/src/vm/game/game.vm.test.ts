import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Game, GameEnd, type InitedGameData } from '@chess/contract';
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

const open = (...args: Parameters<GameVm['enter']>) => {
  const channel = new FakeChannel();
  const vm = new GameVm({
    channel,
    anonGames: { add: () => undefined },
    isAuthorized: () => true,
  });
  vm.enter(...args);
  const sent = () =>
    channel.emitted.splice(0).map(({ event, args }) => [event, ...args]);
  return { channel, vm, sent };
};

test('joins by an invite link, again once the connection is there', () => {
  const { channel, vm, sent } = open('join', '7', 'secret');
  const join = [Emit.gameJoin, { gameId: 7, key: 'secret' }];
  assert.deepEqual(sent(), [join]);
  channel.connect();
  assert.deepEqual(sent(), [join]);

  channel.push(Game.joinRefused, { gameId: 7, message: 'offline' });
  assert.equal(vm.refusal.value, 'offline');
  vm.retry();
  assert.equal(vm.refusal.value, null);
  assert.deepEqual(sent(), [join]);
  vm.dispose();
  assert.deepEqual(sent(), []);
});

test('returns to the running game after a reload, but not to another one', () => {
  const { channel, vm, sent } = open('join', '7');
  sent();
  channel.push(Game.pendingGame, { gameId: 8 });
  assert.deepEqual(sent(), []);
  channel.push(Game.pendingGame, { gameId: 7 });
  assert.deepEqual(sent(), [[Emit.gameRejoin]]);
  vm.dispose();
});

test('cancels the game when its creator stops waiting', () => {
  const { channel, vm, sent } = open(null, null);
  channel.push(Game.invite, { gameId: 7, key: 'secret' });
  assert.deepEqual(vm.invite.value, { gameId: 7, key: 'secret' });
  assert.deepEqual(sent(), []);
  vm.dispose();
  assert.deepEqual(sent(), [[Emit.cancel]]);
});

test('offers a rematch, and takes it back when the player leaves', () => {
  const { channel, vm } = start();
  vm.enter('rejoin', null);
  channel.emitted.length = 0;
  channel.push(Game.rematch, { gameId: 1, offered: true });
  assert.equal(vm.rematch.value, 'incoming');
  channel.push(Game.rematch, { gameId: 1, offered: false });
  assert.equal(vm.rematch.value, null);

  vm.offerRematch();
  assert.equal(vm.rematch.value, 'offered');
  vm.dispose();
  assert.deepEqual(
    channel.emitted.map(({ event }) => event),
    [Emit.rematch, Emit.cancel],
  );
});
