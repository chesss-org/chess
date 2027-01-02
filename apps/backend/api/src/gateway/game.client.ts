import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { Metadata, status } from '@grpc/grpc-js';
import type { CallOptions, ServiceError } from '@grpc/grpc-js';
import { metrics } from '@opentelemetry/api';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';
import {
  GAME_COMMANDS_SERVICE_NAME,
  GameCommandsClient,
  ClockState as ProtoClock,
  InitData,
  PlayedMove as ProtoMove,
  PlayerInfo as ProtoPlayer,
  WatchReply,
} from '@chess/game-protocol/generated/chess/game/v1/game';
import { COMMAND_DEADLINE_MS, fromGrpcError } from '@chess/game-protocol/grpc';
import type {
  ClientIdentity,
  CreateGameDto,
  GameCommandRequest,
  GameCommandResponse,
  TurnBody,
} from '@chess/game-protocol';
import type {
  ClockState,
  GameEnd,
  InitedGameData,
  PlayedMove,
  PlayerInfo,
  Side,
  WatchState,
} from '@chess/contract';
import type { Client } from './entities/client.entity';

export const GAME_SVC = Symbol('GAME_SVC');

const identity = ({ userId, name, authorized }: Client): ClientIdentity => ({
  userId,
  name,
  authorized,
});

const clockState = (clock?: ProtoClock): ClockState => ({
  w: clock?.w ?? 0,
  b: clock?.b ?? 0,
  running: (clock?.running as Side | undefined) ?? null,
  serverNow: clock?.serverNow ?? 0,
});

// The sides are strings in proto.
const playerInfo = (player: ProtoPlayer) => player as PlayerInfo;
// An old game-svc sends no moves.
const moveList = (moves?: ProtoMove[]) => (moves ?? []) as PlayedMove[];

const initedGameData = (data: InitData): InitedGameData => ({
  board: { w: data.board?.w ?? {}, b: data.board?.b ?? {} },
  gameId: data.gameId,
  side: data.side as InitedGameData['side'],
  maxTime: data.maxTime,
  timeIncrement: data.timeIncrement,
  clock: clockState(data.clock),
  ...(data.opponent && { opponent: playerInfo(data.opponent) }),
  moves: moveList(data.moves),
  ...(data.tournamentId && { tournamentId: data.tournamentId }),
});

const watchState = (data: WatchReply): WatchState => ({
  gameId: data.gameId,
  board: { w: data.board?.w ?? {}, b: data.board?.b ?? {} },
  players: (data.players ?? []).map(playerInfo),
  moves: moveList(data.moves),
  clock: clockState(data.clock),
  ...(data.result && {
    result: {
      winner: (data.result.winner as Side | undefined) ?? null,
      reason: data.result.reason as GameEnd,
    },
  }),
});

type Method = keyof GameCommandsClient;
type Request<M extends Method> = Parameters<GameCommandsClient[M]>[0];
type Reply<M extends Method> =
  ReturnType<GameCommandsClient[M]> extends Observable<infer R> ? R : never;
type Unary<M extends Method> = (
  request: Request<M>,
  metadata: Metadata,
  options: CallOptions,
) => Observable<Reply<M>>;

const outcomeOf = (err: unknown): string => {
  switch ((err as Partial<ServiceError>).code) {
    case status.DEADLINE_EXCEEDED:
      return 'timeout';
    case status.UNAVAILABLE:
      return 'unavailable';
    default:
      return 'error';
  }
};

@Injectable()
export class GameClient implements OnModuleInit {
  private service: GameCommandsClient;
  private readonly duration = metrics
    .getMeter('chess.rpc')
    .createHistogram('chess.rpc.client.duration', {
      unit: 's',
      description: 'Round trip of a gRPC command from core to game-svc',
      advice: {
        explicitBucketBoundaries: [
          0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 5,
        ],
      },
    });
  deadlineMs = COMMAND_DEADLINE_MS;

  constructor(@Inject(GAME_SVC) private readonly grpc: ClientGrpc) {}

  onModuleInit(): void {
    this.service = this.grpc.getService<GameCommandsClient>(
      GAME_COMMANDS_SERVICE_NAME,
    );
  }

  private async call<M extends Method>(
    method: M,
    request: Request<M>,
  ): Promise<Reply<M>> {
    const invoke = this.service[method] as unknown as Unary<M>;
    const start = performance.now();
    let outcome = 'ok';
    try {
      return await firstValueFrom(
        invoke(request, new Metadata(), {
          deadline: Date.now() + this.deadlineMs,
        }),
      );
    } catch (err) {
      outcome = outcomeOf(err);
      throw fromGrpcError(err, method);
    } finally {
      this.duration.record((performance.now() - start) / 1000, {
        'rpc.system': 'grpc',
        'rpc.method': method,
        outcome,
      });
    }
  }

  private async send<M extends Method>(
    method: M,
    request: Request<M>,
  ): Promise<null> {
    await this.call(method, request);
    return null;
  }

  createGame(client: Client, config: CreateGameDto) {
    return this.call('create', { client: identity(client), config });
  }

  joinGame(client: Client, gameId: number) {
    return this.call('join', { client: identity(client), gameId });
  }

  async pendingGame(client: Client): Promise<GameCommandResponse<'pending'>> {
    const { game } = await this.call('pending', { client: identity(client) });
    if (!game?.initData) return null;
    return { id: game.id, initData: initedGameData(game.initData) };
  }

  async resumeGame(
    client: Client,
    gameId: number,
  ): Promise<GameCommandResponse<'resume'>> {
    const request = { client: identity(client), gameId };
    const { game } = await this.call('resume', request);
    return { id: game.id, initData: initedGameData(game.initData) };
  }

  startGame(request: GameCommandRequest<'start'>) {
    return this.call('start', request);
  }

  async watchGame(gameId: number): Promise<WatchState> {
    return watchState(await this.call('watch', { gameId }));
  }

  cancelLobbyGame(client: Client) {
    return this.send('cancelLobby', {
      client: identity(client),
    });
  }

  leave(client: Client) {
    return this.send('leave', { client: identity(client) });
  }

  surrender(client: Client, gameId: number) {
    return this.send('surrender', {
      client: identity(client),
      gameId,
    });
  }

  move(client: Client, turn: TurnBody) {
    return this.send('move', { client: identity(client), turn });
  }

  chat(client: Client, gameId: number, text: string) {
    return this.send('chat', {
      client: identity(client),
      gameId,
      text,
    });
  }

  proposeDraw(client: Client, gameId: number) {
    return this.send('proposeDraw', {
      client: identity(client),
      gameId,
    });
  }

  acceptDraw(client: Client, gameId: number) {
    return this.send('acceptDraw', {
      client: identity(client),
      gameId,
    });
  }

  rejectDraw(client: Client, gameId: number) {
    return this.send('rejectDraw', {
      client: identity(client),
      gameId,
    });
  }

  rematch(client: Client, gameId: number) {
    return this.send('rematch', {
      client: identity(client),
      gameId,
    });
  }

  addTime(client: Client, gameId: number) {
    return this.send('addTime', {
      client: identity(client),
      gameId,
    });
  }
}
