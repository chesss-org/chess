import { html } from 'lit';
import type { LobbyVm } from '../vm/lobby.vm.ts';
import { View } from './base.view.ts';
import { navigate } from './app.router.ts';

export class AppPendingGame extends View {
  static properties = { vm: { attribute: false } };
  declare vm: LobbyVm;

  render() {
    const pending = this.vm.pendingGame.value;
    if (!pending) return null;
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
      Pending Game
      <chess-button slot="end" size="sm" aria-label="Leave" @click=${leave}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </chess-button>
    </chess-button>`;
  }
}

customElements.define('app-pending-game', AppPendingGame);
