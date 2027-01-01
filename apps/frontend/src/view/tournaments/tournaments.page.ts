import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { arrowRightIcon, invader } from '@chess/ui';
import type { TournamentSummary } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { TournamentsVm } from '../../vm/tournaments.vm.ts';
import { fromNow } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';
import { clockLabel } from './clock-label.util.ts';
import './create-tournament.view.ts';

const when = ({ status, startsAt, endsAt }: TournamentSummary) => {
  switch (status) {
    case 'upcoming':
      return `Starts ${fromNow(startsAt)}`;
    case 'running':
      return html`<span class="text-success">Running</span>, ends
        ${fromNow(endsAt)}`;
    case 'finished':
      return `Ended ${fromNow(endsAt)}`;
  }
};

const row = (tournament: TournamentSummary) =>
  html`<li>
    <a
      href="/tournament?id=${tournament.id}"
      class="flex items-center gap-4 rounded-medium p-3 hover:bg-default-100 focus-visible:outline-2 focus-visible:outline-focus"
    >
      <span class="w-14 font-display text-2xl text-warning"
        >${clockLabel(tournament)}</span
      >
      <span class="min-w-0 flex-1">
        <span class="block truncate">Arena by ${tournament.host}</span>
        <span class="text-sm text-default-500"
          >${when(tournament)}. Players: ${tournament.players}</span
        >
      </span>
      <span class="text-default-400">${arrowRightIcon}</span>
    </a>
  </li>`;

const empty = html`<div class="flex flex-col items-center gap-3 py-14">
  <div class="w-20 text-default-300">${invader}</div>
  <p class="font-display text-xl">No tournaments yet</p>
</div>`;

export class AppTournamentsPage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;
  #tournaments?: TournamentsVm;

  connectedCallback() {
    super.connectedCallback();
    const { deps, session, notifications } = this.vm;
    this.#tournaments = new TournamentsVm({
      tournaments: deps.tournaments,
      session,
      notifications,
    });
    void this.#tournaments.load();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#tournaments?.dispose();
  }

  private list() {
    const list = this.#tournaments?.list.value;
    if (this.#tournaments?.failed.value) {
      return html`<p>The tournaments did not load. Try again in a minute.</p>`;
    }
    if (!list) return html`<chess-loader></chess-loader>`;
    return list.length === 0
      ? empty
      : html`<ul>
          ${repeat(list, (t) => t.id, row)}
        </ul>`;
  }

  render() {
    return html`<main class="mx-auto w-full max-w-5xl px-6 py-8">
      <h1 class="text-4xl sm:text-5xl">Tournaments</h1>
      <p class="mt-2 mb-6 max-w-2xl text-default-500">
        Play as many games as you can before the time is up. A win gives 2
        points, a draw 1. You get the next opponent as soon as you are free.
      </p>
      <div class="grid items-start gap-8 md:grid-cols-[1fr_22rem]">
        <chess-card>${this.list()}</chess-card>
        ${
          this.vm.session.isAuthorized.value
            ? html`<app-create-tournament
                .vm=${this.#tournaments}
              ></app-create-tournament>`
            : html`<p>
                <a href="/authorization" class="text-primary underline"
                  >Log in</a
                >
                to join a tournament or create one.
              </p>`
        }
      </div>
    </main>`;
  }
}

customElements.define('app-tournaments-page', AppTournamentsPage);
