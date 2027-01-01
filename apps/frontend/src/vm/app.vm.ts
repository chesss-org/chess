import type { AuthRepository } from '../data/auth.repository.ts';
import type { UserRepository } from '../data/user.repository.ts';
import type { PaymentsRepository } from '../data/payments.repository.ts';
import type { TokenStore } from '../data/token.store.ts';
import type { AnonGamesStore } from '../data/anon-games.store.ts';
import type { PuzzleStore } from '../data/puzzle.store.ts';
import type { ComputerGameStore } from '../data/computer-game.store.ts';
import type { Engine } from '../data/engine.transport.ts';
import type { SettingsStore } from '../data/settings.store.ts';
import type { GameSocket } from '../data/game-socket.transport.ts';
import { GameVm } from './game/game.vm.ts';
import { LobbyVm } from './lobby.vm.ts';
import { NotificationsVm } from './notifications.vm.ts';
import { SessionVm } from './session.vm.ts';
import { SettingsVm } from './settings.vm.ts';

export type AppDeps = {
  auth: AuthRepository;
  users: UserRepository;
  payments: PaymentsRepository;
  tokens: TokenStore;
  anonGames: AnonGamesStore;
  puzzles: PuzzleStore;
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

  constructor(deps: AppDeps) {
    this.deps = deps;
    const { auth, users, tokens, anonGames, socket } = deps;
    this.settings = new SettingsVm(deps.settings);
    this.session = new SessionVm({ auth, users, tokens, anonGames, socket });
    this.lobby = new LobbyVm(socket);
  }

  start() {
    return this.session.start();
  }

  game() {
    return new GameVm({
      channel: this.deps.socket,
      anonGames: this.deps.anonGames,
      isAuthorized: () => this.session.isAuthorized.value,
    });
  }
}
