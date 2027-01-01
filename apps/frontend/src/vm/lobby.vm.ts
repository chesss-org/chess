import { signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  Lobby,
  type CreateGame,
  type GameConfig,
  type GameData,
  type LiveStats,
} from '@chess/contract';
import type { GameChannel } from '../data/game-socket.transport.ts';

export type LobbyGame = {
  id: number;
  opponent: string;
  opponentId: number;
  time: number;
  inc: number;
  sidepick: GameConfig['side'];
  bet: number;
};

const toLobbyGame = (g: GameData): LobbyGame => ({
  id: g.id,
  opponent: g.players[0]?.name ?? '',
  opponentId: g.players[0]?.userId ?? 0,
  time: g.config.time / (1000 * 60),
  inc: Math.floor(g.config.timeIncrement / 1000),
  sidepick: g.config.side,
  bet: g.config.bet,
});

export class LobbyVm {
  #channel: GameChannel;
  #games = signal<LobbyGame[]>([]);
  #live = signal<LiveStats | null>(null);
  #pendingGame = signal<number | null>(null);
  readonly games: ReadonlySignal<LobbyGame[]> = this.#games;
  readonly live: ReadonlySignal<LiveStats | null> = this.#live;
  readonly pendingGame: ReadonlySignal<number | null> = this.#pendingGame;

  constructor(channel: GameChannel) {
    this.#channel = channel;
    const clearPending = () => (this.#pendingGame.value = null);
    channel.on(Lobby.update, (games) => {
      this.#games.value = games.map(toLobbyGame);
    });
    channel.on(Lobby.added, (game) => {
      const added = toLobbyGame(game);
      this.#games.value = [
        ...this.#games.value.filter((g) => g.id !== added.id),
        added,
      ];
    });
    channel.on(Lobby.removed, ({ gameId }) => {
      this.#games.value = this.#games.value.filter((g) => g.id !== gameId);
    });
    channel.on(Lobby.live, (stats) => (this.#live.value = stats));
    channel.on(Game.pendingGame, ({ gameId }) => {
      this.#pendingGame.value = gameId;
    });
    channel.on(Game.end, clearPending);
    channel.on(Game.init, ({ gameId }) => (this.#pendingGame.value = gameId));
    // A mate sends no end event.
    channel.on(Game.boardUpdate, ({ effect, gameId }) => {
      if (effect.mate && gameId === this.#pendingGame.value) clearPending();
    });
    // The server announces a running game again after every connect.
    channel.onConnect(clearPending);
  }

  open() {
    const subscribe = () => this.#channel.emit(Emit.lobbySubscribe);
    const off = this.#channel.onConnect(subscribe);
    subscribe();
    return () => {
      off();
      this.#channel.emit(Emit.lobbyUnsubscribe);
    };
  }

  create(
    side: CreateGame['side'],
    minutes: number,
    inc: number,
    bet: number,
    byInvite = false,
  ) {
    this.#channel.emit(Emit.createGame, {
      side,
      time: Math.round(minutes * 60 * 1000),
      timeIncrement: Math.round(inc * 1000),
      bet: byInvite ? 0 : Math.round(bet * 100),
      ...(byInvite && { private: true }),
    });
  }

  leave() {
    this.#channel.emit(Emit.leave);
  }
}
