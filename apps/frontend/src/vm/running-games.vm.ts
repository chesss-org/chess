import { signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  type GameEndPayload,
  type RunningGame,
} from '@chess/contract';
import type { GameChannel } from '../data/game-socket.transport.ts';
import type { AnonGamesStore } from '../data/anon-games.store.ts';
import type { NotificationsVm } from './notifications.vm.ts';

export type RunningGamesDeps = {
  channel: GameChannel;
  anonGames: Pick<AnonGamesStore, 'add'>;
  isAuthorized: () => boolean;
  notifications: Pick<NotificationsVm, 'push'>;
  // The game on the screen.
  openId: () => number | undefined;
};

// All games the player is in now, on every page.
export class RunningGamesVm {
  #deps: RunningGamesDeps;
  #games = signal<RunningGame[]>([]);
  readonly games: ReadonlySignal<RunningGame[]> = this.#games;

  constructor(deps: RunningGamesDeps) {
    this.#deps = deps;
    const { channel } = deps;
    channel.on(Game.running, (games) => (this.#games.value = games));
    // An old server sends only this one.
    channel.on(Game.pendingGame, ({ gameId }) => {
      if (!this.#find(gameId)) this.#put({ gameId });
    });
    channel.on(Game.init, ({ gameId, side, clock, tournamentId }) =>
      this.#put({
        gameId,
        side,
        turn: clock.running ?? undefined,
        tournamentId,
      }),
    );
    channel.on(Game.boardUpdate, ({ gameId, clock, effect: { mate } }) => {
      const game = this.#find(gameId);
      if (!game) return;
      // The server sends no end event on mate.
      if (mate) this.#end(game.gameId, mate.matedSide !== game.side);
      else this.#put({ ...game, turn: clock.running ?? undefined });
    });
    channel.on(Game.end, (end) => this.#onEnd(end));
  }

  leave(gameId: number) {
    this.#deps.channel.emit(Emit.surrender, { gameId });
  }

  #find(gameId?: number) {
    return this.#games.value.find((game) => game.gameId === gameId);
  }

  #put(game: RunningGame) {
    const others = this.#games.value.filter((g) => g.gameId !== game.gameId);
    this.#games.value = [...others, game].sort((a, b) => a.gameId - b.gameId);
  }

  #onEnd(end: GameEndPayload) {
    if (!this.#deps.isAuthorized()) this.#deps.anonGames.add(end.game);
    this.#end(end.game.id, 'winner' in end ? end.winner : null);
  }

  #end(gameId: number, won: boolean | null) {
    this.#games.value = this.#games.value.filter((g) => g.gameId !== gameId);
    if (gameId === this.#deps.openId()) return;
    const outcome = won === null ? 'a draw' : won ? 'you won' : 'you lost';
    this.#deps.notifications.push(
      'info',
      `Your other game is over: ${outcome}`,
    );
  }
}
