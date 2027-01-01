import {
  batch,
  computed,
  signal,
  type ReadonlySignal,
} from '@preact/signals-core';
import {
  Emit,
  Game,
  GameEnd,
  type GameEndPayload,
  type GameInvite,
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

export type RematchState = null | 'offered' | 'incoming';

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
  #invite = signal<GameInvite | null>(null);
  #refusal = signal<string | null>(null);
  #rematch = signal<RematchState>(null);
  #start: () => void = () => undefined;
  #off: (() => void)[];
  readonly config: ReadonlySignal<InitedGameData | null> = this.#config;
  readonly draw: ReadonlySignal<DrawState> = this.#draw;
  readonly opponentOnline: ReadonlySignal<boolean> = this.#opponentOnline;
  // Set while the creator waits for a friend.
  readonly invite: ReadonlySignal<GameInvite | null> = this.#invite;
  readonly refusal: ReadonlySignal<string | null> = this.#refusal;
  readonly rematch: ReadonlySignal<RematchState> = this.#rematch;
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
      channel.on(Game.init, (data) =>
        batch(() => {
          this.board.reset(data.board, data.side, data.moves);
          this.#moves.value = data.moves ?? [];
          this.clock.apply(data.clock);
          this.#draw.value = null;
          this.#end.value = null;
          this.#opponentOnline.value = true;
          this.#invite.value = null;
          this.#refusal.value = null;
          this.#rematch.value = null;
          this.#config.value = data;
        }),
      ),
      channel.on(Game.invite, (invite) => (this.#invite.value = invite)),
      channel.on(Game.joinRefused, ({ message }) => {
        this.#refusal.value = message;
        this.#rematch.value = null;
      }),
      channel.on(Game.rematch, ({ gameId: finished, offered }) => {
        if (finished !== gameId()) return;
        this.#refusal.value = null;
        this.#rematch.value = offered ? 'incoming' : null;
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

  enter(action: string | null, id: string | null, key: string | null = null) {
    const gameId = Number.parseInt(id ?? '', 10);
    const rejoin = () => this.#channel.emit(Emit.gameRejoin);
    if (action === 'join' && Number.isInteger(gameId)) {
      this.#start = () =>
        this.#channel.emit(Emit.gameJoin, { gameId, ...(key && { key }) });
    } else if (action === 'rejoin') {
      this.#start = rejoin;
    }
    this.#start();
    this.#off.push(
      // A page opened from a link is here before the connection.
      this.#channel.onConnect(() => {
        if (!this.#config.value) this.#start();
      }),
      // After a reload the address still says "wait" or "join", but the game already runs.
      this.#channel.on(Game.pendingGame, (pending) => {
        const isThisGame = action ? pending.gameId === gameId : true;
        if (!this.#config.value && isThisGame) rejoin();
      }),
      // Nobody would see the game start.
      () => {
        const waits = !action && !this.#config.value;
        if (waits || this.#rematch.value === 'offered') {
          this.#channel.emit(Emit.cancel);
        }
      },
    );
  }

  retry() {
    this.#refusal.value = null;
    this.#start();
  }

  offerRematch() {
    this.#refusal.value = null;
    this.#rematch.value = 'offered';
    this.#emitRef(Emit.rematch);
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
      | Emit.surrender
      | Emit.drawPropose
      | Emit.drawAccept
      | Emit.drawReject
      | Emit.rematch,
  ) {
    const gameId = this.#config.value?.gameId;
    if (gameId !== undefined) this.#channel.emit(event, { gameId });
  }
}
