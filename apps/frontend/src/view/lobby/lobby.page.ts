import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import './game-list.view.ts';
import './create-game.view.ts';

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
    return html`<main class="flex p-10">
      <app-game-list class="flex-1" .vm=${this.vm.lobby}></app-game-list>
      <app-create-game
        class="ml-2 basis-2/5"
        .vm=${this.vm.lobby}
        .canBet=${this.vm.session.isAuthorized.value}
      ></app-create-game>
    </main>`;
  }
}

customElements.define('app-lobby-page', AppLobbyPage);
