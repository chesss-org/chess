import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import { Emit, Game, type TournamentResponse } from '@chess/contract';
import type { GameChannel } from '../data/game-socket.transport.ts';
import type { TournamentsRepository } from '../data/tournaments.repository.ts';
import type { NotificationsVm } from './notifications.vm.ts';
import type { SessionVm } from './session.vm.ts';

// The server pairs players it heard from in the last 10 s.
const REFRESH_MS = 5000;

export type TournamentDeps = {
  id: number;
  tournaments: Pick<TournamentsRepository, 'get' | 'join'>;
  channel: GameChannel;
  session: Pick<SessionVm, 'token' | 'profile'>;
  notifications: Pick<NotificationsVm, 'push'>;
  onGame: (gameId: number) => void;
};

export class TournamentVm {
  #deps: TournamentDeps;
  #data = signal<TournamentResponse | null>(null);
  #missing = signal(false);
  #timer: ReturnType<typeof setInterval>;
  #off: () => void;
  readonly data: ReadonlySignal<TournamentResponse | null> = this.#data;
  readonly missing: ReadonlySignal<boolean> = this.#missing;
  // The row of this player. Undefined before they join.
  readonly me = computed(() => {
    const userId = this.#deps.session.profile.value?.userId;
    return this.#data.value?.standings.find((row) => row.userId === userId);
  });

  constructor(deps: TournamentDeps) {
    this.#deps = deps;
    this.#off = deps.channel.on(Game.init, ({ gameId, tournamentId }) => {
      if (tournamentId === deps.id) deps.onGame(gameId);
    });
    this.#timer = setInterval(() => void this.refresh(), REFRESH_MS);
  }

  async refresh() {
    const { tournaments, id } = this.#deps;
    const data = await tournaments.get(id).catch(() => null);
    if (data && !data.error) this.#show(data);
    // After the first load a failed refresh keeps the last standings.
    else if (!this.#data.value) this.#missing.value = true;
  }

  async join() {
    const { tournaments, session, notifications, id } = this.#deps;
    const data = await tournaments.join(session.token, id);
    if (data.error) {
      notifications.push('error', String(data.message ?? data.error));
    } else this.#show(data);
  }

  dispose() {
    clearInterval(this.#timer);
    this.#off();
  }

  #show(data: TournamentResponse) {
    this.#data.value = data;
    this.#missing.value = false;
    const me = this.me.value;
    if (data.status === 'running' && me && !me.playing) {
      const { channel, id } = this.#deps;
      channel.emit(Emit.tournamentWait, { tournamentId: id });
    }
  }
}
