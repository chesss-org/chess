import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import type { PlayedMove } from '@chess/contract';
import { START, addPly, pliesOf, type Ply } from './history.model.ts';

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
    this.#plies.value = pliesOf(moves);
    this.#chosen.value = null;
  }

  add(move: PlayedMove) {
    this.#plies.value = addPly(this.#plies.value, move);
  }

  show(count: number) {
    const last = this.#plies.value.length;
    this.#chosen.value = count >= last ? null : Math.max(0, count);
  }
}
