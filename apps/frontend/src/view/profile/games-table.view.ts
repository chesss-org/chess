import { html } from 'lit';
import type { TableColumn, TableRow } from '@chess/ui';
import type { GameRow, Player, Profile } from '../../vm/profile.model.ts';
import { dateTime, dollars } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'id', label: 'ID', align: 'center' },
  { key: 'date', label: 'Date', align: 'center' },
  { key: 'cnf', label: 'Max time - Time increment', align: 'center' },
  { key: 'bet', label: 'Game bet', align: 'center' },
  { key: 'sidepick', label: 'Side picking', align: 'center' },
  { key: 'result', label: 'Winner - Looser', align: 'center' },
];

const arrow = html`<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  width="24"
  height="24"
  fill="none"
  stroke="currentColor"
  stroke-width="1"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path d="M5 12h14M12 5l7 7-7 7" />
</svg>`;

export class AppGamesTable extends View {
  static properties = { profile: { attribute: false } };
  declare profile: Profile;

  private user(player: Player) {
    const name = player.userId === this.profile.userId ? 'You' : player.name;
    return html`<chess-user
      name=${name}
      description=${player.name}
    ></chess-user>`;
  }

  private cell = (row: TableRow, key: string) => {
    const game = row as GameRow;
    switch (key) {
      case 'result':
        return game.winner && game.looser
          ? html`${this.user(game.winner)}${arrow}${this.user(game.looser)}`
          : 'Draw';
      case 'cnf':
        return html`<chess-chip>${game.time}-${game.inc}</chess-chip>`;
      case 'bet':
        return game.bet === undefined
          ? ''
          : html`<chess-chip>${dollars(game.bet)}</chess-chip>`;
      case 'date':
        return dateTime(game.date);
      default:
        return row[key];
    }
  };

  render() {
    return html`<chess-table
      empty="No games played."
      .columns=${COLUMNS}
      .rows=${this.profile.games}
      .cell=${this.cell}
    >
      <h1 slot="top">Games</h1>
    </chess-table>`;
  }
}

customElements.define('app-games-table', AppGamesTable);
