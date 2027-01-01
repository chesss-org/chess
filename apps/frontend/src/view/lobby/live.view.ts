import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { GameData, LiveStats } from '@chess/contract';

const count = (n: number, one: string, many: string) =>
  html`<span class="font-display text-2xl text-warning">${n}</span> ${
      n === 1 ? one : many
    }`;

export const liveNumbers = ({ online, games }: LiveStats) =>
  html`<p class="mt-2 text-default-500">
    ${count(online, 'player', 'players')} online,
    ${count(games, 'game', 'games')} running
  </p>`;

const row = ({ id, players }: GameData) =>
  html`<li>
    <a
      href="/watch?id=${id}"
      class="block truncate rounded-medium p-2 hover:bg-default-100 focus-visible:outline-2 focus-visible:outline-focus"
      >${players.map((player) => player.name).join(' vs ')}</a
    >
  </li>`;

export const liveGames = ({ featured }: LiveStats) =>
  html`<h2 class="mt-4 text-2xl">Watch live</h2>
    <ul>
      ${repeat(featured, (game) => game.id, row)}
    </ul>`;
