import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import {
  Emit,
  Game,
  GameEnd,
  type GameEndPayload,
  type InitedGameData,
  type PlayedMove,
} from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
import type { AnonGamesStore } from '../../data/anon-games.store.ts';
import { BoardVm } from './board.vm.ts';
import { ChatVm } from './chat.vm.ts';
import { ClockVm } from './clock.vm.ts';
import { isOtherGame } from './game-id.util.ts';

export type DrawState = null | 'waiting' | 'accepted' | 'incoming';

export type GameResult = {
  outcome: 'win' | 'loss' | 'draw';
  reason: GameEnd;
};

export type GameDeps = {
  channel: GameChannel;
  anonGames: Pick<AnonGamesStore, 'add'>;
  isAuthorized: () => boolean;
  now?: () => number;
};

const toResult = (end: GameEndPayload): GameResult => {
  if (!('winner' in end)) return { outcome: 'draw', reason: end.reason };
  return { outcome: end.winner ? 'win' : 'loss', reason: end.reason };
};

export class GameVm {
  #channel: GameChannel;
  #config = signal<InitedGameData | null>(null);
  #draw = signal<DrawState>(null);
  #opponentOnline = signal(true);
  #end = signal<GameResult | null>(null);
  #moves = signal<PlayedMove[]>([]);
  #off: (() => void)[];
  readonly config: ReadonlySignal<InitedGameData | null> = this.#config;
  readonly draw: ReadonlySignal<DrawState> = this.#draw;
  readonly opponentOnline: ReadonlySignal<boolean> = this.#opponentOnline;
  // Raw: the lazy move list writes the notation, to keep the first load small.
  readonly moves: ReadonlySignal<PlayedMove[]> = this.#moves;
  readonly side = computed(() => this.#config.value?.side ?? 'w');
  // The server sends no end event on mate, so it comes from the board.
  readonly result = computed<GameResult | null>(() => {
    const mate = this.board.mate.value;
    if (!mate) return this.#end.value;
    const outcome = mate.matedSide === this.side.value ? 'loss' : 'win';
    return { outcome, reason: GameEnd.mate };
  });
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
        this.board.reset(data.board, data.side, data.moves);
        this.#moves.value = data.moves ?? [];
        this.clock.apply(data.clock);
        this.#draw.value = null;
        this.#end.value = null;
        this.#opponentOnline.value = true;
        this.#config.value = data;
      }),
      channel.on(Game.boardUpdate, (move) => {
        if (isOtherGame(move.gameId, gameId())) return;
        this.#moves.value = [...this.#moves.value, move];
      }),
      channel.on(Game.end, (end) => {
        this.clock.stop();
        this.#end.value = toResult(end);
        if (!isAuthorized()) anonGames.add(end.game);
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
