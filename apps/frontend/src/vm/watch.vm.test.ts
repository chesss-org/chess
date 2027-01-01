import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Game, GameEnd, Watch, type BoardUpdate } from '@chess/contract';
import { FakeChannel } from './game-channel.fake.ts';
import { WatchVm } from './watch.vm.ts';

const clock = { w: 60_000, b: 60_000, running: 'w' as const, serverNow: 1 };
const e4 = (gameId: number): BoardUpdate => ({
  gameId,
  update: { side: 'w', figure: 'pawn5', prevCell: 'e2', cell: 'e4' },
  effect: { mate: null, shah: null, strike: null },
  clock: { ...clock, w: 50_000, running: 'b', serverNow: gameId },
});

const setup = () => {
  const channel = new FakeChannel();
  const vm = new WatchVm(channel, 7, () => 0);
  channel.push(Watch.state, {
    gameId: 7,
    board: { w: {}, b: {} },
    players: [
      { userId: 1, name: 'Ann', side: 'w' },
      { userId: 2, name: 'Bob', side: 'b' },
    ],
    moves: [],
    clock,
  });
  return { channel, vm };
};

test('follows its game and ignores the one this tab plays', (t) => {
  const { channel, vm } = setup();
  t.after(() => vm.dispose());
  assert.equal(vm.player('b')?.name, 'Bob');

  channel.push(Game.boardUpdate, e4(8));
  assert.equal(vm.history.plies.value.length, 0);
  assert.equal(vm.clock.millis.w, 60_000);

  channel.push(Game.boardUpdate, e4(7));
  assert.equal(vm.history.plies.value.length, 1);
  assert.equal(vm.clock.millis.w, 50_000);

  const end = { gameId: 7, winner: 'w' as const, reason: GameEnd.mate };
  channel.push(Watch.end, end);
  assert.deepEqual(vm.result.value, end);
  assert.equal(vm.clock.running.value, null);
});

test('asks again after a reconnect and stops on leave', () => {
  const { channel, vm } = setup();
  channel.connect();
  vm.dispose();
  assert.deepEqual(
    channel.emitted.map(({ event }) => event),
    [Emit.watch, Emit.watch, Emit.unwatch],
  );
  assert.equal(channel.listeners(Game.boardUpdate), 0);
});

test('says when there is no such game', (t) => {
  const { channel, vm } = setup();
  t.after(() => vm.dispose());
  channel.push(Watch.missing, { gameId: 7 });
  assert.equal(vm.missing.value, true);
});
