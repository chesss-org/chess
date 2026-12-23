import { signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  type BoardUpdate,
  type Cell,
  type Figure,
  type MateData,
  type PlainBoardState,
  type PromotionPiece,
  type ShahData,
  type Side,
  type Turn,
} from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
import { HighlightedCels } from './moves.model.ts';

export type Selection = { cell: Cell | null; moves: Cell[] };
export type Striked = { w: Figure[]; b: Figure[] };

export type Promotion = { figure: Figure; cell: Cell };

const NO_SELECTION: Selection = { cell: null, moves: [] };

export class BoardVm {
  #channel: GameChannel;
  #gameId: () => number | undefined;
  #side: Side = 'w';
  #moves = new HighlightedCels();
  #board = signal<PlainBoardState>({ w: {}, b: {} });
  #selection = signal<Selection>(NO_SELECTION);
  #shah = signal<ShahData | null>(null);
  #mate = signal<MateData | null>(null);
  #striked = signal<Striked>({ w: [], b: [] });
  #promotion = signal<Promotion | null>(null);
  #off: () => void;
  readonly board: ReadonlySignal<PlainBoardState> = this.#board;
  readonly selection: ReadonlySignal<Selection> = this.#selection;
  readonly shah: ReadonlySignal<ShahData | null> = this.#shah;
  readonly mate: ReadonlySignal<MateData | null> = this.#mate;
  readonly striked: ReadonlySignal<Striked> = this.#striked;
  readonly promotion: ReadonlySignal<Promotion | null> = this.#promotion;

  constructor(channel: GameChannel, gameId: () => number | undefined) {
    this.#channel = channel;
    this.#gameId = gameId;
    this.#off = channel.on(Game.boardUpdate, (update) => this.#apply(update));
  }

  reset(board: PlainBoardState, side: Side) {
    this.#side = side;
    this.#board.value = { w: { ...board.w }, b: { ...board.b } };
    this.#moves.setData(this.#board.value, side);
    this.#selection.value = NO_SELECTION;
    this.#promotion.value = null;
    this.#shah.value = null;
    this.#mate.value = null;
    this.#striked.value = { w: [], b: [] };
  }

  click(cell: Cell) {
    this.#promotion.value = null;
    const board = this.#board.value;
    const selected = this.#selection.value;
    if (selected.cell && selected.moves.includes(cell)) {
      const figure = board.w[selected.cell] || board.b[selected.cell];
      this.#selection.value = NO_SELECTION;
      if (/pawn/.test(figure) && /[18]/.test(cell[1])) {
        this.#promotion.value = { figure, cell };
      } else {
        this.#move({ figure, cell });
      }
      return;
    }
    const figure = board[this.#side][cell];
    if (figure) {
      this.#selection.value = {
        cell,
        moves: this.#moves.createPossibleMoves(figure, cell),
      };
    }
  }

  promote(piece: PromotionPiece) {
    const promotion = this.#promotion.value;
    if (promotion) this.#move({ ...promotion, promotion: piece });
    this.#promotion.value = null;
  }

  dispose() {
    this.#off();
  }

  #move(turn: Omit<Turn, 'gameId'>) {
    const gameId = this.#gameId();
    if (gameId !== undefined) {
      this.#channel.emit(Emit.figureMove, { gameId, ...turn });
    }
  }

  #apply({ effect, update }: BoardUpdate) {
    const current = this.#board.value;
    const next = { w: { ...current.w }, b: { ...current.b } };
    if (effect.strike) {
      const { cell, figure, strikedSide } = effect.strike;
      delete next[strikedSide][cell];
      const striked = this.#striked.value;
      this.#striked.value = {
        ...striked,
        [strikedSide]: [...striked[strikedSide], figure],
      };
    }
    delete next[update.side][update.prevCell];
    next[update.side][update.cell] = effect.promotedTo ?? update.figure;
    if (effect.castling) {
      const { figure, from, to } = effect.castling;
      delete next[update.side][from];
      next[update.side][to] = figure;
    }
    this.#shah.value = effect.shah ?? null;
    if (effect.mate) this.#mate.value = effect.mate;
    this.#board.value = next;
    this.#moves.setUpdatedBoard(next, update);
  }
}
