import {
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketServer,
  OnGatewayDisconnect,
  ConnectedSocket,
} from '@nestjs/websockets';
import {
  BeforeApplicationShutdown,
  HttpException,
  NotFoundException,
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { WsValidationFilter } from '../infrastructure/socket/ws-validation.filter';
import {
  CreateGameDto,
  TurnBody,
  ChatMessage,
  GameRefBody,
  isWatchRoom,
  lobbyRoom,
  room,
  watchRoom,
} from '@chess/game-protocol';
import type { GameNamespace, GameSocket } from '@chess/game-protocol';
import {
  Emit,
  Game,
  Lobby,
  LOBBY_SUBSCRIBE_QUERY,
  User,
  Watch,
} from '@chess/contract';
import type { ConnectToGame, GameRef } from '@chess/contract';
import { GameReadModel } from '../game-read';
import type { UserGameView } from '../game-read';
import type { Client } from './entities/client.entity';
import { annotateActiveSpan } from '@chess/backend-kit/telemetry';
import { ConnectionPatchProvider } from './connection.provider';
import { ClientStore } from './client.store';
import { IsBalanceEnough } from './guards';
import { GatewayMetrics } from './gateway.metrics';
import { SocketNotifier, userRoom } from './socket.notifier';
import { GameClient } from './game.client';
import { JoinService } from './join.service';
import { LiveStatsService } from './live-stats.service';

const running = (games: UserGameView[]) =>
  games.filter((game) => game.status === 'active');

@WebSocketGateway({ namespace: 'game', cors: true, transports: ['websocket'] })
@UsePipes(new ValidationPipe())
@UseFilters(new WsValidationFilter())
export class GameGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    BeforeApplicationShutdown
{
  private shuttingDown = false;

  constructor(
    private readonly games: GameClient,
    private readonly joins: JoinService,
    private readonly views: GameReadModel,
    private readonly connService: ConnectionPatchProvider,
    private readonly clientStore: ClientStore,
    private readonly metrics: GatewayMetrics,
    private readonly notifier: SocketNotifier,
    private readonly liveStats: LiveStatsService,
  ) {}

  @WebSocketServer()
  server: GameNamespace;

  afterInit(server: GameNamespace): void {
    this.notifier.bind(server);
    this.liveStats.bind(server);
  }

  beforeApplicationShutdown(): void {
    this.shuttingDown = true;
  }

  async handleDisconnect(socket: GameSocket) {
    this.metrics.connectionClosed();
    const client = this.clientStore.getClient(socket);
    if (!client || this.shuttingDown) return;

    const otherSockets = await this.server
      .in(userRoom(client.userId))
      .fetchSockets();
    if (otherSockets.length > 0) return;

    const games = await this.views.userGames(client.userId);
    for (const { gameId, opponentId } of running(games)) {
      this.notifier.opponentDisconnected(opponentId, {
        opponent: { id: client.userId, name: client.name },
        gameId,
      });
    }
    if (games.some((game) => game.status === 'lobby')) {
      await this.games.cancelLobbyGame(client);
    }
  }

  async handleConnection(socket: GameSocket) {
    this.metrics.connectionOpened();
    const client = await this.connService.processClient(socket);
    this.clientStore.setClient(socket, client);
    await socket.join(userRoom(client.userId));
    if (!client.authorized) {
      socket.emit(User.anonymousToken, {
        tempToken: client.anonymousTempToken,
        userId: client.userId,
      });
    }
    await this.returnToGames(socket, client);

    if (socket.handshake.query.lobby !== LOBBY_SUBSCRIBE_QUERY.lobby) {
      await this.subscribeToLobby(socket);
    }
  }

  private async returnToGames(
    socket: GameSocket,
    client: Client,
  ): Promise<void> {
    const games = running(await this.views.userGames(client.userId));
    await socket.join(games.map(({ gameId }) => room(gameId)));
    // Also when there are none: games may have ended while the player was away.
    socket.emit(
      Game.running,
      games.map(({ gameId, side, turn, tournamentId }) => ({
        gameId,
        side,
        turn,
        tournamentId,
      })),
    );
    if (games.length === 0) return;
    // Old tabs know only one game.
    const gameId = Math.max(...games.map((game) => game.gameId));
    socket.emit(Game.pendingGame, { gameId });
    for (const game of games) {
      this.notifier.opponentReturned(game.opponentId, {
        opponent: { id: client.userId, name: client.name },
        gameId: game.gameId,
      });
    }
  }

  @SubscribeMessage(Emit.lobbySubscribe)
  async subscribeToLobby(@ConnectedSocket() socket: GameSocket): Promise<void> {
    await socket.join(lobbyRoom);
    socket.emit(Lobby.update, await this.views.lobby());
    if (this.liveStats.latest) socket.emit(Lobby.live, this.liveStats.latest);
  }

  @SubscribeMessage(Emit.lobbyUnsubscribe)
  async unsubscribeFromLobby(
    @ConnectedSocket() socket: GameSocket,
  ): Promise<void> {
    await socket.leave(lobbyRoom);
  }

  @SubscribeMessage(Emit.watch)
  async watchGame(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    await this.unwatchGame(socket);
    // Joins first, so no move is lost between the state and the updates.
    await socket.join(watchRoom(gameId));
    try {
      socket.emit(Watch.state, await this.games.watchGame(gameId));
    } catch (err) {
      await socket.leave(watchRoom(gameId));
      if (!(err instanceof HttpException) || err.getStatus() !== 404) throw err;
      socket.emit(Watch.missing, { gameId });
    }
  }

  @SubscribeMessage(Emit.unwatch)
  async unwatchGame(@ConnectedSocket() socket: GameSocket): Promise<void> {
    for (const joined of socket.rooms) {
      if (isWatchRoom(joined)) await socket.leave(joined);
    }
  }

  @SubscribeMessage(Emit.createGame)
  @UseGuards(IsBalanceEnough)
  async createGame(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() config: CreateGameDto,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    const game = await this.games.createGame(client, config);
    annotateActiveSpan({
      'chess.game.id': game.id,
      'chess.match.id': game.matchId,
      'enduser.id': client.userId,
    });
  }

  @SubscribeMessage(Emit.gameRejoin)
  async rejoinGame(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() ref?: Partial<GameRef>,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    // Old tabs send no id.
    const pending = Number.isInteger(ref?.gameId)
      ? await this.games.resumeGame(client, ref.gameId)
      : await this.games.pendingGame(client);
    if (!pending) throw new NotFoundException('Game not found');
    await socket.join(room(pending.id));
    socket.emit(Game.init, pending.initData);
    this.notifier.opponentReconnected(pending.id, {
      opponent: { id: client.userId, name: client.name },
      gameId: pending.id,
    });
  }

  @SubscribeMessage(Emit.leave)
  async leaveGame(@ConnectedSocket() socket: GameSocket): Promise<void> {
    await this.games.leave(this.clientStore.getClient(socket));
  }

  @SubscribeMessage(Emit.gameJoin)
  async joinGame(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: ConnectToGame,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    annotateActiveSpan({
      'chess.game.id': gameId,
      'enduser.id': client.userId,
    });
    await this.joins.join(client, gameId);
  }

  @SubscribeMessage(Emit.figureMove)
  async move(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() turn: TurnBody,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    annotateActiveSpan({
      'chess.game.id': turn.gameId,
      'enduser.id': client.userId,
    });
    await this.games.move(client, turn);
  }

  @SubscribeMessage(Emit.pushMessage)
  async chatMessage(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId, text }: ChatMessage,
  ): Promise<void> {
    await this.games.chat(this.clientStore.getClient(socket), gameId, text);
  }

  @SubscribeMessage(Emit.surrender)
  async surrender(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    annotateActiveSpan({ 'chess.game.id': gameId });
    await this.games.surrender(this.clientStore.getClient(socket), gameId);
  }

  @SubscribeMessage(Emit.drawPropose)
  async drawPropose(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    await this.games.proposeDraw(this.clientStore.getClient(socket), gameId);
  }

  @SubscribeMessage(Emit.drawAccept)
  async acceptPropose(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    await this.games.acceptDraw(this.clientStore.getClient(socket), gameId);
  }

  @SubscribeMessage(Emit.drawReject)
  async rejectPropose(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    await this.games.rejectDraw(this.clientStore.getClient(socket), gameId);
  }

  @SubscribeMessage(Emit.addTime)
  async addTime(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    await this.games.addTime(this.clientStore.getClient(socket), gameId);
  }
}
