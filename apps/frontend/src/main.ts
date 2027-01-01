import { config } from './config/app.config.ts';
import { Http } from './data/http.transport.ts';
import { AuthRepository } from './data/auth.repository.ts';
import { UserRepository } from './data/user.repository.ts';
import { PaymentsRepository } from './data/payments.repository.ts';
import { TokenStore } from './data/token.store.ts';
import { AnonGamesStore } from './data/anon-games.store.ts';
import { TournamentsRepository } from './data/tournaments.repository.ts';
import { PuzzleStore } from './data/puzzle.store.ts';
import { ComputerGameStore } from './data/computer-game.store.ts';
import { SettingsStore } from './data/settings.store.ts';
import { GameSocket } from './data/game-socket.transport.ts';
import { AppVm } from './vm/app.vm.ts';
import './view/app.view.ts';

const http = new Http(config.apiHost);
const app = new AppVm({
  auth: new AuthRepository(http),
  users: new UserRepository(http),
  payments: new PaymentsRepository(http),
  tokens: new TokenStore(),
  anonGames: new AnonGamesStore(),
  puzzles: new PuzzleStore(),
  tournaments: new TournamentsRepository(http),
  computerGames: new ComputerGameStore(),
  // Few visits need it, so it is not in the first load.
  loadEngine: async () => {
    const { Engine } = await import('./data/engine.transport.ts');
    return new Engine();
  },
  settings: new SettingsStore(),
  socket: new GameSocket(config.wsHost),
});

const shell = document.querySelector('app-shell');
if (!shell) throw new Error('<app-shell> is missing from index.html');
Object.assign(shell, { vm: app });
void app.start();
