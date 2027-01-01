import { Chess } from 'chess.js';
import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import type { Engine } from '../../data/engine.transport.ts';
import { START, addPly, type Ply } from '../game/history.model.ts';
import type { HistoryVm } from '../game/history.vm.ts';
import { judge, type Verdict } from './judge.model.ts';
import { toEngineMove, toPlayedMove } from './played-move.model.ts';

// About 0.1 s for a position on a laptop, and enough to see every usual tactic.
const DEPTH = 12;

export type Mark = { verdict: Verdict; better: Ply };
export type AnalysisStatus = 'idle' | 'running' | 'done' | 'failed';

export type AnalysisDeps = {
  history: HistoryVm;
  loadEngine: () => Promise<Pick<Engine, 'search' | 'close'>>;
};

const betterPly = (played: Ply[], fen: string, best: string): Ply => {
  const { board } = played.at(-1)?.position ?? START;
  const move = toPlayedMove(board, new Chess(fen).move(best));
  return addPly(played, move)[played.length];
};

// Finds the moves of a finished game that lost a lot, and what to play instead.
export class AnalysisVm {
  #deps: AnalysisDeps;
  #disposed = false;
  #status = signal<AnalysisStatus>('idle');
  #marks = signal<(Mark | null)[]>([]);
  readonly status: ReadonlySignal<AnalysisStatus> = this.#status;
  // One for each move that is checked already.
  readonly marks: ReadonlySignal<(Mark | null)[]> = this.#marks;
  readonly current = computed(
    () => this.#marks.value[this.#deps.history.count.value - 1] ?? null,
  );

  constructor(deps: AnalysisDeps) {
    this.#deps = deps;
  }

  count(side: 'w' | 'b', verdict: Verdict) {
    const first = side === 'w' ? 0 : 1;
    return this.#marks.value.filter(
      (mark, i) => i % 2 === first && mark?.verdict === verdict,
    ).length;
  }

  async start() {
    this.#status.value = 'running';
    this.#marks.value = [];
    try {
      const engine = await this.#deps.loadEngine();
      try {
        await this.#check(engine);
      } finally {
        engine.close();
      }
      this.#status.value = 'done';
    } catch {
      this.#status.value = 'failed';
    }
  }

  dispose() {
    this.#disposed = true;
  }

  async #check(engine: Pick<Engine, 'search'>) {
    const plies = this.#deps.history.plies.value;
    const moves = plies.map(({ move }) => toEngineMove(move));
    const chess = new Chess();
    let before = await engine.search([], { depth: DEPTH });
    for (const [i, move] of moves.entries()) {
      if (this.#disposed) return;
      const fen = chess.fen();
      chess.move(move);
      const after = chess.isGameOver()
        ? { best: '', score: chess.isCheckmate() ? -Infinity : 0 }
        : await engine.search(moves.slice(0, i + 1), { depth: DEPTH });
      const verdict =
        move === before.best ? null : judge(before.score, -after.score);
      const mark = verdict && {
        verdict,
        better: betterPly(plies.slice(0, i), fen, before.best),
      };
      this.#marks.value = [...this.#marks.value, mark];
      before = after;
    }
  }
}
