import { computed, signal } from '@preact/signals-core';
import type { AuthRepository } from '../data/auth.repository.ts';
import type { UserRepository } from '../data/user.repository.ts';
import type { PaymentsRepository } from '../data/payments.repository.ts';
import type { TokenStore } from '../data/token.store.ts';
import type { AnonGamesStore } from '../data/anon-games.store.ts';
import type { TournamentsRepository } from '../data/tournaments.repository.ts';
import type { PuzzleStore } from '../data/puzzle.store.ts';
import type { ComputerGameStore } from '../data/computer-game.store.ts';
import type { Engine } from '../data/engine.transport.ts';
import type { SettingsStore } from '../data/settings.store.ts';
import type { GameSocket } from '../data/game-socket.transport.ts';
import { GameVm } from './game/game.vm.ts';
import { LobbyVm } from './lobby.vm.ts';
import { NotificationsVm } from './notifications.vm.ts';
import { RunningGamesVm } from './running-games.vm.ts';
import { SessionVm } from './session.vm.ts';
import { SettingsVm } from './settings.vm.ts';

export type AppDeps = {
  auth: AuthRepository;
  users: UserRepository;
  payments: PaymentsRepository;
  tokens: TokenStore;
  anonGames: AnonGamesStore;
  puzzles: PuzzleStore;
  tournaments: TournamentsRepository;
  computerGames: ComputerGameStore;
  loadEngine: () => Promise<Engine>;
  settings: SettingsStore;
  socket: GameSocket;
};

export class AppVm {
  // For the view models of lazy pages: creating them here would put them in the first load.
  readonly deps: AppDeps;
  readonly notifications = new NotificationsVm();
  readonly settings: SettingsVm;
  readonly session: SessionVm;
  readonly lobby: LobbyVm;
  readonly running: RunningGamesVm;
  #openGame = signal<GameVm | null>(null);
  readonly openId = computed(() => this.#openGame.value?.id.value);

  constructor(deps: AppDeps) {
    this.deps = deps;
    const { auth, users, tokens, anonGames, socket } = deps;
    const notifications = this.notifications;
    this.settings = new SettingsVm(deps.settings);
    this.session = new SessionVm({ auth, users, tokens, anonGames, socket });
    this.lobby = new LobbyVm(socket);
    this.running = new RunningGamesVm({
      channel: socket,
      anonGames,
      isAuthorized: () => this.session.isAuthorized.value,
      notifications,
      openId: () => this.openId.value,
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
