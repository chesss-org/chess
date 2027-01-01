import { signal, type ReadonlySignal } from '@preact/signals-core';
import type { LeaderboardEntry } from '@chess/contract';
import type { UserRepository } from '../data/user.repository.ts';

export class LeaderboardVm {
  #users: Pick<UserRepository, 'leaderboard'>;
  #players = signal<LeaderboardEntry[] | null>(null);
  #failed = signal(false);
  readonly players: ReadonlySignal<LeaderboardEntry[] | null> = this.#players;
  readonly failed: ReadonlySignal<boolean> = this.#failed;

  constructor(users: Pick<UserRepository, 'leaderboard'>) {
    this.#users = users;
  }

  async load() {
    const { players, error } = await this.#users.leaderboard();
    if (error) this.#failed.value = true;
    else this.#players.value = players;
  }
}
