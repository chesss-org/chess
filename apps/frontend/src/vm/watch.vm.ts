import { signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  Watch,
  type PlayerInfo,
  type Side,
  type WatchResult,
} from '@chess/contract';
import type { GameChannel } from '../data/game-socket.transport.ts';
import { ClockVm } from './game/clock.vm.ts';
import { HistoryVm } from './game/history.vm.ts';

// A running game of other players.
export class WatchVm {
  #channel: GameChannel;
  #players = signal<PlayerInfo[] | null>(null);
  #result = signal<WatchResult | null>(null);
  #missing = signal(false);
  #off: (() => void)[];
  readonly result: ReadonlySignal<WatchResult | null> = this.#result;
  // No such game, or it ended long ago.
  readonly missing: ReadonlySignal<boolean> = this.#missing;
  readonly loaded = () => this.#players.value !== null;
  readonly history = new HistoryVm();
  readonly clock: ClockVm;

  constructor(channel: GameChannel, gameId: number, now?: () => number) {
    this.#channel = channel;
    this.clock = new ClockVm(channel, () => gameId, now);
    const watch = () => channel.emit(Emit.watch, { gameId });
    this.#off = [
      channel.on(Watch.state, (state) => {
        if (state.gameId !== gameId) return;
        this.#players.value = state.players;
        this.history.load(state.moves);
        this.clock.apply(state.clock);
        this.#result.value = state.result ?? null;
      }),
      channel.on(Watch.missing, ({ gameId: id }) => {
        if (id === gameId) this.#missing.value = true;
      }),
      channel.on(Watch.end, (end) => {
        if (end.gameId !== gameId) return;
        this.#result.value = end;
        this.clock.stop();
      }),
      channel.on(Game.boardUpdate, (move) => {
        if (move.gameId === gameId) this.history.add(move);
      }),
      channel.onConnect(watch),
    ];
    watch();
  }

  player(side: Side) {
    return this.#players.value?.find((player) => player.side === side);
  }

  dispose() {
    this.#off.forEach((off) => off());
    this.clock.dispose();
    this.#channel.emit(Emit.unwatch);
  }
}
