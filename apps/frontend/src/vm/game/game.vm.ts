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
  type GameRef,
  type InitedGameData,
  type PlayedMove,
} from '@chess/contract';
import type { GameChannel } from '../../data/game-socket.transport.ts';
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

const toResult = (end: GameEndPayload): GameResult => {
  if (!('winner' in end)) return { outcome: 'draw', reason: end.reason };
  return { outcome: end.winner ? 'win' : 'loss', reason: end.reason };
};

export class GameVm {
  #channel: GameChannel;
  // Known before the game loads, except for its creator.
  #askedId = signal<number | undefined>(undefined);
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
  readonly id = computed(
    () => this.#config.value?.gameId ?? this.#askedId.value,
  );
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

  constructor(channel: GameChannel, now?: () => number) {
    this.#channel = channel;
    const gameId = () => this.id.value;
    const isOther = (from?: number) => isOtherGame(from, gameId());
    this.board = new BoardVm(channel, gameId);
    this.clock = new ClockVm(channel, gameId, now);
    this.chat = new ChatVm(channel, gameId);
    this.#off = [
      channel.on(Game.init, (data) => {
        if (!this.#isMine(data)) return;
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
        });
      }),
      channel.on(Game.invite, (invite) => (this.#invite.value = invite)),
      channel.on(Game.joinRefused, ({ gameId: refused, message }) => {
        if (isOther(refused)) return;
        this.#refusal.value = message;
        this.#rematch.value = null;
      }),
      channel.on(Game.rematch, ({ gameId: finished, offered }) => {
        if (isOther(finished)) return;
        this.#refusal.value = null;
        this.#rematch.value = offered ? 'incoming' : null;
      }),
      channel.on(Game.boardUpdate, (move) => {
        if (isOther(move.gameId)) return;
        this.#moves.value = [...this.#moves.value, move];
      }),
      channel.on(Game.end, (end) => {
        if (isOther(end.game.id)) return;
        this.clock.stop();
        this.#end.value = toResult(end);
      }),
      channel.on(Game.drawPropose, ({ gameId: from }) => {
        if (!isOther(from)) this.#draw.value = 'incoming';
      }),
      channel.on(Game.rejectDraw, ({ gameId: from }) => {
        if (!isOther(from)) this.#draw.value = null;
      }),
      channel.on(Game.playerDiconnected, ({ gameId: from }) => {
        if (!isOther(from)) this.#opponentOnline.value = false;
      }),
      channel.on(Game.playerReconected, ({ gameId: from }) => {
        if (!isOther(from)) this.#opponentOnline.value = true;
      }),
    ];
  }

  enter(action: string | null, id: string | null, key: string | null = null) {
    const gameId = Number.parseInt(id ?? '', 10);
    const rejoin = (ref: GameRef) => this.#channel.emit(Emit.gameRejoin, ref);
    if (Number.isInteger(gameId)) {
      this.#askedId.value = gameId;
      if (action === 'rejoin') this.#start = () => rejoin({ gameId });
      if (action === 'join') {
        this.#start = () =>
          this.#channel.emit(Emit.gameJoin, { gameId, ...(key && { key }) });
      }
    }
    this.#start();
    this.#off.push(
      // A page opened from a link is here before the connection.
      this.#channel.onConnect(() => {
        if (!this.#config.value) this.#start();
      }),
      // The game may have started while this page was offline or reloading.
      this.#channel.on(Game.running, (games) => {
        const awaited = this.id.value ?? this.#invite.value?.gameId;
        const started = games.find((game) => game.gameId === awaited);
        if (started && !this.#config.value) rejoin({ gameId: started.gameId });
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

  // A listed game and a rematch start with an id this page does not know.
  // A tournament game that starts meanwhile is not the awaited one.
  #isMine({ gameId, tournamentId }: InitedGameData) {
    const id = this.id.value;
    const waits = id === undefined || this.#rematch.value === 'offered';
    return waits ? !tournamentId : id === gameId;
  }

  #emitRef(
    event:
      | Emit.surrender
      | Emit.drawPropose
      | Emit.drawAccept
      | Emit.drawReject
      | Emit.rematch,
  ) {
    const gameId = this.id.value;
    if (gameId !== undefined) this.#channel.emit(event, { gameId });
  }
}
