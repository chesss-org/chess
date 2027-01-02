import { html } from 'lit';
import { effect } from '@preact/signals-core';
import type { AppVm } from '../../vm/app.vm.ts';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { View } from '../base.view.ts';

export class AppGamePage extends View {
  static properties = {
    vm: { attribute: false },
    action: { attribute: false },
    gameId: { attribute: false },
    key: { attribute: false },
  };
  declare vm: AppVm;
  declare action: string | null;
  declare gameId: string | null;
  declare key: string | null;
  #game?: GameVm;
  #stopAddress?: () => void;

  connectedCallback() {
    super.connectedCallback();
    // Only the views load late. The view model listens from the start, so no event is missed.
    void import('./table.view.ts');
    const game = this.vm.openGame();
    this.#game = game;
    game.enter(this.action, this.gameId, this.key);
    // A reload returns to this game, also after a wait or a rematch.
    this.#stopAddress = effect(() => {
      const id = game.config.value?.gameId;
      if (id) history.replaceState(null, '', `/game?action=rejoin&id=${id}`);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#stopAddress?.();
    this.vm.closeGame();
    this.#game = undefined;
  }

  render() {
    const game = this.#game;
    const config = game?.config.value;
    if (!game) return null;
    if (!config) {
      return html`<app-waiting
        .vm=${game}
        .joins=${!!this.action}
      ></app-waiting>`;
    }
    return html`<main
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-4 px-4 py-6 lg:flex-row lg:items-stretch"
    >
      <div class="relative">
        <app-board .vm=${game.board} .side=${config.side}></app-board>
        <app-game-result .vm=${game}></app-game-result>
      </div>
      <app-side-panel
        class="w-full max-w-160 lg:max-w-96"
        .vm=${game}
        .settings=${this.vm.settings}
        .profile=${this.vm.session.profile.value}
      ></app-side-panel>
    </main>`;
  }
}

customElements.define('app-game-page', AppGamePage);
