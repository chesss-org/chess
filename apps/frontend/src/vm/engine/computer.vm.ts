import { Chess, type Square } from 'chess.js';
import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import type { Cell, PromotionPiece, Side } from '@chess/contract';
import type {
  ComputerGame,
  ComputerGameStore,
} from '../../data/computer-game.store.ts';
import type { Engine, SearchLimit } from '../../data/engine.transport.ts';
import type { PlayableBoard, Promotion, Selection } from '../game/board.vm.ts';
import { HistoryVm } from '../game/history.vm.ts';
import { toEngineMove, toPlayedMove } from './played-move.model.ts';

export type Level = {
  id: string;
  name: string;
  hint: string;
  limit: SearchLimit;
  // How often it plays any legal move. The weakest engine still beats most beginners.
  slips: number;
};

export const LEVELS: Level[] = [
  {
    id: 'easy',
    name: 'Easy',
    hint: 'Gives pieces away',
    limit: { depth: 1, skill: 0 },
    slips: 0.3,
  },
  {
    id: 'medium',
    name: 'Medium',
    hint: 'Punishes simple mistakes',
    limit: { depth: 5, skill: 4 },
    slips: 0,
  },
  {
    id: 'hard',
    name: 'Hard',
    hint: 'Rarely gives you a chance',
    limit: { depth: 14 },
    slips: 0,
  },
];

const NO_SELECTION: Selection = { cell: null, moves: [] };

export type ComputerResult = {
  outcome: 'win' | 'loss' | 'draw';
  reason: string;
};

export type ComputerDeps = {
  store: Pick<ComputerGameStore, 'get' | 'save' | 'clear'>;
  loadEngine: () => Promise<Pick<Engine, 'search' | 'close'>>;
  random?: () => number;
  // So the answer does not appear before the eye has followed your move.
  pauseMs?: number;
};

const drawReason = (chess: Chess) => {
  if (chess.isStalemate()) return 'by stalemate';
  if (chess.isInsufficientMaterial()) return 'because nobody can give mate';
  if (chess.isThreefoldRepetition()) return 'by repetition';
  return 'after 50 moves without progress';
};

// A game against the engine, without a clock. It never reaches the server.
export class ComputerVm implements PlayableBoard {
  #deps: ComputerDeps;
  #engine?: ReturnType<ComputerDeps['loadEngine']>;
  // Knows the rules. The history knows what to draw.
  #chess = new Chess();
  #game = signal<Omit<ComputerGame, 'moves'> | null>(null);
  #result = signal<ComputerResult | null>(null);
  #failed = signal(false);
  #selection = signal<Selection>(NO_SELECTION);
  #promotion = signal<(Promotion & { from: Cell }) | null>(null);
  readonly history = new HistoryVm();
  // Null before the first game.
  readonly game: ReadonlySignal<Omit<ComputerGame, 'moves'> | null> =
    this.#game;
  readonly result: ReadonlySignal<ComputerResult | null> = this.#result;
  readonly failed: ReadonlySignal<boolean> = this.#failed;
  readonly selection: ReadonlySignal<Selection> = this.#selection;
  readonly promotion: ReadonlySignal<Promotion | null> = this.#promotion;
  readonly board = computed(() => this.history.position.value.board);
  readonly shah = computed(() => this.history.position.value.shah);

  constructor(deps: ComputerDeps) {
    this.#deps = deps;
    const saved = deps.store.get();
    if (saved) this.#begin(saved);
  }

  start(level: string, side: Side) {
    this.#begin({ level, side, moves: [] });
  }

  click(cell: Cell) {
    this.#promotion.value = null;
    const side = this.#game.value?.side;
    if (!side || this.#result.value || this.#chess.turn() !== side) return;
    const { cell: from, moves } = this.#selection.value;
    if (from && moves.includes(cell)) {
      this.#selection.value = NO_SELECTION;
      const figure = this.board.value[side][from];
      if (/pawn/.test(figure) && /[18]/.test(cell[1])) {
        this.#promotion.value = { figure, from, cell };
      } else {
        this.#move(from + cell);
      }
      return;
    }
    if (!this.board.value[side][cell]) return;
    const legal = this.#chess.moves({ square: cell as Square, verbose: true });
    this.#selection.value = { cell, moves: legal.map(({ to }) => to) };
  }

  promote(piece: PromotionPiece) {
    const promotion = this.#promotion.value;
    this.#promotion.value = null;
    if (!promotion) return;
    const letter = piece === 'K' ? 'n' : piece.toLowerCase();
    this.#move(promotion.from + promotion.cell + letter);
  }

  surrender() {
    this.#end({ outcome: 'loss', reason: 'by surrender' });
  }

  // After the engine could not load or crashed.
  retry() {
    this.#closeEngine();
    void this.#reply();
  }

  dispose() {
    this.#closeEngine();
  }

  #begin({ level, side, moves }: ComputerGame) {
    this.#chess = new Chess();
    this.#game.value = { level, side };
    this.#result.value = null;
    this.#selection.value = NO_SELECTION;
    this.#promotion.value = null;
    this.history.load([]);
    for (const move of moves) this.#play(move);
    void this.#reply();
  }

  #move(move: string) {
    this.#play(move);
    void this.#reply();
  }

  #play(engineMove: string) {
    const move = this.#chess.move(engineMove);
    this.history.add(toPlayedMove(this.board.value, move));
    const game = this.#game.value;
    if (!game) return;
    if (this.#chess.isCheckmate()) {
      const outcome = move.color === game.side ? 'win' : 'loss';
      this.#end({ outcome, reason: 'by checkmate' });
    } else if (this.#chess.isDraw()) {
      this.#end({ outcome: 'draw', reason: drawReason(this.#chess) });
    } else {
      this.#deps.store.save({ ...game, moves: this.#moves() });
    }
  }

  #moves() {
    return this.history.plies.value.map(({ move }) => toEngineMove(move));
  }

  async #reply() {
    const chess = this.#chess;
    const game = this.#game.value;
    if (!game || this.#result.value || chess.turn() === game.side) return;
    this.#failed.value = false;
    try {
      const { pauseMs = 400 } = this.#deps;
      const [move] = await Promise.all([
        this.#choose(game.level),
        new Promise((resolve) => setTimeout(resolve, pauseMs)),
      ]);
      // You may have given up or started again while it was thinking.
      if (chess === this.#chess && !this.#result.value) this.#play(move);
    } catch {
      this.#failed.value = true;
    }
  }

  async #choose(levelId: string) {
    const { loadEngine, random = Math.random } = this.#deps;
    const level = LEVELS.find(({ id }) => id === levelId) ?? LEVELS[0];
    if (random() < level.slips) {
      const moves = this.#chess.moves({ verbose: true });
      return moves[Math.floor(random() * moves.length)].lan;
    }
    this.#engine ??= loadEngine();
    const engine = await this.#engine;
    return (await engine.search(this.#moves(), level.limit)).best;
  }

  #end(result: ComputerResult) {
    this.#result.value = result;
    this.#selection.value = NO_SELECTION;
    this.#promotion.value = null;
    this.#deps.store.clear();
  }

  #closeEngine() {
    this.#engine?.then(
      (engine) => engine.close(),
      () => undefined,
    );
    this.#engine = undefined;
  }
}
