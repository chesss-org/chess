import { html } from 'lit';
import { invader } from '@chess/ui';
import '@chess/ui/table';
import type { TableColumn, TableRow } from '@chess/ui/table';
import type { TournamentResponse, TournamentStanding } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { TournamentVm } from '../../vm/tournament.vm.ts';
import { dateTime, fromNow } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { message } from '../message.view.ts';
import { clockLabel } from './clock-label.util.ts';

const COLUMNS: TableColumn[] = [
  { key: 'place', label: '#' },
  { key: 'name', label: 'Player' },
  { key: 'score', label: 'Points', align: 'end' },
  { key: 'wins', label: 'Wins', align: 'end' },
  { key: 'games', label: 'Games', align: 'end' },
];

// Inline styles: a table cell is in the shadow root of the table.
const cell = (row: TableRow, key: string) => {
  switch (key) {
    case 'name':
      return html`<chess-user
        name=${row.name}
        description=${row.playing ? 'playing' : ''}
        seed=${row.name}
      ></chess-user>`;
    case 'score':
      return html`<span
        style="font-family:var(--font-display);font-size:1.5rem;color:var(--color-warning)"
        >${row.score}</span
      >`;
    default:
      return row[key];
  }
};

const withPlace = (player: TournamentStanding, i: number) => ({
  ...player,
  id: player.userId,
  place: i + 1,
});

const rejoin = (gameId: number) => navigate(`/game?action=rejoin&id=${gameId}`);

const period = ({ status, startsAt, endsAt }: TournamentResponse) => {
  switch (status) {
    case 'upcoming':
      return `Starts ${fromNow(startsAt)}, at ${dateTime(startsAt)}`;
    case 'running':
      return `Ends ${fromNow(endsAt)}`;
    case 'finished':
      return `Ended ${dateTime(endsAt)}`;
  }
};

export class AppTournamentPage extends View {
  static properties = {
    vm: { attribute: false },
    tournamentId: { attribute: false },
  };
  declare vm: AppVm;
  declare tournamentId: number;
  #tournament?: TournamentVm;

  connectedCallback() {
    super.connectedCallback();
    const { deps, session, notifications } = this.vm;
    this.#tournament = new TournamentVm({
      id: this.tournamentId,
      tournaments: deps.tournaments,
      channel: deps.socket,
      session,
      notifications,
      onGame: rejoin,
    });
    void this.#tournament.refresh();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#tournament?.dispose();
  }

  // What this player can do now.
  private action({ status, standings }: TournamentResponse) {
    const game = this.vm.running.games.value.find(
      (g) => g.tournamentId === this.tournamentId,
    );
    if (game) {
      return html`<chess-button
        color="primary"
        @click=${() => rejoin(game.gameId)}
        >Back to your game</chess-button
      >`;
    }
    if (status === 'finished') {
      return standings.some((row) => row.playing)
        ? 'The last games are still running.'
        : null;
    }
    if (!this.vm.session.isAuthorized.value) {
      return html`<a href="/authorization" class="text-primary underline"
        >Log in to join</a
      >`;
    }
    if (!this.#tournament?.me.value) {
      return html`<chess-button
        color="primary"
        @click=${() => void this.#tournament?.join()}
        >Join</chess-button
      >`;
    }
    return status === 'upcoming'
      ? 'You are in. Come back to this page when it starts.'
      : html`<span class="flex items-center gap-3" role="status"
          ><chess-spinner size="sm" color="warning"></chess-spinner>Looking for
          your next opponent. Keep this page open.</span
        >`;
  }

  render() {
    const tournament = this.#tournament?.data.value;
    if (this.#tournament?.missing.value) {
      return message({
        icon: html`<div class="text-primary">${invader}</div>`,
        title: 'No such tournament',
        text: 'It does not exist, or it did not load.',
        action: html`<chess-button
          color="primary"
          @click=${() => navigate('/tournaments')}
          >All tournaments</chess-button
        >`,
      });
    }
    if (!tournament) return html`<chess-loader></chess-loader>`;
    return html`<main class="mx-auto w-full max-w-3xl px-6 py-8">
      <h1 class="text-4xl break-words sm:text-5xl">
        ${clockLabel(tournament)} arena by ${tournament.host}
      </h1>
      <p class="mt-2 text-default-500">${period(tournament)}</p>
      <div class="my-6 min-h-10">${this.action(tournament)}</div>
      <chess-table
        empty="Nobody has joined yet."
        .columns=${COLUMNS}
        .rows=${tournament.standings.map(withPlace)}
        .cell=${cell}
      ></chess-table>
    </main>`;
  }
}

customElements.define('app-tournament-page', AppTournamentPage);
