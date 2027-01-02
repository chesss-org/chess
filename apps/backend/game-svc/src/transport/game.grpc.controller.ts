import { BadRequestException, Controller } from '@nestjs/common';
import {
  ChatRequest,
  ClientRequest,
  CreateReply,
  CreateRequest,
  Empty,
  GameCommandsController,
  GameCommandsControllerMethods,
  GameRequest,
  InGameRequest,
  JoinReply,
  MoveRequest,
  PendingReply,
  StartRequest,
  WatchReply,
} from '@chess/game-protocol/generated/chess/game/v1/game';
import type { ClockState, InitedGameData, PlayedMove } from '@chess/contract';
import type {
  ClientIdentity,
  CreateGameDto,
  GameCommandName,
  GameCommandRequest,
  TurnBody,
} from '@chess/game-protocol';
import { GameCommandHandler } from '../game/game.command';

const identity = (client: ClientIdentity | undefined): ClientIdentity => {
  if (!client) throw new BadRequestException('client is required');
  return client;
};

// In proto "not set" is undefined, in the contract it is null.
const clockState = (clock: ClockState) => ({
  ...clock,
  running: clock.running ?? undefined,
});

const playedMove = ({ update, effect }: PlayedMove) => ({
  update,
  effect: {
    mate: effect.mate ?? undefined,
    shah: effect.shah ?? undefined,
    strike: effect.strike ?? undefined,
    stalemate: effect.stalemate,
    castling: effect.castling ?? undefined,
    promotedTo: effect.promotedTo ?? undefined,
  },
});

const initData = (data: InitedGameData) => ({
  ...data,
  clock: clockState(data.clock),
  moves: data.moves.map(playedMove),
});

@Controller()
@GameCommandsControllerMethods()
export class GameGrpcController implements GameCommandsController {
  constructor(private readonly commands: GameCommandHandler) {}

  private async empty<K extends GameCommandName>(
    type: K,
    request: GameCommandRequest<K>,
  ): Promise<Empty> {
    await this.commands.handle(type, request);
    return {};
  }

  create({ client, config }: CreateRequest): Promise<CreateReply> {
    if (!config) throw new BadRequestException('config is required');
    return this.commands.handle('create', {
      client: identity(client),
      config: config as CreateGameDto,
    });
  }

  join({ client, gameId }: InGameRequest): Promise<JoinReply> {
    return this.commands.handle('join', { client: identity(client), gameId });
  }

  async pending({ client }: ClientRequest): Promise<PendingReply> {
    const game = await this.commands.handle('pending', {
      client: identity(client),
    });
    return game
      ? { game: { id: game.id, initData: initData(game.initData) } }
      : {};
  }

  async resume({ client, gameId }: InGameRequest): Promise<PendingReply> {
    const game = await this.commands.handle('resume', {
      client: identity(client),
      gameId,
    });
    return { game: { id: game.id, initData: initData(game.initData) } };
  }

  start({
    players,
    config,
    matchId,
    tournamentId,
  }: StartRequest): Promise<JoinReply> {
    if (!config || players?.length !== 2) {
      throw new BadRequestException('config and two players are required');
    }
    return this.commands.handle('start', {
      players,
      config: config as CreateGameDto,
      matchId,
      tournamentId,
    });
  }

  cancelLobby({ client }: ClientRequest): Promise<Empty> {
    return this.empty('cancelLobby', { client: identity(client) });
  }

  leave({ client }: ClientRequest): Promise<Empty> {
    return this.empty('leave', { client: identity(client) });
  }

  surrender({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('surrender', { client: identity(client), gameId });
  }

  move({ client, turn }: MoveRequest): Promise<Empty> {
    if (!turn) throw new BadRequestException('turn is required');
    return this.empty('move', {
      client: identity(client),
      turn: turn as TurnBody,
    });
  }

  chat({ client, gameId, text }: ChatRequest): Promise<Empty> {
    return this.empty('chat', { client: identity(client), gameId, text });
  }

  proposeDraw({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('proposeDraw', { client: identity(client), gameId });
  }

  acceptDraw({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('acceptDraw', { client: identity(client), gameId });
  }

  rejectDraw({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('rejectDraw', { client: identity(client), gameId });
  }

  addTime({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('addTime', { client: identity(client), gameId });
  }

  rematch({ client, gameId }: InGameRequest): Promise<Empty> {
    return this.empty('rematch', { client: identity(client), gameId });
  }

  async watch({ gameId }: GameRequest): Promise<WatchReply> {
    const state = await this.commands.handle('watch', { gameId });
    return {
      ...state,
      clock: clockState(state.clock),
      moves: state.moves.map(playedMove),
      result: state.result && {
        ...state.result,
        winner: state.result.winner ?? undefined,
      },
    };
  }
}
