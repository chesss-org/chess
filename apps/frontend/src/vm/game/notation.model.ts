import type { Figure, PlainBoardState, PlayedMove } from '@chess/contract';
import { HighlightedCels } from './moves.model.ts';

const kindOf = (figure: Figure) => figure.replace(/\d+/, '');

// In figure ids K is the knight and Kn the king.
const LETTERS: Record<string, string> = { K: 'N', Kn: 'K', pawn: '' };
export const letterOf = (figure: Figure) => {
  const kind = kindOf(figure);
  return LETTERS[kind] ?? kind;
};

// Two knights can often reach one square: then the notation says which one moved.
// A pinned piece counts too, so the hint is sometimes there without need.
const origin = (board: PlainBoardState, { update }: PlayedMove) => {
  const { figure, prevCell, cell, side } = update;
  const moves = new HighlightedCels();
  moves.setData(board, side);
  const rivals = Object.entries(board[side])
    .filter(
      ([from, other]) =>
        from !== prevCell &&
        kindOf(other) === kindOf(figure) &&
        moves.createPossibleMoves(other, from).includes(cell),
    )
    .map(([from]) => from);
  if (rivals.length === 0) return '';
  if (rivals.every((from) => from[0] !== prevCell[0])) return prevCell[0];
  if (rivals.every((from) => from[1] !== prevCell[1])) return prevCell[1];
  return prevCell;
};

const body = (board: PlainBoardState, move: PlayedMove) => {
  const { figure, prevCell, cell } = move.update;
  const { castling, strike, promotedTo } = move.effect;
  if (castling) return cell[0] === 'g' ? 'O-O' : 'O-O-O';
  const takes = strike ? 'x' : '';
  if (kindOf(figure) === 'pawn') {
    const promotion = promotedTo ? `=${letterOf(promotedTo)}` : '';
    return `${strike ? prevCell[0] : ''}${takes}${cell}${promotion}`;
  }
  return `${letterOf(figure)}${origin(board, move)}${takes}${cell}`;
};

// Standard algebraic notation, such as Nbd7 or exd5+. The board is the one before the move.
export const notation = (board: PlainBoardState, move: PlayedMove) => {
  const { mate, shah } = move.effect;
  return body(board, move) + (mate ? '#' : shah ? '+' : '');
};
