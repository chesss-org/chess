import { html } from 'lit';
import '@chess/ui/table';
import type { TableColumn, TableRow } from '@chess/ui/table';
import type { LeaderboardEntry } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { LeaderboardVm } from '../../vm/leaderboard.vm.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'place', label: '#' },
  { key: 'name', label: 'Player' },
  { key: 'rating', label: 'Rating', align: 'end' },
  { key: 'games', label: 'Games', align: 'end' },
];

// Inline styles: a table cell is in the shadow root of the table.
const cell = (row: TableRow, key: string) => {
  switch (key) {
    case 'name':
      return html`<chess-user name=${row.name} seed=${row.name}></chess-user>`;
    case 'rating':
      return html`<span
        style="font-family:var(--font-display);font-size:1.5rem;color:var(--color-warning)"
        >${row.rating}</span
      >`;
    default:
      return row[key];
  }
};

const withPlace = (player: LeaderboardEntry, i: number) => ({
  ...player,
  id: player.userId,
  place: i + 1,
});

export class AppLeaderboardPage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;
  #board?: LeaderboardVm;

  connectedCallback() {
    super.connectedCallback();
    this.#board = new LeaderboardVm(this.vm.deps.users);
    void this.#board.load();
  }

  render() {
    const players = this.#board?.players.value;
    const failed = this.#board?.failed.value;
    return html`<main class="mx-auto w-full max-w-3xl px-6 py-8">
      <h1 class="text-4xl sm:text-5xl">Leaderboard</h1>
      <p class="mt-2 mb-6 text-default-500">
        Everyone starts at 1200. Games between two signed-in players count once
        both have moved.
      </p>
      ${
        players || failed
          ? html`<chess-table
              empty=${
                failed
                  ? 'The leaderboard did not load. Try again in a minute.'
                  : 'No rated games yet. The first place is free.'
              }
              .columns=${COLUMNS}
              .rows=${(players ?? []).map(withPlace)}
              .cell=${cell}
            ></chess-table>`
          : html`<chess-loader></chess-loader>`
      }
    </main>`;
  }
}

customElements.define('app-leaderboard-page', AppLeaderboardPage);
