import type {
  Figure,
  MateData,
  PlainBoardState,
  PlayedMove,
  ShahData,
} from '@chess/contract';

export type Striked = { w: Figure[]; b: Figure[] };

export type Position = {
  board: PlainBoardState;
  striked: Striked;
  shah: ShahData | null;
  mate: MateData | null;
};

export const positionOf = (board: PlainBoardState): Position => ({
  board,
  striked: { w: [], b: [] },
  shah: null,
  mate: null,
});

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
