import { computed, signal } from '@preact/signals-core';
import type { AuthRepository } from '../data/auth.repository.ts';
import type { UserRepository } from '../data/user.repository.ts';
import type { PaymentsRepository } from '../data/payments.repository.ts';
import type { TokenStore } from '../data/token.store.ts';
import type { AnonGamesStore } from '../data/anon-games.store.ts';
import type { TournamentsRepository } from '../data/tournaments.repository.ts';
import type { PuzzleStore } from '../data/puzzle.store.ts';
import type { GameSocket } from '../data/game-socket.transport.ts';
import { AuthVm } from './auth.vm.ts';
import { GameVm } from './game/game.vm.ts';
import { LobbyVm } from './lobby.vm.ts';
import { NotificationsVm } from './notifications.vm.ts';
import { ProfileVm } from './profile.vm.ts';
import { RunningGamesVm } from './running-games.vm.ts';
import { SessionVm } from './session.vm.ts';

export type AppDeps = {
  auth: AuthRepository;
  users: UserRepository;
  payments: PaymentsRepository;
  tokens: TokenStore;
  anonGames: AnonGamesStore;
  puzzles: PuzzleStore;
  tournaments: TournamentsRepository;
  socket: GameSocket;
};

export class AppVm {
  // For the view models of lazy pages: creating them here would put them in the first load.
  readonly deps: AppDeps;
  readonly notifications = new NotificationsVm();
  readonly session: SessionVm;
  readonly lobby: LobbyVm;
  readonly running: RunningGamesVm;
  #openGame = signal<GameVm | null>(null);
  readonly openId = computed(() => this.#openGame.value?.id.value);
  readonly auth: AuthVm;
  readonly profile: ProfileVm;

  constructor(deps: AppDeps) {
    this.deps = deps;
    const { auth, users, payments, tokens, anonGames, socket } = deps;
    const notifications = this.notifications;
    this.session = new SessionVm({ auth, users, tokens, anonGames, socket });
    this.lobby = new LobbyVm(socket);
    this.running = new RunningGamesVm({
      channel: socket,
      anonGames,
      isAuthorized: () => this.session.isAuthorized.value,
      notifications,
      openId: () => this.openId.value,
    });
    this.auth = new AuthVm({
      auth,
      users,
      session: this.session,
      notifications,
    });
    this.profile = new ProfileVm({
      users,
      payments,
      session: this.session,
      notifications,
    });
  }

  start() {
    return this.session.start();
  }

  openGame() {
    const game = new GameVm(this.deps.socket);
    this.#openGame.value = game;
    return game;
  }

  closeGame() {
    this.#openGame.value?.dispose();
    this.#openGame.value = null;
  }
}
