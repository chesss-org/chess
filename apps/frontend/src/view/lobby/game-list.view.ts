import { html } from 'lit';
import type { TableColumn, TableRow } from '@chess/ui';
import type { LobbyVm } from '../../vm/lobby.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';

const COLUMNS: TableColumn[] = [
  { key: 'opponent', label: 'Player name' },
  { key: 'cnf', label: 'Max time - Time increment' },
  { key: 'sidepick', label: 'Side picking' },
];

export class AppGameList extends View {
  static properties = { vm: { attribute: false } };
  declare vm: LobbyVm;

  render() {
    const rows = this.vm.games.value.map((g) => ({
      id: g.id,
      opponent: g.opponent,
      cnf: `${g.time}-${g.inc}`,
      sidepick: g.sidepick,
    }));
    return html`<chess-table
      class="[--chess-row-cursor:pointer]"
      striped
      empty="No games in lobby."
      .columns=${COLUMNS}
      .rows=${rows}
      @row-click=${(e: CustomEvent<TableRow>) =>
        navigate(`/game?action=join&id=${e.detail.id}`)}
    >
      <div slot="top">
        <h1 class="mb-2">Lobby</h1>
        <hr class="border-divider" />
      </div>
    </chess-table>`;
  }
}

customElements.define('app-game-list', AppGameList);
