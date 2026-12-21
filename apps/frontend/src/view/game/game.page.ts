import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { View } from '../base.view.ts';
import './board.view.ts';
import './chat.view.ts';
import './side-panel.view.ts';

export class AppGamePage extends View {
  static properties = {
    vm: { attribute: false },
    action: { attribute: false },
    gameId: { attribute: false },
  };
  declare vm: AppVm;
  declare action: string | null;
  declare gameId: string | null;
  #game?: GameVm;

  connectedCallback() {
    super.connectedCallback();
    this.#game = this.vm.game();
    this.#game.enter(this.action, this.gameId);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#game?.dispose();
    this.#game = undefined;
  }

  render() {
    const game = this.#game;
    const config = game?.config.value;
    return html`<div class="flex h-[calc(100vh-64px)] flex-col justify-center">
      <div class="flex w-full items-center justify-center">
        ${
          game && config
            ? html`<app-chat class="self-stretch" .vm=${game.chat}></app-chat>
                <app-board .vm=${game.board} .side=${config.side}></app-board>
                <app-side-panel
                  class="self-stretch"
                  .vm=${game}
                ></app-side-panel>`
            : html`<chess-loader></chess-loader>`
        }
      </div>
    </div>`;
  }
}

customElements.define('app-game-page', AppGamePage);
