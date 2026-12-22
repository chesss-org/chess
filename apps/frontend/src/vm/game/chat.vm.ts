import { signal, type ReadonlySignal } from '@preact/signals-core';
import { Emit, Game, type ChatMessage } from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';

export class ChatVm {
  #channel: GameChannel;
  #gameId: () => number | undefined;
  #messages = signal<ChatMessage[]>([]);
  #off: (() => void)[];
  readonly messages: ReadonlySignal<ChatMessage[]> = this.#messages;

  constructor(channel: GameChannel, gameId: () => number | undefined) {
    this.#channel = channel;
    this.#gameId = gameId;
    this.#off = [
      channel.on(Game.message, (message) => this.#append(message)),
      channel.on(Game.end, () =>
        this.#append({
          id: -1,
          text: 'Game is over',
          author: { id: -1, name: 'System' },
          date: new Date().toISOString(),
        }),
      ),
    ];
  }

  send(text: string) {
    const gameId = this.#gameId();
    if (!text.trim() || gameId === undefined) return;
    this.#channel.emit(Emit.pushMessage, { gameId, text });
  }

  dispose() {
    this.#off.forEach((off) => off());
  }

  #append(message: ChatMessage) {
    this.#messages.value = [...this.#messages.value, message];
  }
}
