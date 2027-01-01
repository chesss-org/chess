import { html } from 'lit';
import { flagIcon } from '@chess/ui';
import type { Side } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { ComputerVm, LEVELS, type Level } from '../../vm/engine/computer.vm.ts';
import { avatarSeed } from '../../vm/profile.model.ts';
import { computerSounds } from '../../vm/sounds.model.ts';
import { View } from '../base.view.ts';
import { TITLES } from '../game/result.view.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';
import { player } from '../sound.util.ts';
import '../settings.view.ts';
import '../game/board.view.ts';
import '../game/move-list.view.ts';
import '../spectate/game-review.view.ts';

const SIDES = ['w', 'rand', 'b'] as const;

const sideOf = (pick: (typeof SIDES)[number]): Side =>
  pick === 'rand' ? (Math.random() < 0.5 ? 'w' : 'b') : pick;

export class AppComputerPage extends View {
  static properties = {
    vm: { attribute: false },
    level: { state: true },
    reviewing: { state: true },
  };
  declare vm: AppVm;
  declare level: Level;
  declare reviewing: boolean;
  #computer?: ComputerVm;
  #stopSounds?: () => void;

  constructor() {
    super();
    this.level = LEVELS[0];
    this.reviewing = false;
  }

  connectedCallback() {
    super.connectedCallback();
    const { computerGames, loadEngine } = this.vm.deps;
    this.#computer = new ComputerVm({ store: computerGames, loadEngine });
    const play = player(this.vm.settings);
    // The replay of the review has its own sounds.
    this.#stopSounds = computerSounds(this.#computer, (sound) => {
      if (!this.reviewing) play(sound);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#stopSounds?.();
    this.#computer?.dispose();
    this.#computer = undefined;
  }

  private start(vm: ComputerVm, pick: (typeof SIDES)[number]) {
    this.reviewing = false;
    vm.start(this.level.id, sideOf(pick));
  }

  private levelButton(level: Level) {
    const active = this.level === level;
    return html`<button
      class="cursor-pointer rounded-medium border-2 py-3 font-display text-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        active
          ? 'border-warning text-warning'
          : 'border-default-200 hover:border-default-400'
      }"
      aria-pressed=${active}
      @click=${() => (this.level = level)}
    >
      ${level.name}
    </button>`;
  }

  private setup(vm: ComputerVm) {
    return html`<div>
        <div class="grid grid-cols-3 gap-2">
          ${LEVELS.map((level) => this.levelButton(level))}
        </div>
        <p class="mt-2 text-sm text-default-500">${this.level.hint}.</p>
      </div>
      <p class="text-sm text-default-500">Start playing as</p>
      <div class="grid grid-cols-3 gap-2">
        ${SIDES.map(
          (side) =>
            html`<chess-button
              color=${side === 'rand' ? 'primary' : 'default'}
              full-width
              @click=${() => this.start(vm, side)}
              ><span slot="start" class="flex">${sideMark(side)}</span
              >${SIDE_NAMES[side]}</chess-button
            >`,
        )}
      </div>
      <p class="text-sm text-default-500">
        No clock, and your rating stays the same. The computer is
        <a
          class="underline"
          href="https://github.com/nmrugg/stockfish.js"
          target="_blank"
          rel="noopener"
          >Stockfish</a
        >, free software under the
        <a class="underline" href="/engine/LICENSE.txt" target="_blank">GPL</a>.
      </p>`;
  }

  private status(vm: ComputerVm, side: Side) {
    if (vm.failed.value) {
      return html`<p class="mb-3 text-danger">The computer did not load.</p>
        <chess-button size="sm" @click=${() => vm.retry()}
          >Try again</chess-button
        >`;
    }
    const result = vm.result.value;
    if (result) {
      return html`<h2 class="text-3xl">${TITLES[result.outcome]}</h2>
        <p class="text-default-500">${result.reason}</p>`;
    }
    const played = vm.history.plies.value.length;
    const yours = (played % 2 === 0) === (side === 'w');
    return yours ? 'Your move.' : 'The computer is thinking.';
  }

  private table(vm: ComputerVm, side: Side) {
    const plies = vm.history.plies.value;
    return html`<div role="status" class="rounded-large bg-content1 p-4">
        ${this.status(vm, side)}
      </div>
      <div
        class="h-60 rounded-large bg-content1 lg:h-auto lg:min-h-40 lg:grow lg:basis-0"
      >
        <app-move-list
          class="block h-full"
          .plies=${plies}
          .count=${plies.length}
        ></app-move-list>
      </div>
      ${
        vm.result.value
          ? html`${
              plies.length > 0
                ? html`<chess-button
                    color="primary"
                    full-width
                    @click=${() => this.review(vm)}
                    >Review the game</chess-button
                  >`
                : null
            }
            ${this.setup(vm)}`
          : html`<chess-button size="sm" @click=${() => vm.surrender()}
              ><span slot="start">${flagIcon}</span>Surrender</chess-button
            >`
      }`;
  }

  private review(vm: ComputerVm) {
    vm.history.show(0);
    this.reviewing = true;
  }

  private leaveReview(vm: ComputerVm) {
    vm.history.show(vm.history.plies.value.length);
    this.reviewing = false;
  }

  private seat(vm: ComputerVm, side: Side) {
    const profile = this.vm.session.profile.value;
    return vm.game.value?.side === side
      ? { name: 'You', seed: profile ? avatarSeed(profile) : '' }
      : { name: 'Computer', seed: 'Computer' };
  }

  render() {
    const vm = this.#computer;
    if (!vm) return null;
    const game = vm.game.value;
    if (this.reviewing) {
      return html`<app-game-review
          .history=${vm.history}
          .loadEngine=${this.vm.deps.loadEngine}
          .settings=${this.vm.settings}
          .title=${'Game against the computer'}
          .white=${this.seat(vm, 'w')}
          .black=${this.seat(vm, 'b')}
        ></app-game-review>
        <div class="flex justify-center pb-6">
          <chess-button @click=${() => this.leaveReview(vm)}
            >Play again</chess-button
          >
        </div>`;
    }
    return html`<main
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-4 px-4 py-6 lg:flex-row lg:items-stretch"
    >
      <app-board .vm=${vm} .side=${game?.side ?? 'w'}></app-board>
      <div class="flex w-full max-w-160 flex-col gap-4 lg:max-w-96">
        <h1 class="text-4xl">Play the computer</h1>
        ${game ? this.table(vm, game.side) : this.setup(vm)}
        <app-settings .vm=${this.vm.settings}></app-settings>
      </div>
    </main>`;
  }
}

customElements.define('app-computer-page', AppComputerPage);
