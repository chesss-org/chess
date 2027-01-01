import { html } from 'lit';
import type { TableColumn, TableRow } from '@chess/ui';
import type { GameRow, Profile } from '../../vm/profile.model.ts';
import { dateTime, dollars } from '../../vm/format.util.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'result', label: 'Result' },
  { key: 'opponent', label: 'Opponent' },
  { key: 'cnf', label: 'Clock' },
  { key: 'bet', label: 'Bet' },
  { key: 'sidepick', label: 'Side picked' },
  { key: 'date', label: 'Date' },
];

// Inline styles: a table cell is in the shadow root of the table.
const outcome = (label: string, color: string) =>
  html`<span style="color:var(--color-${color})">${label}</span>`;

export class AppGamesTable extends View {
  static properties = { profile: { attribute: false } };
  declare profile: Profile;

  private result({ winner }: GameRow) {
    if (!winner) return outcome('Draw', 'default-500');
    return winner.userId === this.profile.userId
      ? outcome('Win', 'success')
      : outcome('Loss', 'danger');
  }

  // A draw comes without players.
  private opponent({ winner, looser }: GameRow) {
    const player = winner?.userId === this.profile.userId ? looser : winner;
    return player
      ? html`<chess-user
          name=${player.name}
          seed=${player.userId > 0 ? player.name : player.userId}
        ></chess-user>`
      : '–';
  }

  private cell = (row: TableRow, key: string) => {
    const game = row as GameRow;
    switch (key) {
      case 'result':
        return this.result(game);
      case 'opponent':
        return this.opponent(game);
      case 'cnf':
        return `${game.time}+${game.inc}`;
      case 'bet':
        return game.bet ? dollars(game.bet) : '–';
      case 'sidepick':
        return html`${sideMark(game.sidepick)} ${SIDE_NAMES[game.sidepick]}`;
      default:
        return dateTime(game.date);
    }
  };

  render() {
    return html`<chess-table
      empty="No games yet. The first one you finish appears here."
      .columns=${COLUMNS}
      .rows=${this.profile.games}
      .cell=${this.cell}
    >
      <h2 slot="top" class="text-2xl">Games</h2>
    </chess-table>`;
  }
}

customElements.define('app-games-table', AppGamesTable);
