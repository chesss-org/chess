import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signal } from '@preact/signals-core';
import {
  Emit,
  Game,
  type InitedGameData,
  type TournamentResponse,
  type TournamentStanding,
} from '@chess/contract';
import { FakeChannel } from './game-channel.fake.ts';
import { TournamentVm } from './tournament.vm.ts';

const row = (userId: number, playing = false): TournamentStanding => ({
  userId,
  name: `p${userId}`,
  score: 0,
  wins: 0,
  games: 0,
  playing,
});

const start = (data: Partial<TournamentResponse>, joined = data) => {
  const channel = new FakeChannel();
  const opened: number[] = [];
  const notices: string[] = [];
  const answer = (part: object) =>
    Promise.resolve({ status: 'running', standings: [], ...part } as never);
  const vm = new TournamentVm({
    id: 5,
    tournaments: { get: () => answer(data), join: () => answer(joined) },
    channel,
    session: { token: 't', profile: signal({ userId: 1 } as never) },
    notifications: { push: (_, message) => void notices.push(message) },
    onGame: (gameId) => void opened.push(gameId),
  });
  return { channel, opened, notices, vm };
};
const WAIT = { event: Emit.tournamentWait, args: [{ tournamentId: 5 }] };

test('waits for a game only when joined, free and running', async () => {
  const cases: [Partial<TournamentResponse>, number][] = [
    [{ standings: [row(1), row(2)] }, 1],
    [{ standings: [row(2)] }, 0],
    [{ standings: [row(1, true)] }, 0],
    [{ standings: [row(1)], status: 'upcoming' }, 0],
    [{ standings: [row(1)], status: 'finished' }, 0],
  ];
  for (const [data, waits] of cases) {
    const { channel, vm } = start(data);
    await vm.refresh();
    assert.deepEqual(channel.emitted, Array(waits).fill(WAIT));
    vm.dispose();
  }
});

test('starts waiting right after joining', async () => {
  const { channel, vm } = start({}, { standings: [row(1)] });
  const me = () => vm.me.value?.userId;
  await vm.refresh();
  assert.equal(me(), undefined);
  await vm.join();
  assert.equal(me(), 1);
  assert.deepEqual(channel.emitted, [WAIT]);
  vm.dispose();
});

test('opens a game of this tournament only', () => {
  const { channel, opened, vm } = start({});
  const init = (gameId: number, tournamentId?: number) =>
    channel.push(Game.init, { gameId, tournamentId } as InitedGameData);
  init(1);
  init(2, 6);
  init(3, 5);
  assert.deepEqual(opened, [3]);
  vm.dispose();
});

test('says why joining failed', async () => {
  const full = { error: 'Conflict', message: 'The tournament is full' };
  const { notices, vm } = start({}, full as never);
  await vm.join();
  assert.deepEqual(notices, ['The tournament is full']);
  vm.dispose();
});
