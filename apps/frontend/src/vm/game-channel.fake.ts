import type {
  ClientEvents,
  GameChannel,
  ServerEvents,
} from '../data/game-socket.transport.ts';

type Handler = (...args: unknown[]) => void;

export class FakeChannel implements GameChannel {
  readonly emitted: { event: keyof ClientEvents; args: unknown[] }[] = [];
  #handlers = new Map<string, Set<Handler>>();
  #connectHandlers = new Set<() => void>();

  on<E extends keyof ServerEvents>(event: E, handler: ServerEvents[E]) {
    const set = this.#handlers.get(event) ?? new Set<Handler>();
    set.add(handler as unknown as Handler);
    this.#handlers.set(event, set);
    return () => void set.delete(handler as unknown as Handler);
  }

  emit<E extends keyof ClientEvents>(
    event: E,
    ...args: Parameters<ClientEvents[E]>
  ) {
    this.emitted.push({ event, args });
  }

  onConnect(handler: () => void) {
    this.#connectHandlers.add(handler);
    return () => void this.#connectHandlers.delete(handler);
  }

  connect() {
    this.#connectHandlers.forEach((handler) => handler());
  }

  push<E extends keyof ServerEvents>(
    event: E,
    ...args: Parameters<ServerEvents[E]>
  ) {
    this.#handlers.get(event)?.forEach((handler) => handler(...args));
  }

  listeners(event: keyof ServerEvents) {
    return this.#handlers.get(event)?.size ?? 0;
  }
}
