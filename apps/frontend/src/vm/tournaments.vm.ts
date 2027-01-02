import { signal, type ReadonlySignal } from '@preact/signals-core';
import type {
  CreateTournamentRequest,
  TournamentSummary,
} from '@chess/contract';
import type { TournamentsRepository } from '../data/tournaments.repository.ts';
import type { NotificationsVm } from './notifications.vm.ts';
import type { SessionVm } from './session.vm.ts';

const REFRESH_MS = 5000;

export type TournamentsDeps = {
  tournaments: Pick<TournamentsRepository, 'list' | 'create'>;
  session: Pick<SessionVm, 'token'>;
  notifications: Pick<NotificationsVm, 'push'>;
};

export class TournamentsVm {
  #deps: TournamentsDeps;
  #list = signal<TournamentSummary[] | null>(null);
  #failed = signal(false);
  #timer: ReturnType<typeof setInterval>;
  readonly list: ReadonlySignal<TournamentSummary[] | null> = this.#list;
  readonly failed: ReadonlySignal<boolean> = this.#failed;

  constructor(deps: TournamentsDeps) {
    this.#deps = deps;
    this.#timer = setInterval(() => void this.load(), REFRESH_MS);
  }

  async load() {
    const answer = await this.#deps.tournaments.list().catch(() => null);
    const loaded = !!answer && !answer.error;
    if (loaded) this.#list.value = answer.tournaments;
    // After the first load a failed refresh keeps the last list.
    this.#failed.value = !loaded && !this.#list.value;
  }

  dispose() {
    clearInterval(this.#timer);
  }

  // Returns the id of the new tournament.
  async create(settings: CreateTournamentRequest): Promise<number | null> {
    const { tournaments, session, notifications } = this.#deps;
    const created = await tournaments.create(session.token, settings);
    if (!created.error) return created.id;
    notifications.push('error', String(created.message ?? created.error));
    return null;
  }
}
