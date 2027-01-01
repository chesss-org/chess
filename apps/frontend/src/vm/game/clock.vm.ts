import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import { Emit, Game, type ClockState, type Side } from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
import { isOtherGame } from './game-id.util.ts';
import { clock as formatClock } from '../format.util.ts';

export const TICK_MS = 100;

type Anchor = { clock: ClockState; receivedAt: number };

export const project = ({ clock, receivedAt }: Anchor, at: number) => {
  const elapsed = at - receivedAt;
  return {
    w: clock.running === 'w' ? Math.max(0, clock.w - elapsed) : clock.w,
    b: clock.running === 'b' ? Math.max(0, clock.b - elapsed) : clock.b,
  };
};

export class ClockVm {
  #channel: GameChannel;
  #gameId: () => number | undefined;
  #now: () => number;
  #anchor: Anchor;
  #w = signal(0);
  #b = signal(0);
  #running = signal<Side | null>(null);
  #off: (() => void)[];
  #timer: ReturnType<typeof setInterval>;
  readonly w = computed(() => formatClock(this.#w.value));
  readonly b = computed(() => formatClock(this.#b.value));

  readonly running: ReadonlySignal<Side | null> = this.#running;

  constructor(
    channel: GameChannel,
    gameId: () => number | undefined,
    now: () => number = () => performance.now(),
  ) {
    this.#channel = channel;
    this.#gameId = gameId;
    this.#now = now;
    this.#anchor = {
      clock: { w: 0, b: 0, running: null, serverNow: 0 },
      receivedAt: now(),
    };
    this.#off = [
      channel.on(Game.boardUpdate, ({ clock, gameId: from }) => {
        if (!isOtherGame(from, gameId())) this.apply(clock);
      }),
      channel.on(Game.addTime, (clock) => {
        if (!isOtherGame(clock.gameId, gameId())) this.apply(clock);
      }),
    ];
    this.#timer = setInterval(() => this.tick(), TICK_MS);
  }

  get millis() {
    return { w: this.#w.value, b: this.#b.value };
  }

  tick() {
    const { w, b } = project(this.#anchor, this.#now());
    this.#w.value = w;
    this.#b.value = b;
  }

  apply(clock?: ClockState) {
    if (!clock || clock.serverNow < this.#anchor.clock.serverNow) return;
    this.#anchor = { clock, receivedAt: this.#now() };
    this.#running.value = clock.running;
    this.tick();
  }

  stop() {
    this.#running.value = null;
    const now = this.#now();
    this.#anchor = {
      clock: {
        ...project(this.#anchor, now),
        running: null,
        serverNow: this.#anchor.clock.serverNow,
      },
      receivedAt: now,
    };
    this.tick();
  }

  addTime() {
    const gameId = this.#gameId();
    if (gameId !== undefined) this.#channel.emit(Emit.addTime, { gameId });
  }

  dispose() {
    clearInterval(this.#timer);
    this.#off.forEach((off) => off());
  }
}
