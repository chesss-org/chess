import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signal } from '@preact/signals-core';
import {
  Game,
  GameEnd,
  type BoardUpdate,
  type InitedGameData,
} from '@chess/contract';
import { FakeChannel } from './game-channel.fake.ts';
import { GameVm } from './game/game.vm.ts';
import { positionOf } from './game/position.model.ts';
import { boardSounds, gameSounds, type Sound } from './sounds.model.ts';

const INIT: InitedGameData = {
  board: { w: { a1: 'Kn', b1: 'R1' }, b: { h8: 'Kn', b7: 'pawn2' } },
  gameId: 1,
  side: 'w',
  maxTime: 60_000,
  timeIncrement: 0,
  clock: { w: 60_000, b: 60_000, running: null, serverNow: 0 },
};

const rook = (
  prevCell: string,
  cell: string,
  effect: Partial<BoardUpdate['effect']> = {},
): BoardUpdate => ({
  effect: { mate: null, shah: null, strike: null, ...effect },
  update: { figure: 'R1', prevCell, cell, side: 'w' },
  clock: { w: 60_000, b: 60_000, running: null, serverNow: 1 },
});

const start = () => {
  const channel = new FakeChannel();
  const game = new GameVm({
    channel,
    anonGames: { add: () => undefined },
    isAuthorized: () => true,
  });
  channel.push(Game.init, INIT);
  const heard: Sound[] = [];
  const stop = gameSounds(game, (sound) => heard.push(sound));
  const end = () => {
    stop();
    game.dispose();
  };
  return { channel, game, heard, end };
};

test('a game sounds its start, moves, captures, checks and end', () => {
  const { channel, heard, end } = start();
  channel.push(Game.boardUpdate, rook('b1', 'b2'));
  channel.push(
    Game.boardUpdate,
    rook('b2', 'b7', {
      strike: { cell: 'b7', figure: 'pawn2', strikedSide: 'b' },
    }),
  );
  channel.push(
    Game.boardUpdate,
    rook('b7', 'b8', { shah: { shachedSide: 'b', byFigure: 'R1' } }),
  );
  channel.push(Game.end, {
    reason: GameEnd.surrender,
    winner: true,
    game: {} as never,
  });
  assert.deepEqual(heard, ['start', 'move', 'capture', 'check', 'win']);
  end();
});

test('a reconnect with the same position is silent', () => {
  const { channel, heard, end } = start();
  channel.push(Game.init, structuredClone(INIT));
  assert.deepEqual(heard, ['start']);
  end();
});

test('a rematch on the same page sounds like a new game', () => {
  const { channel, heard, end } = start();
  channel.push(Game.boardUpdate, rook('b1', 'b2'));
  channel.push(Game.end, {
    reason: GameEnd.surrender,
    winner: false,
    game: {} as never,
  });
  channel.push(Game.init, { ...INIT, gameId: 2 });
  assert.deepEqual(heard, ['start', 'move', 'loss', 'start']);
  end();
});

test('warns once about little time, and only about your own', () => {
  const { channel, heard, end } = start();
  const time = (w: number, b: number, serverNow: number) =>
    channel.push(Game.addTime, { w, b, running: null, serverNow });
  time(60_000, 5_000, 2);
  assert.deepEqual(heard, ['start']);
  time(9_000, 5_000, 3);
  time(20_000, 5_000, 4);
  time(9_000, 5_000, 5);
  assert.deepEqual(heard, ['start', 'lowTime']);
  end();
});

test('says nothing after it is stopped', () => {
  const position = signal(positionOf({ w: { a1: 'Kn' }, b: {} }));
  const heard: Sound[] = [];
  const stop = boardSounds(
    () => position.value,
    (sound) => heard.push(sound),
  );
  position.value = positionOf({ w: { a2: 'Kn' }, b: {} });
  stop();
  position.value = positionOf({ w: { a3: 'Kn' }, b: {} });
  assert.deepEqual(heard, ['move']);
});
