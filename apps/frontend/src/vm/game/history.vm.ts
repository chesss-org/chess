import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import type { PlayedMove } from '@chess/contract';
import { notation } from './notation.model.ts';
import { START, applyMove, type Position } from './position.model.ts';

export type Ply = { move: PlayedMove; notation: string; position: Position };

const isSame = (a: PlayedMove, b: PlayedMove) =>
  a.update.side === b.update.side &&
  a.update.figure === b.update.figure &&
  a.update.prevCell === b.update.prevCell &&
  a.update.cell === b.update.cell;

// The moves of a game and the one that is looked at. Without a choice it follows the last move.
export class HistoryVm {
  #plies = signal<Ply[]>([]);
  #chosen = signal<number | null>(null);
  readonly plies: ReadonlySignal<Ply[]> = this.#plies;
  // How many moves are played in the position that is shown.
  readonly count = computed(
    () => this.#chosen.value ?? this.#plies.value.length,
  );
  readonly position = computed(
    () => this.#plies.value[this.count.value - 1]?.position ?? START,
  );
  readonly lastCell = computed(
    () => this.#plies.value[this.count.value - 1]?.move.update.cell,
  );

  load(moves: PlayedMove[]) {
    this.#plies.value = [];
    this.#chosen.value = null;
    moves.forEach((move) => this.add(move));
  }

  add(move: PlayedMove) {
    const plies = this.#plies.value;
    const last = plies.at(-1);
    // A move made while the history was loading comes twice.
    if (last && isSame(last.move, move)) return;
    const before = last?.position ?? START;
    this.#plies.value = [
      ...plies,
      {
        move,
        notation: notation(before.board, move),
        position: applyMove(before, move),
      },
    ];
  }

  show(count: number) {
    const last = this.#plies.value.length;
    this.#chosen.value = count >= last ? null : Math.max(0, count);
  }
}
