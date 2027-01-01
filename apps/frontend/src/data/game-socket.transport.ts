import { io, type Socket } from 'socket.io-client';
import {
  LOBBY_SUBSCRIBE_QUERY,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@chess/contract';

export type ServerEvents = ServerToClientEvents;
export type ClientEvents = ClientToServerEvents;

export type SocketStatus =
  | { state: 'connecting' }
  | { state: 'online' }
  | { state: 'failed'; error: string };

export interface GameChannel {
  on<E extends keyof ServerEvents>(
    event: E,
    handler: ServerEvents[E],
  ): () => void;
  emit<E extends keyof ClientEvents>(
    event: E,
    ...args: Parameters<ClientEvents[E]>
  ): void;
  onConnect(handler: () => void): () => void;
}

export class GameSocket implements GameChannel {
  #socket: Socket<ServerEvents, ClientEvents>;

  constructor(wsHost: string) {
    this.#socket = io(`${wsHost}/game`, {
      transports: ['websocket'],
      reconnectionAttempts: 5,
      autoConnect: false,
    });
  }

  connect(token: string | null) {
    this.#socket.io.opts.query = {
      Authorization: String(token),
      ...LOBBY_SUBSCRIBE_QUERY,
    };
    if (this.#socket.connected || this.#socket.active) {
      this.#socket.disconnect();
    }
    this.#socket.connect();
  }

  retry() {
    this.#socket.connect();
  }

  on<E extends keyof ServerEvents>(event: E, handler: ServerEvents[E]) {
    const socket = this.#socket as unknown as Socket;
    const name: string = event;
    socket.on(name, handler);
    return () => void socket.off(name, handler);
  }

  emit<E extends keyof ClientEvents>(
    event: E,
    ...args: Parameters<ClientEvents[E]>
  ) {
    // Not volatile: that also drops the second of two events sent in one tick.
    if (!this.#socket.connected) return;
    (this.#socket as unknown as Socket).emit(event, ...args);
  }

  onConnect(handler: () => void) {
    this.#socket.on('connect', handler);
    return () => void this.#socket.off('connect', handler);
  }

  onStatus(handler: (status: SocketStatus) => void) {
    const socket = this.#socket;
    const online = () => handler({ state: 'online' });
    const rejected = (err: Error) => {
      console.error('WebSocket connection error:', err);
      if (!socket.active) {
        handler({
          state: 'failed',
          error: err.message || 'Connection rejected by server',
        });
      }
    };
    const unreachable = () =>
      handler({ state: 'failed', error: 'Unable to reach the game server' });
    socket.on('connect', online);
    socket.on('connect_error', rejected);
    socket.io.on('reconnect_failed', unreachable);
    return () => {
      socket.off('connect', online);
      socket.off('connect_error', rejected);
      socket.io.off('reconnect_failed', unreachable);
    };
  }
}
