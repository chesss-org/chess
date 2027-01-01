import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import type { Cell, PlayedMove, ShahData, Side } from '@chess/contract';
import type { PuzzleStore } from '../data/puzzle.store.ts';
import { bestStreak } from './achievements.model.ts';
import type { PlayableBoard, Selection } from './game/board.vm.ts';
import { HighlightedCels } from './game/moves.model.ts';
import { applyMove, positionOf } from './game/position.model.ts';
import { dayOf, puzzleOf, type Puzzle } from './puzzle.model.ts';

const NO_SELECTION: Selection = { cell: null, moves: [] };
const REPLY_MS = 500;

export type PuzzleStatus = 'playing' | 'wrong' | 'solved';

// The same puzzle for everyone on one day. The browser checks the moves, so it costs the server nothing.
export class PuzzleVm implements PlayableBoard {
  #store: PuzzleStore;
  #day: number;
  #puzzle: Puzzle;
  #hints = new HighlightedCels();
  #position;
  #selection = signal<Selection>(NO_SELECTION);
  #status = signal<PuzzleStatus>('playing');
  #played = signal(0);
  #streak = signal(0);
  #timer?: ReturnType<typeof setTimeout>;
  readonly side: Side;
  readonly board;
  readonly selection: ReadonlySignal<Selection> = this.#selection;
  readonly status: ReadonlySignal<PuzzleStatus> = this.#status;
  // Days in a row, today included once it is solved.
  readonly streak: ReadonlySignal<number> = this.#streak;
  readonly promotion = signal(null);
  readonly movesLeft = computed(() => Math.ceil((3 - this.#played.value) / 2));
  readonly shah = computed<ShahData | null>(() =>
    this.#status.value === 'solved'
      ? { shachedSide: this.side === 'w' ? 'b' : 'w', byFigure: '' }
      : null,
  );

  constructor(store: PuzzleStore, now = Date.now()) {
    this.#store = store;
    this.#day = dayOf(now);
    this.#puzzle = puzzleOf(this.#day);
    this.side = this.#puzzle.side;
    this.#position = signal(positionOf(this.#puzzle.board));
    this.board = computed(() => this.#position.value.board);
    this.#streak.value = this.#savedStreak();
  }

  click(cell: Cell) {
    // Your moves are the even ones, the replies play themselves.
    if (this.#status.value === 'solved' || this.#played.value % 2 === 1) return;
    const { cell: from, moves } = this.#selection.value;
    if (from && moves.includes(cell)) {
      this.#selection.value = NO_SELECTION;
      this.#try(from, cell);
      return;
    }
    const board = this.board.value;
    const figure = board[this.side][cell];
    if (!figure) return;
    this.#hints.setData(board, this.side);
    this.#selection.value = {
      cell,
      moves: this.#hints.createPossibleMoves(figure, cell),
    };
  }

  promote() {}

  dispose() {
    clearTimeout(this.#timer);
  }

  #try(from: Cell, to: Cell) {
    if (this.#puzzle.moves[this.#played.value] !== from + to) {
      this.#status.value = 'wrong';
      return;
    }
    this.#status.value = 'playing';
    this.#play();
    if (this.#played.value === this.#puzzle.moves.length) this.#solve();
    else this.#timer = setTimeout(() => this.#play(), REPLY_MS);
  }

  #play() {
    const uci = this.#puzzle.moves[this.#played.value];
    const [prevCell, cell] = [uci.slice(0, 2), uci.slice(2)];
    const board = this.board.value;
    const side: Side = board.w[prevCell] ? 'w' : 'b';
    const strikedSide: Side = side === 'w' ? 'b' : 'w';
    const taken = board[strikedSide][cell];
    const move: PlayedMove = {
      update: { side, figure: board[side][prevCell], prevCell, cell },
      effect: {
        mate: null,
        shah: null,
        strike: taken ? { strikedSide, figure: taken, cell } : null,
      },
    };
    this.#position.value = applyMove(this.#position.value, move);
    this.#played.value++;
  }

  #solve() {
    this.#status.value = 'solved';
    const saved = this.#store.get();
    if (saved?.day === this.#day) return;
    const streak = this.#savedStreak() + 1;
    const best = Math.max(bestStreak(saved), streak);
    this.#store.save({ day: this.#day, streak, best });
    this.#streak.value = streak;
  }

  #savedStreak() {
    const saved = this.#store.get();
    return saved && saved.day >= this.#day - 1 ? saved.streak : 0;
  }
}
