import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import './game-list.view.ts';
import './create-game.view.ts';
import './replay.view.ts';
import { liveNumbers } from './live.view.ts';
import { openings } from './openings.view.ts';

export class AppLobbyPage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;
  #close?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.#close = this.vm.lobby.open();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#close?.();
    this.#close = undefined;
  }

  render() {
    const live = this.vm.lobby.live.value;
    return html`<main class="mx-auto w-full max-w-7xl px-6 pt-6 pb-16">
      <h1 class="text-4xl sm:text-5xl">Your move.</h1>
      <p class="mt-2 text-default-500">
        Set a clock or join an open game. You need an account only to bet.
      </p>
      ${live ? liveNumbers(live) : null}
      <div
        class="mt-8 grid items-start gap-8 md:grid-cols-2 xl:grid-cols-[25rem_1fr_1fr]"
      >
        <app-replay class="order-last xl:order-none"></app-replay>
        <app-create-game
          .vm=${this.vm.lobby}
          .canBet=${this.vm.session.isAuthorized.value}
        ></app-create-game>
        <app-game-list .vm=${this.vm.lobby}></app-game-list>
      </div>
      ${openings}
    </main>`;
  }
}

customElements.define('app-lobby-page', AppLobbyPage);
