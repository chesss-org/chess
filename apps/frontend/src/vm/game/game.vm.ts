import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import { Emit, Game, type InitedGameData } from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
import type { AnonGamesStore } from '../../data/anon-games.store.ts';
import { BoardVm } from './board.vm.ts';
import { ChatVm } from './chat.vm.ts';
import { ClockVm } from './clock.vm.ts';

export type DrawState = null | 'waiting' | 'accepted' | 'incoming';

export type GameDeps = {
  channel: GameChannel;
  anonGames: Pick<AnonGamesStore, 'add'>;
  isAuthorized: () => boolean;
  now?: () => number;
};

export class GameVm {
  #channel: GameChannel;
  #config = signal<InitedGameData | null>(null);
  #draw = signal<DrawState>(null);
  #opponentOnline = signal(true);
  #off: (() => void)[];
  readonly config: ReadonlySignal<InitedGameData | null> = this.#config;
  readonly draw: ReadonlySignal<DrawState> = this.#draw;
  readonly opponentOnline: ReadonlySignal<boolean> = this.#opponentOnline;
  readonly side = computed(() => this.#config.value?.side ?? 'w');
  readonly board: BoardVm;
  readonly clock: ClockVm;
  readonly chat: ChatVm;

  constructor({ channel, anonGames, isAuthorized, now }: GameDeps) {
    this.#channel = channel;
    const gameId = () => this.#config.value?.gameId;
    this.board = new BoardVm(channel, gameId);
    this.clock = new ClockVm(channel, gameId, now);
    this.chat = new ChatVm(channel, gameId);
    this.#off = [
      channel.on(Game.init, (data) => {
        this.board.reset(data.board, data.side);
        this.#draw.value = null;
        this.#opponentOnline.value = true;
        this.#config.value = data;
      }),
      channel.on(Game.end, ({ game }) => {
        if (!isAuthorized()) anonGames.add(game);
      }),
      channel.on(Game.drawPropose, () => (this.#draw.value = 'incoming')),
      channel.on(Game.rejectDraw, () => (this.#draw.value = null)),
      channel.on(
        Game.playerDiconnected,
        () => (this.#opponentOnline.value = false),
      ),
      channel.on(
        Game.playerReconected,
        () => (this.#opponentOnline.value = true),
      ),
    ];
  }

  enter(action: string | null, id: string | null) {
    if (action === 'join') {
      const gameId = Number.parseInt(id ?? '', 10);
      if (Number.isInteger(gameId)) {
        this.#channel.emit(Emit.gameJoin, { gameId });
      }
    } else if (action === 'rejoin') {
      this.#channel.emit(Emit.gameRejoin);
    }
  }

  surrender() {
    this.#emitRef(Emit.surrender);
  }

  proposeDraw() {
    this.#emitRef(Emit.drawPropose);
    this.#draw.value = 'waiting';
  }

  acceptDraw() {
    this.#emitRef(Emit.drawAccept);
    this.#draw.value = 'accepted';
  }

  rejectDraw() {
    this.#emitRef(Emit.drawReject);
    this.#draw.value = null;
  }

  dispose() {
    this.#off.forEach((off) => off());
    this.board.dispose();
    this.clock.dispose();
    this.chat.dispose();
  }

  #emitRef(
    event:
      Emit.surrender | Emit.drawPropose | Emit.drawAccept | Emit.drawReject,
  ) {
    const gameId = this.#config.value?.gameId;
    if (gameId !== undefined) this.#channel.emit(event, { gameId });
  }
}
