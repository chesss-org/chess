import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  type BoardUpdate,
  type Cell,
  type Figure,
  type PlainBoardState,
  type PlayedMove,
  type PromotionPiece,
  type Side,
  type Turn,
} from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
import { isOtherGame } from './game-id.util.ts';
import { HighlightedCels } from './moves.model.ts';
import { applyMove, positionOf } from './position.model.ts';

export type Selection = { cell: Cell | null; moves: Cell[] };
export type Promotion = { figure: Figure; cell: Cell };

// What the board view needs. A puzzle plays on it too.
export type PlayableBoard = Pick<
  BoardVm,
  'board' | 'selection' | 'shah' | 'promotion' | 'click' | 'promote'
>;

const NO_SELECTION: Selection = { cell: null, moves: [] };

export class BoardVm {
  #channel: GameChannel;
  #gameId: () => number | undefined;
  #side: Side = 'w';
  #moves = new HighlightedCels();
  #position = signal(positionOf({ w: {}, b: {} }));
  #selection = signal<Selection>(NO_SELECTION);
  #promotion = signal<Promotion | null>(null);
  #off: () => void;
  readonly board = computed(() => this.#position.value.board);
  readonly selection: ReadonlySignal<Selection> = this.#selection;
  readonly shah = computed(() => this.#position.value.shah);
  readonly mate = computed(() => this.#position.value.mate);
  readonly striked = computed(() => this.#position.value.striked);
  readonly promotion: ReadonlySignal<Promotion | null> = this.#promotion;

  constructor(channel: GameChannel, gameId: () => number | undefined) {
    this.#channel = channel;
    this.#gameId = gameId;
    this.#off = channel.on(Game.boardUpdate, (update) => this.#apply(update));
  }

  reset(board: PlainBoardState, side: Side, moves: PlayedMove[] = []) {
    this.#side = side;
    const { striked } = moves.reduce(applyMove, positionOf(board));
    this.#position.value = { ...positionOf(board), striked };
    this.#moves.setData(board, side);
    this.#selection.value = NO_SELECTION;
    this.#promotion.value = null;
  }

  click(cell: Cell) {
    this.#promotion.value = null;
    const board = this.board.value;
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

  #apply(move: BoardUpdate) {
    if (isOtherGame(move.gameId, this.#gameId())) return;
    this.#position.value = applyMove(this.#position.value, move);
    this.#moves.setUpdatedBoard(this.#position.value.board, move.update);
  }
}
