import { signal, type ReadonlySignal } from '@preact/signals-core';
import type { Side, UserGameItem, UserGamePlayer } from '@chess/contract';
import type { UserRepository } from '../data/user.repository.ts';
import { HistoryVm } from './game/history.vm.ts';
import type { SessionVm } from './session.vm.ts';

export type ReviewDeps = {
  users: Pick<UserRepository, 'game'>;
  session: Pick<SessionVm, 'token'>;
};

const playersOf = ({ result }: UserGameItem): UserGamePlayer[] =>
  result.winner ? [result.winner, result.looser] : [result.pl1, result.pl2];

// A finished game of the signed-in player.
export class ReviewVm {
  #deps: ReviewDeps;
  #game = signal<UserGameItem | null>(null);
  #missing = signal(false);
  readonly game: ReadonlySignal<UserGameItem | null> = this.#game;
  readonly missing: ReadonlySignal<boolean> = this.#missing;
  readonly history = new HistoryVm();

  constructor(deps: ReviewDeps) {
    this.#deps = deps;
  }

  async load(id: number) {
    const { users, session } = this.#deps;
    const game = await users.game(session.token, id);
    if (game.error) {
      this.#missing.value = true;
      return;
    }
    this.history.load(game.moves);
    this.history.show(0);
    this.#game.value = game;
  }

  player(side: Side) {
    const game = this.#game.value;
    return game ? playersOf(game).find((pl) => pl.side === side) : undefined;
  }
}
