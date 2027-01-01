import { html } from 'lit';
import { closeIcon } from '@chess/ui';
import type { LobbyVm } from '../vm/lobby.vm.ts';
import { View } from './base.view.ts';
import { navigate, route } from './app.router.ts';

export class AppPendingGame extends View {
  static properties = { vm: { attribute: false } };
  declare vm: LobbyVm;

  render() {
    const pending = this.vm.pendingGame.value;
    if (!pending || route.value.pathname === '/game') return null;
    const leave = (e: Event) => {
      e.stopPropagation();
      this.vm.leave();
    };
    return html`<chess-button
      color="primary"
      @click=${() => navigate(`/game?action=rejoin&id=${pending}`)}
    >
      <chess-spinner
        slot="start"
        size="sm"
        color="warning"
        class="mr-2"
      ></chess-spinner>
      Back to your game
      <chess-button slot="end" size="sm" aria-label="Leave" @click=${leave}>
        ${closeIcon}
      </chess-button>
    </chess-button>`;
  }
}

customElements.define('app-pending-game', AppPendingGame);
