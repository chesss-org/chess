import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Emit, Lobby, type GameData } from '@chess/contract';
import { FakeChannel } from './game-channel.fake.ts';
import { LobbyVm } from './lobby.vm.ts';

const game = (id: number, name: string): GameData => ({
  id,
  players: [{ userId: id, name, side: 'w' }],
  config: { side: 'rand', time: 300_000, timeIncrement: 3_000, bet: 0 },
});

test('keeps the lobby list in sync with update, added and removed', () => {
  const channel = new FakeChannel();
  const vm = new LobbyVm(channel);
  channel.push(Lobby.update, [game(1, 'magnus')]);
  channel.push(Lobby.added, game(2, 'hikaru'));
  channel.push(Lobby.added, game(1, 'magnus2'));
  assert.deepEqual(
    vm.games.value.map((g) => [g.id, g.opponent, g.time, g.inc]),
    [
      [2, 'hikaru', 5, 3],
      [1, 'magnus2', 5, 3],
    ],
  );
  channel.push(Lobby.removed, { gameId: 2 });
  assert.deepEqual(
    vm.games.value.map((g) => g.id),
    [1],
  );
});

test('create sends integer milliseconds and cents', () => {
  const channel = new FakeChannel();
  const vm = new LobbyVm(channel);
  vm.create('w', 0.5, 15, 0.3);
  assert.deepEqual(channel.emitted, [
    {
      event: Emit.createGame,
      args: [{ side: 'w', time: 30_000, timeIncrement: 15_000, bet: 30 }],
    },
  ]);
});

test('a game by invite is private and has no bet', () => {
  const channel = new FakeChannel();
  new LobbyVm(channel).create('b', 3, 2, 0.3, true);
  assert.deepEqual(channel.emitted[0].args, [
    {
      side: 'b',
      time: 180_000,
      timeIncrement: 2_000,
      bet: 0,
      private: true,
    },
  ]);
});

test('subscribes while the lobby is open, again after a reconnect', () => {
  const channel = new FakeChannel();
  const vm = new LobbyVm(channel);
  const events = () => channel.emitted.splice(0).map((e) => e.event);
  channel.connect();
  assert.deepEqual(events(), []);

  const close = vm.open();
  assert.deepEqual(events(), [Emit.lobbySubscribe]);
  channel.connect();
  assert.deepEqual(events(), [Emit.lobbySubscribe]);

  close();
  assert.deepEqual(events(), [Emit.lobbyUnsubscribe]);
  channel.connect();
  assert.deepEqual(events(), []);
});
