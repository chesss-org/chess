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
    // Before the connection is confirmed, so a tab may send commands at once.
    server.use((socket, next) => {
      this.identify(socket).then(() => next(), next);
    });
  }

  async identify(socket: GameSocket): Promise<void> {
    const client = await this.connService.processClient(socket);
    this.clientStore.setClient(socket, client);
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
    const waiting = games.find((game) => game.status === 'lobby');
    // A phone closes the connection while its owner sends the link.
    if (waiting && !(await this.views.invite(waiting.gameId))) {
      await this.games.cancelLobbyGame(client);
    }
  }

  async handleConnection(socket: GameSocket) {
    this.metrics.connectionOpened();
    const client = this.clientStore.getClient(socket);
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
    const all = await this.views.userGames(client.userId);
    const waiting = all.find((game) => game.status === 'lobby');
    const invite = waiting && (await this.views.invite(waiting.gameId));
    if (invite) {
      socket.emit(Game.invite, { gameId: invite.gameId, key: invite.key });
    }
    const games = running(all);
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
    const pending = await this.orRefuse(socket, ref?.gameId, async () => {
      // Old tabs send no id.
      const found = Number.isInteger(ref?.gameId)
        ? await this.games.resumeGame(client, ref.gameId)
        : await this.games.pendingGame(client);
      if (!found) throw new NotFoundException('Game not found');
      return found;
    });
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
    @MessageBody() { gameId, key }: ConnectToGame,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    annotateActiveSpan({
      'chess.game.id': gameId,
      'enduser.id': client.userId,
    });
    await this.orRefuse(socket, gameId, () =>
      key
        ? this.joins.joinByInvite(client, gameId, key)
        : this.joins.join(client, gameId),
    );
  }

  @SubscribeMessage(Emit.cancel)
  async cancelGame(@ConnectedSocket() socket: GameSocket): Promise<void> {
    await this.games.cancelLobbyGame(this.clientStore.getClient(socket));
  }

  @SubscribeMessage(Emit.rematch)
  async rematch(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { gameId }: GameRefBody,
  ): Promise<void> {
    const client = this.clientStore.getClient(socket);
    await this.orRefuse(socket, gameId, () =>
      this.games.rematch(client, gameId),
    );
  }

  private async orRefuse<T>(
    socket: GameSocket,
    gameId: number,
    start: () => Promise<T>,
  ): Promise<T> {
    try {
      return await start();
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() < 500) {
        socket.emit(Game.joinRefused, { gameId, message: err.message });
      }
      throw err;
    }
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
