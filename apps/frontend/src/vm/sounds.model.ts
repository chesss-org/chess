import { effect } from '@preact/signals-core';
import type { PlainBoardState } from '@chess/contract';
import type { ComputerVm } from './engine/computer.vm.ts';
import type { GameVm } from './game/game.vm.ts';
import type { Position } from './game/position.model.ts';
import type { PuzzleVm } from './puzzle.vm.ts';

export type Sound =
  | 'start'
  | 'move'
  | 'capture'
  | 'check'
  | 'lowTime'
  | 'wrong'
  | 'win'
  | 'loss'
  | 'draw';
export type Play = (sound: Sound) => void;

const LOW_TIME_MS = 10_000;
const SIDES = ['w', 'b'] as const;

const hasMoved = (before: PlainBoardState, after: PlainBoardState) =>
  SIDES.some((side) =>
    Object.entries(after[side]).some(
      ([cell, figure]) => before[side][cell] !== figure,
    ),
  );

const pieces = (board: PlainBoardState) =>
  SIDES.reduce((sum, side) => sum + Object.keys(board[side]).length, 0);

// Compares boards instead of listening for moves, so it works for a game, a puzzle and a replay.
export const boardSounds = (
  position: () => Pick<Position, 'board' | 'shah'>,
  play: Play,
) => {
  let before: PlainBoardState | undefined;
  return effect(() => {
    const { board, shah } = position();
    if (before && hasMoved(before, board)) {
      if (shah) play('check');
      else play(pieces(board) < pieces(before) ? 'capture' : 'move');
    }
    before = board;
  });
};

export const gameSounds = (game: GameVm, play: Play) => {
  const { board, clock, moves, result, side } = game;
  if (!moves.peek().length) play('start');
  let warned = false;
  const off = [
    boardSounds(
      () => ({ board: board.board.value, shah: board.shah.value }),
      play,
    ),
    effect(() => {
      if (result.value) play(result.value.outcome);
    }),
    effect(() => {
      if (warned || clock.millis[side.value] > LOW_TIME_MS) return;
      warned = true;
      play('lowTime');
    }),
  ];
  return () => off.forEach((stop) => stop());
};

export const puzzleSounds = (puzzle: PuzzleVm, play: Play) => {
  const { board, shah, status } = puzzle;
  const off = [
    boardSounds(() => ({ board: board.value, shah: shah.value }), play),
    effect(() => {
      if (status.value === 'wrong') play('wrong');
      if (status.value === 'solved') play('win');
    }),
  ];
  return () => off.forEach((stop) => stop());
};

export const computerSounds = (computer: ComputerVm, play: Play) => {
  const { board, shah, result } = computer;
  const off = [
    boardSounds(() => ({ board: board.value, shah: shah.value }), play),
    effect(() => {
      if (result.value) play(result.value.outcome);
    }),
  ];
  return () => off.forEach((stop) => stop());
};
