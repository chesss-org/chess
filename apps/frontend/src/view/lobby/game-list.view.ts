import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { arrowRightIcon, coinsIcon, invader } from '@chess/ui';
import type { LobbyGame, LobbyVm } from '../../vm/lobby.vm.ts';
import { dollars } from '../../vm/format.util.ts';
import { playerSeed } from '../player.util.ts';
import { View } from '../base.view.ts';
import { liveGames } from './live.view.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';

const empty = html`<div
  class="flex flex-col items-center gap-3 px-4 py-14 text-center"
>
  <div class="w-20 text-default-300">${invader}</div>
  <p class="font-display text-xl">No open games</p>
  <p class="text-sm text-default-500">
    Start one and it appears here for everyone.
  </p>
</div>`;

const row = (game: LobbyGame) =>
  html`<li>
    <a
      href="/game?action=join&id=${game.id}"
      class="game-row flex items-center gap-3 rounded-medium p-2 hover:bg-default-100 focus-visible:outline-2 focus-visible:outline-focus"
    >
      <chess-critter
        seed=${playerSeed({ userId: game.opponentId, name: game.opponent })}
      ></chess-critter>
      <span class="min-w-0 flex-1">
        <span class="block truncate">${game.opponent}</span>
        <span class="flex items-center gap-1.5 text-sm text-default-500"
          >${sideMark(game.sidepick)} ${SIDE_NAMES[game.sidepick]}</span
        >
      </span>
      ${
        game.bet > 0
          ? html`<span class="flex items-center gap-1 text-warning"
              >${coinsIcon}${dollars(game.bet)}</span
            >`
          : null
      }
      <span class="font-display text-2xl">${game.time}+${game.inc}</span>
      <span class="text-default-400">${arrowRightIcon}</span>
    </a>
  </li>`;

export class AppGameList extends View {
  static properties = { vm: { attribute: false } };
  declare vm: LobbyVm;

  render() {
    const games = this.vm.games.value;
    const live = this.vm.live.value;
    return html`<chess-card>
      <h2 slot="header" class="text-2xl">Open games</h2>
      ${
        games.length === 0
          ? empty
          : html`<ul class="max-h-[26rem] overflow-y-auto">
              ${repeat(games, (g) => g.id, row)}
            </ul>`
      }
      <p class="mt-4 text-center">
        <a href="/computer" class="text-warning underline">Play the computer</a>
      </p>
      ${live?.featured.length ? liveGames(live) : null}
    </chess-card>`;
  }
}

customElements.define('app-game-list', AppGameList);
