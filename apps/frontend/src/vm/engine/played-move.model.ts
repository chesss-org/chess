import type { Move } from 'chess.js';
import type { PlainBoardState, PlayedMove, Side } from '@chess/contract';
import { letterOf } from '../game/notation.model.ts';

const opposite = (side: Side): Side => (side === 'w' ? 'b' : 'w');

// Numbers 1 and 2 belong to the pieces that start on the board.
const promotedFigure = (pawn: string, piece: string) => {
  const kind = piece === 'n' ? 'K' : piece.toUpperCase();
  return `${kind}${Number(pawn.replace('pawn', '')) + 2}`;
};

const castlingOf = (move: Move) => {
  const rank = move.from[1];
  if (move.isKingsideCastle()) {
    return { figure: 'R2', from: `h${rank}`, to: `f${rank}` };
  }
  if (move.isQueensideCastle()) {
    return { figure: 'R1', from: `a${rank}`, to: `d${rank}` };
  }
  return null;
};

const strikeOf = (board: PlainBoardState, move: Move) => {
  if (!move.captured) return null;
  const strikedSide = opposite(move.color);
  const cell = move.isEnPassant() ? move.to[0] + move.from[1] : move.to;
  return { strikedSide, cell, figure: board[strikedSide][cell] };
};

// A move of chess.js as our server would send it. The board is the one before the move.
export const toPlayedMove = (
  board: PlainBoardState,
  move: Move,
): PlayedMove => {
  const side = move.color;
  const figure = board[side][move.from];
  const isMate = move.san.endsWith('#');
  const isCheck = isMate || move.san.endsWith('+');
  return {
    update: { side, figure, prevCell: move.from, cell: move.to },
    effect: {
      mate: isMate ? { matedSide: opposite(side), byFigure: figure } : null,
      shah: isCheck ? { shachedSide: opposite(side), byFigure: figure } : null,
      strike: strikeOf(board, move),
      castling: castlingOf(move),
      promotedTo: move.promotion
        ? promotedFigure(figure, move.promotion)
        : null,
    },
  };
};

// The same move as the engine writes it, such as "e7e8q".
export const toEngineMove = ({ update, effect }: PlayedMove) =>
  update.prevCell +
  update.cell +
  (effect.promotedTo ? letterOf(effect.promotedTo).toLowerCase() : '');
