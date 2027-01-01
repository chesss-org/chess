import { html } from 'lit';
import type { Side } from '@chess/contract';
import { toPieces, type Ply } from '../../vm/game/history.model.ts';
import type { Mark } from '../../vm/engine/analysis.vm.ts';
import type { HistoryVm } from '../../vm/game/history.vm.ts';
import type { SettingsVm } from '../../vm/settings.vm.ts';
import { boardSounds } from '../../vm/sounds.model.ts';
import { sideMark } from '../side.util.ts';
import { View } from '../base.view.ts';
import { player } from '../sound.util.ts';
import '../game/move-list.view.ts';
import '../mini-board.view.ts';
import '../settings.view.ts';

const STEPS: Record<string, (vm: HistoryVm) => number> = {
  ArrowLeft: (vm) => vm.count.value - 1,
  ArrowRight: (vm) => vm.count.value + 1,
  Home: () => 0,
  End: (vm) => vm.plies.value.length,
};

export type Seat = { name: string; seed: string | number; note?: unknown };

// A board that is looked at, move by move, with the players and the list of moves.
export class AppPlayback extends View {
  static properties = {
    vm: { attribute: false },
    white: { attribute: false },
    black: { attribute: false },
    title: { attribute: false },
    marks: { attribute: false },
    instead: { attribute: false },
    note: { attribute: false },
    settings: { attribute: false },
  };
  declare vm: HistoryVm;
  declare white: Seat;
  declare black: Seat;
  declare title: string;
  declare marks?: (Mark | null)[];
  // A move to show on the board in place of the one that was played.
  declare instead?: Ply | null;
  // Shown under the list of moves.
  declare note?: unknown;
  declare settings: SettingsVm;
  #stopSounds?: () => void;

  #onKey = (e: KeyboardEvent) => {
    const step = STEPS[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    this.vm.show(step(this.vm));
  };

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this.#onKey);
  }

  firstUpdated() {
    this.#stopSounds = boardSounds(
      () => this.vm.position.value,
      player(this.settings),
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#stopSounds?.();
    window.removeEventListener('keydown', this.#onKey);
  }

  private seat(side: Side, { name, seed, note }: Seat) {
    return html`<div
      class="flex items-center gap-3 rounded-large bg-content1 p-3"
    >
      <chess-critter seed=${seed}></chess-critter>
      <span class="flex min-w-0 flex-1 items-center gap-2"
        >${sideMark(side)}<span class="truncate">${name}</span></span
      >
      ${note}
    </div>`;
  }

  private step(key: string, label: string, text: string, disabled: boolean) {
    return html`<chess-button
      size="sm"
      full-width
      aria-label=${label}
      ?disabled=${disabled}
      @click=${() => this.vm.show(STEPS[key](this.vm))}
      >${text}</chess-button
    >`;
  }

  render() {
    const { vm } = this;
    const atStart = vm.count.value === 0;
    const atEnd = vm.count.value === vm.plies.value.length;
    const position = this.instead?.position ?? vm.position.value;
    return html`<main
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-4 px-4 py-6 lg:flex-row lg:items-stretch"
    >
      <app-mini-board
        class="block w-full max-w-[min(40rem,calc(100vh-7rem))]"
        role="img"
        aria-label=${`Position after ${vm.count.value} moves`}
        .pieces=${toPieces(position.board)}
        .highlight=${this.instead?.move.update.cell ?? vm.lastCell.value}
      ></app-mini-board>
      <div class="flex w-full max-w-160 flex-col gap-3 lg:max-w-96">
        <h1 class="text-3xl">${this.title}</h1>
        ${this.seat('b', this.black)}
        <div
          class="h-60 rounded-large bg-content1 lg:h-auto lg:min-h-40 lg:grow lg:basis-0"
        >
          <app-move-list
            class="block h-full"
            .plies=${vm.plies.value}
            .count=${vm.count.value}
            .select=${(count: number) => vm.show(count)}
            .marks=${this.marks}
          ></app-move-list>
        </div>
        ${this.note}
        <div class="grid grid-cols-4 gap-2">
          ${this.step('Home', 'First position', '|<', atStart)}
          ${this.step('ArrowLeft', 'Previous move', '<', atStart)}
          ${this.step('ArrowRight', 'Next move', '>', atEnd)}
          ${this.step('End', 'Last move', '>|', atEnd)}
        </div>
        ${this.seat('w', this.white)}
        <app-settings .vm=${this.settings}></app-settings>
      </div>
    </main>`;
  }
}

customElements.define('app-playback', AppPlayback);
