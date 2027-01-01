import { html } from 'lit';
import { trophyIcon } from '@chess/ui';
import type { AppVm } from '../../vm/app.vm.ts';
import { PuzzleVm } from '../../vm/puzzle.vm.ts';
import { puzzleSounds } from '../../vm/sounds.model.ts';
import { View } from '../base.view.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';
import { player } from '../sound.util.ts';
import '../settings.view.ts';
import '../game/board.view.ts';

export class AppPuzzlePage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;
  #puzzle?: PuzzleVm;
  #stopSounds?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.#puzzle = new PuzzleVm(this.vm.deps.puzzles);
    this.#stopSounds = puzzleSounds(this.#puzzle, player(this.vm.settings));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#stopSounds?.();
    this.#puzzle?.dispose();
    this.#puzzle = undefined;
  }

  private status(vm: PuzzleVm) {
    switch (vm.status.value) {
      case 'solved':
        return html`<p class="flex items-center gap-2 text-success">
          ${trophyIcon} Solved. The next one comes at midnight UTC.
        </p>`;
      case 'wrong':
        return html`<p class="text-danger">
          That move does not force mate. Try another one.
        </p>`;
      default:
        return html`<p>
          ${
            vm.movesLeft.value > 1
              ? 'Find the move that forces mate in two.'
              : 'Right. Now finish it.'
          }
        </p>`;
    }
  }

  render() {
    const vm = this.#puzzle;
    if (!vm) return null;
    return html`<main
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-6 px-4 py-6 lg:flex-row lg:items-start"
    >
      <app-board .vm=${vm} .side=${vm.side}></app-board>
      <div class="flex w-full max-w-160 flex-col gap-4 lg:max-w-80">
        <h1 class="text-4xl">Daily puzzle</h1>
        <p class="flex items-center gap-2 text-default-500">
          ${sideMark(vm.side)} ${SIDE_NAMES[vm.side]} to move, mate in two
        </p>
        <div role="status" class="rounded-large bg-content1 p-4">
          ${this.status(vm)}
        </div>
        ${
          vm.streak.value > 0
            ? html`<p>
                <span class="font-display text-3xl text-warning"
                  >${vm.streak.value}</span
                >
                ${vm.streak.value === 1 ? 'day' : 'days'} in a row
              </p>`
            : null
        }
        <p class="text-sm text-default-500">
          Everyone gets the same position today.
        </p>
        <app-settings .vm=${this.vm.settings}></app-settings>
      </div>
    </main>`;
  }
}

customElements.define('app-puzzle-page', AppPuzzlePage);
