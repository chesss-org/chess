import type { PlainBoardState, PlayedMove } from '@chess/contract';
import type { ReplayPiece } from '../replay.model.ts';
import { notation } from './notation.model.ts';
import { applyMove, positionOf, type Position } from './position.model.ts';

const BACK_RANK = ['R1', 'K1', 'B1', 'Q', 'Kn', 'B2', 'K2', 'R2'];

const startSide = (pieces: number, pawns: number) =>
  Object.fromEntries(
    [...'abcdefgh'].flatMap((file, i) => [
      [`${file}${pieces}`, BACK_RANK[i]],
      [`${file}${pawns}`, `pawn${i + 1}`],
    ]),
  );

export const START = positionOf({ w: startSide(1, 2), b: startSide(8, 7) });

export type Ply = { move: PlayedMove; notation: string; position: Position };

const isSame = (a: PlayedMove, b: PlayedMove) =>
  a.update.side === b.update.side &&
  a.update.figure === b.update.figure &&
  a.update.prevCell === b.update.prevCell &&
  a.update.cell === b.update.cell;

// A move made while the history was loading comes twice, and counts once.
export const addPly = (plies: Ply[], move: PlayedMove): Ply[] => {
  const last = plies.at(-1);
  if (last && isSame(last.move, move)) return plies;
  const before = last?.position ?? START;
  return [
    ...plies,
    {
      move,
      notation: notation(before.board, move),
      position: applyMove(before, move),
    },
  ];
};

export const pliesOf = (moves: PlayedMove[]) =>
  moves.reduce(addPly, [] as Ply[]);

// Sorted, so a move does not reorder the elements: that would stop the slide.
export const toPieces = (board: PlainBoardState): ReplayPiece[] =>
  (['w', 'b'] as const)
    .flatMap((side) =>
      Object.entries(board[side]).map(([cell, figure]) => ({
        id: side + figure,
        figure: figure.replace(/\d+/, ''),
        side,
        cell,
      })),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
