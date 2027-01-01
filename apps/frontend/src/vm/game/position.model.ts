import type {
  Figure,
  MateData,
  PlainBoardState,
  PlayedMove,
  ShahData,
} from '@chess/contract';
import type { ReplayPiece } from '../replay.model.ts';

export type Striked = { w: Figure[]; b: Figure[] };

export type Position = {
  board: PlainBoardState;
  striked: Striked;
  shah: ShahData | null;
  mate: MateData | null;
};

const BACK_RANK = ['R1', 'K1', 'B1', 'Q', 'Kn', 'B2', 'K2', 'R2'];

const startSide = (pieces: number, pawns: number) =>
  Object.fromEntries(
    [...'abcdefgh'].flatMap((file, i) => [
      [`${file}${pieces}`, BACK_RANK[i]],
      [`${file}${pawns}`, `pawn${i + 1}`],
    ]),
  );

export const positionOf = (board: PlainBoardState): Position => ({
  board,
  striked: { w: [], b: [] },
  shah: null,
  mate: null,
});

export const START = positionOf({ w: startSide(1, 2), b: startSide(8, 7) });

// The server has checked the move, so this only carries it out.
export const applyMove = (
  { board, striked }: Position,
  { effect, update }: PlayedMove,
): Position => {
  const next = { w: { ...board.w }, b: { ...board.b } };
  const taken = { w: [...striked.w], b: [...striked.b] };
  const own = next[update.side];
  if (effect.strike) {
    const { cell, figure, strikedSide } = effect.strike;
    delete next[strikedSide][cell];
    taken[strikedSide].push(figure);
  }
  delete own[update.prevCell];
  own[update.cell] = effect.promotedTo ?? update.figure;
  if (effect.castling) {
    const { figure, from, to } = effect.castling;
    delete own[from];
    own[to] = figure;
  }
  return {
    board: next,
    striked: taken,
    shah: effect.shah ?? null,
    mate: effect.mate ?? null,
  };
};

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
