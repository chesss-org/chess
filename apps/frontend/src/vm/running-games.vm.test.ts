import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Game, GameEnd, type BoardUpdate } from '@chess/contract';
import { FakeChannel } from './game-channel.fake.ts';
import { RunningGamesVm } from './running-games.vm.ts';

const start = (openId?: number) => {
  const channel = new FakeChannel();
  const notices: string[] = [];
  const saved: number[] = [];
  const vm = new RunningGamesVm({
    channel,
    anonGames: { add: ({ id }) => void saved.push(id) },
    isAuthorized: () => false,
    notifications: { push: (_, message) => void notices.push(message) },
    openId: () => openId,
  });
  channel.push(Game.running, [
    { gameId: 1, side: 'w', turn: 'w' },
    { gameId: 2, side: 'b', turn: 'w' },
  ]);
  const ids = () => vm.games.value.map((game) => game.gameId);
  return { channel, vm, notices, saved, ids };
};

const move = (
  gameId: number,
  running: 'w' | 'b' | null,
  mate: BoardUpdate['effect']['mate'] = null,
): BoardUpdate => ({
  gameId,
  effect: { mate, shah: null, strike: null },
  update: { figure: 'pawn1', cell: 'a3', prevCell: 'a2', side: 'w' },
  clock: { w: 1, b: 1, running, serverNow: 1 },
});

test('knows whose move it is in each game', () => {
  const { channel, vm } = start();
  channel.push(Game.boardUpdate, move(2, 'b'));
  assert.deepEqual(vm.games.value, [
    { gameId: 1, side: 'w', turn: 'w' },
    { gameId: 2, side: 'b', turn: 'b' },
  ]);
});

test('drops a game on its end and on a mate, and says how it ended', () => {
  const { channel, ids, notices, saved } = start();
  channel.push(Game.end, {
    reason: GameEnd.timeout,
    winner: false,
    game: { id: 1 } as never,
  });
  assert.deepEqual(ids(), [2]);
  const mate = { matedSide: 'w', byFigure: 'Q' } as const;
  channel.push(Game.boardUpdate, move(2, null, mate));
  assert.deepEqual(ids(), []);
  assert.deepEqual(notices, [
    'Your other game is over: you lost',
    'Your other game is over: you won',
  ]);
  assert.deepEqual(saved, [1]);
});

test('says nothing about the game on the screen', () => {
  const { channel, ids, notices } = start(1);
  channel.push(Game.end, {
    reason: GameEnd.draw,
    game: { id: 1 } as never,
  });
  assert.deepEqual(ids(), [2]);
  assert.deepEqual(notices, []);
});

test('replaces the list on a reconnect, because games end while offline', () => {
  const { channel, ids } = start();
  channel.push(Game.running, [{ gameId: 2 }]);
  channel.push(Game.pendingGame, { gameId: 2 });
  assert.deepEqual(ids(), [2]);
});

test('takes the only game an old server tells about', () => {
  const { channel, vm, ids } = start();
  channel.push(Game.running, []);
  channel.push(Game.pendingGame, { gameId: 9 });
  assert.deepEqual(ids(), [9]);
  vm.leave(9);
  assert.deepEqual(channel.emitted, [
    { event: Emit.surrender, args: [{ gameId: 9 }] },
  ]);
});
