import { html } from 'lit';
import '@chess/ui/table';
import type { TableColumn, TableRow } from '@chess/ui/table';
import type { GameRow, Profile } from '../../vm/profile.model.ts';
import { dateTime, dollars } from '../../vm/format.util.ts';
import { playerSeed } from '../player.util.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'result', label: 'Result' },
  { key: 'opponent', label: 'Opponent' },
  { key: 'cnf', label: 'Clock' },
  { key: 'rating', label: 'Rating' },
  { key: 'bet', label: 'Bet' },
  { key: 'sidepick', label: 'Side picked' },
  { key: 'date', label: 'Date' },
  { key: 'replay', label: 'Replay' },
];

// Inline styles: a table cell is in the shadow root of the table.
const outcome = (label: string, color: string) =>
  html`<span style="color:var(--color-${color})">${label}</span>`;

// An unrated game has no change.
const signed = (change?: number | null) =>
  change || change === 0 ? `${change > 0 ? '+' : ''}${change}` : '–';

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
          seed=${playerSeed(player)}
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
      case 'rating':
        return signed(game.ratingChange);
      case 'replay':
        return html`<a
          href="/review?id=${game.id}"
          style="color:var(--color-primary)"
          aria-label=${`Replay game ${game.id}`}
          >Open</a
        >`;
      case 'bet':
        return game.bet ? dollars(game.bet) : '–';
      case 'sidepick':
        return html`${sideMark(game.sidepick)} ${SIDE_NAMES[game.sidepick]}`;
      default:
        return dateTime(game.date);
    }
  };

  render() {
    // The server keeps the moves only for signed-in players.
    const columns = this.profile.isAuthorized
      ? COLUMNS
      : COLUMNS.filter(({ key }) => key !== 'replay' && key !== 'rating');
    return html`<chess-table
      empty="No games yet. The first one you finish appears here."
      .columns=${columns}
      .rows=${this.profile.games}
      .cell=${this.cell}
    >
      <h2 slot="top" class="text-2xl">Games</h2>
    </chess-table>`;
  }
}

customElements.define('app-games-table', AppGamesTable);
