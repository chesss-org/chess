import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Game } from '@chess/contract';
import { FakeChannel } from '../game-channel.fake.ts';
import { ClockVm } from './clock.vm.ts';

const setup = () => {
  const channel = new FakeChannel();
  let now = 1000;
  const vm = new ClockVm(
    channel,
    () => 7,
    () => now,
  );
  return { channel, vm, advance: (ms: number) => (now += ms) };
};

test('counts down only the running side from the last anchor', (t) => {
  const { channel, vm, advance } = setup();
  t.after(() => vm.dispose());
  channel.push(Game.addTime, {
    w: 60_000,
    b: 30_000,
    running: 'w',
    serverNow: 1,
  });
  advance(1_500);
  vm.tick();
  assert.deepEqual(vm.millis, { w: 58_500, b: 30_000 });
  assert.equal(vm.w.value, '00:59');
  assert.equal(vm.b.value, '00:30');
});

test('ignores clocks older than the current anchor', (t) => {
  const { channel, vm } = setup();
  t.after(() => vm.dispose());
  channel.push(Game.addTime, {
    w: 10_000,
    b: 10_000,
    running: null,
    serverNow: 5,
  });
  channel.push(Game.addTime, {
    w: 99_000,
    b: 99_000,
    running: null,
    serverNow: 4,
  });
  assert.deepEqual(vm.millis, { w: 10_000, b: 10_000 });
});

test('freezes on game end and never goes below zero', (t) => {
  const { channel, vm, advance } = setup();
  t.after(() => vm.dispose());
  channel.push(Game.addTime, {
    w: 1_000,
    b: 5_000,
    running: 'w',
    serverNow: 1,
  });
  advance(3_000);
  channel.push(Game.end, {} as never);
  advance(10_000);
  vm.tick();
  assert.deepEqual(vm.millis, { w: 0, b: 5_000 });
});

test('asks the server for more time on the current game', (t) => {
  const { channel, vm } = setup();
  t.after(() => vm.dispose());
  vm.addTime();
  assert.deepEqual(channel.emitted, [
    { event: Emit.addTime, args: [{ gameId: 7 }] },
  ]);
});

test('dispose removes every socket listener', () => {
  const { channel, vm } = setup();
  vm.dispose();
  assert.equal(channel.listeners(Game.boardUpdate), 0);
  assert.equal(channel.listeners(Game.end), 0);
});
