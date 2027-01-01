import { html } from 'lit';
import { invader } from '@chess/ui';
import type { AppVm } from '../../vm/app.vm.ts';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { View } from '../base.view.ts';
import { message } from '../message.view.ts';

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
    // Only the views load late. The view model listens from the start, so no event is missed.
    void import('./table.view.ts');
    this.#game = this.vm.openGame();
    this.#game.enter(this.action, this.gameId);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.vm.closeGame();
    this.#game = undefined;
  }

  render() {
    const game = this.#game;
    const config = game?.config.value;
    if (!game || !config) return this.waiting();
    const end = game.result.value;
    return html`<main
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-4 px-4 py-6 lg:flex-row lg:items-stretch"
    >
      <div class="relative">
        <app-board .vm=${game.board} .side=${config.side}></app-board>
        ${
          end
            ? html`<app-game-result
                .result=${end}
                .tournamentId=${config.tournamentId}
              ></app-game-result>`
            : null
        }
      </div>
      <app-side-panel
        class="w-full max-w-160 lg:max-w-96"
        .vm=${game}
        .settings=${this.vm.settings}
        .profile=${this.vm.session.profile.value}
      ></app-side-panel>
    </main>`;
  }

  private waiting() {
    const icon = html`<div
      class="animate-bounce text-primary motion-reduce:animate-none"
    >
      ${invader}
    </div>`;
    return this.action
      ? message({ icon, title: 'Setting up the board', text: 'One moment.' })
      : message({
          icon,
          title: 'Waiting for an opponent',
          text: 'Your game is in the lobby. Keep this page open: the board appears when someone joins.',
        });
  }
}

customElements.define('app-game-page', AppGamePage);
