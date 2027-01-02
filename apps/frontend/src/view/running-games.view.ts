import { html } from 'lit';
import { closeIcon } from '@chess/ui';
import type { RunningGame } from '@chess/contract';
import type { AppVm } from '../vm/app.vm.ts';
import { View } from './base.view.ts';
import { navigate } from './app.router.ts';

const isMyMove = ({ side, turn }: RunningGame) => !!side && side === turn;
const link = ({ gameId }: RunningGame) => `/game?action=rejoin&id=${gameId}`;

// The running games that are not on the screen.
export class AppRunningGames extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;

  private one(game: RunningGame) {
    const leave = (e: Event) => {
      e.stopPropagation();
      this.vm.running.leave(game.gameId);
    };
    return html`<chess-button
      color="primary"
      @click=${() => navigate(link(game))}
    >
      ${isMyMove(game) ? 'Your move' : 'Back to your game'}
      <chess-button slot="end" size="sm" aria-label="Leave" @click=${leave}>
        ${closeIcon}
      </chess-button>
    </chess-button>`;
  }

  private several(games: RunningGame[]) {
    const waiting = games.filter(isMyMove).length;
    const label = `${games.length} games${waiting ? `, ${waiting} to move` : ''}`;
    const contents = games.map((game) => ({
      href: link(game),
      name: `Game ${game.gameId}: ${isMyMove(game) ? 'your move' : 'their move'}`,
    }));
    return html`<chess-dropdown
      label=${label}
      .contents=${contents}
    ></chess-dropdown>`;
  }

  render() {
    const { running, openId } = this.vm;
    const games = running.games.value.filter((g) => g.gameId !== openId.value);
    if (games.length === 0) return null;
    return games.length === 1 ? this.one(games[0]) : this.several(games);
  }
}

customElements.define('app-running-games', AppRunningGames);
