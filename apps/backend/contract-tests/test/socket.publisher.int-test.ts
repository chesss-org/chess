import { createServer, Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server, ServerOptions } from 'socket.io';
import { io, Socket as ClientSocket } from 'socket.io-client';
import Redis from 'ioredis';
import type { Emitter } from '@socket.io/redis-emitter';
import { RedisIoAdapter } from 'api/src/infrastructure/socket/redis-io.adapter';
import { SocketEventPublisher } from 'game-svc/src/transport/socket.publisher';
import { socketEmitterProvider } from 'game-svc/src/transport/socket-emitter.provider';
import { Game as GameEvent, GameEnd, Lobby, Watch } from '@chess/contract';
import { lobbyRoom, userRoom, watchRoom } from '@chess/game-protocol';
import { Game } from 'game-svc/src/domain/game/entities/game';
import { GameAdapter } from 'game-svc/src/game/game.adapter';
import { LoggerService } from '@chess/backend-kit/logger';
import { generateClient, generateConfig } from 'game-svc/test/game/generators';

type Node = { http: HttpServer; io: Server; adapter: RedisIoAdapter };

const startNode = async (): Promise<Node & { url: string }> => {
  const http = createServer();
  const adapter = new RedisIoAdapter(http as never, process.env.REDIS_URL);
  await adapter.connect();
  const server = adapter.createIOServer(0, {
    transports: ['websocket'],
  } as ServerOptions);
  server.of('/game').on('connection', (socket) => {
    void socket.join(userRoom(Number(socket.handshake.query.userId)));
    const { lobby, watch } = socket.handshake.query;
    if (lobby) void socket.join(lobbyRoom);
    if (watch) void socket.join(watchRoom(Number(watch)));
  });
  await new Promise<void>((resolve) => http.listen(0, resolve));
  const { port } = http.address() as AddressInfo;
  return { http, io: server, adapter, url: `http://localhost:${port}` };
};

const connect = (url: string, userId: number, lobby = {}) =>
  new Promise<ClientSocket>((resolve) => {
    const socket = io(`${url}/game`, {
      transports: ['websocket'],
      query: { userId: String(userId), ...lobby },
    });
    socket.on('connect', () => resolve(socket));
  });

const next = (socket: ClientSocket, event: string) =>
  new Promise<unknown>((resolve) => socket.once(event, resolve));

const settle = () => new Promise((r) => setTimeout(r, 100));

describe('SocketEventPublisher from game-svc (integration, Redis emitter)', () => {
  let a: Node & { url: string };
  let b: Node & { url: string };
  let white: ClientSocket;
  let black: ClientSocket;
  let redis: Redis;
  let publisher: SocketEventPublisher;
  const logger = { warn: jest.fn() } as unknown as LoggerService;
  const whiteClient = generateClient(true, 1);
  const blackClient = generateClient(true, 2);

  beforeAll(async () => {
    a = await startNode();
    b = await startNode();
    white = await connect(a.url, 1, { lobby: '1' });
    black = await connect(b.url, 2, { lobby: '1' });
    redis = new Redis(process.env.REDIS_URL);
    const emitter = (
      socketEmitterProvider as { useFactory: (...args: unknown[]) => Emitter }
    ).useFactory(redis, logger);
    publisher = new SocketEventPublisher(emitter, new GameAdapter());
    await settle();
  });
  afterAll(async () => {
    white.disconnect();
    black.disconnect();
    for (const node of [a, b]) {
      await node.adapter.close(node.io);
      node.http.close();
    }
    await redis.quit();
  });

  it('should play the push side of a game across instances', async () => {
    const game = new Game(whiteClient, generateConfig('w', 0), 42);

    const added = next(black, Lobby.added);
    publisher.publish(game, game.pullEvents());
    expect(await added).toMatchObject({ id: 42, players: [{ userId: 1 }] });

    game.addPlayer(blackClient);
    game.start();
    const inits = Promise.all([
      next(white, GameEvent.init),
      next(black, GameEvent.init),
    ]);
    const removed = next(white, Lobby.removed);
    publisher.publish(game, game.pullEvents());
    const [whiteInit, blackInit] = (await inits) as { side: string }[];
    expect([whiteInit.side, blackInit.side]).toStrictEqual(['w', 'b']);
    expect(await removed).toStrictEqual({ gameId: 42 });

    game.makeTurn(1, 'pawn4', 'd4');
    const boards = Promise.all([
      next(white, GameEvent.boardUpdate),
      next(black, GameEvent.boardUpdate),
    ]);
    publisher.publish(game, game.pullEvents());
    for (const board of await boards) {
      expect(board).toMatchObject({
        update: { figure: 'pawn4', cell: 'd4', prevCell: 'd2', side: 'w' },
        clock: { running: 'b' },
      });
    }

    game.endGame(game.players[1], game.players[0], GameEnd.surrender);
    const ends = Promise.all([
      next(white, GameEvent.end),
      next(black, GameEvent.end),
    ]);
    publisher.publish(game, game.pullEvents());
    const [whiteEnd, blackEnd] = await ends;
    expect(whiteEnd).toMatchObject({
      winner: false,
      reason: GameEnd.surrender,
    });
    expect(blackEnd).toMatchObject({ winner: true, game: { id: 42 } });
  });

  it('should tell only the players about a private game', async () => {
    const config = { ...generateConfig('w', 0), private: true };
    const seen: string[] = [];
    const record = (event: string) => seen.push(event);
    black.onAny(record);

    const invite = new Game(whiteClient, config, 50);
    const link = next(white, GameEvent.invite);
    publisher.publish(invite, invite.pullEvents());
    expect(await link).toStrictEqual({ gameId: 50, key: invite.matchId });

    const offer = { gameId: 50, opponentId: 2 };
    const rematch = new Game(whiteClient, config, 51, offer);
    const offered = next(black, GameEvent.rematch);
    publisher.publish(rematch, rematch.pullEvents());
    expect(await offered).toStrictEqual({ gameId: 50, offered: true });

    const withdrawn = next(black, GameEvent.rematch);
    rematch.cancel();
    publisher.publish(rematch, rematch.pullEvents());
    expect(await withdrawn).toStrictEqual({ gameId: 50, offered: false });

    await settle();
    black.offAny(record);
    expect(seen).toStrictEqual([GameEvent.rematch, GameEvent.rematch]);
  });

  it('should send lobby changes only to sockets in the lobby room', async () => {
    const outside = await connect(b.url, 3);
    const received: string[] = [];
    outside.onAny((event: string) => received.push(event));

    const started = new Game(whiteClient, generateConfig('w', 0), 43);
    publisher.publish(started, started.pullEvents());
    started.addPlayer(blackClient);
    started.start();
    const removed = next(black, Lobby.removed);
    publisher.publish(started, started.pullEvents());
    expect(await removed).toStrictEqual({ gameId: 43 });

    const cancelled = new Game(whiteClient, generateConfig('w', 0), 44);
    publisher.publish(cancelled, cancelled.pullEvents());
    const cancel = next(black, Lobby.removed);
    publisher.publish(cancelled, [{ type: 'cancelled' }]);
    expect(await cancel).toStrictEqual({ gameId: 44 });

    await settle();
    outside.disconnect();
    expect(received).toStrictEqual([]);
  });

  it('should say which game chat and draw offers belong to', async () => {
    const game = new Game(whiteClient, generateConfig('w', 0), 46);
    game.addPlayer(blackClient);
    game.start();
    publisher.publish(game, game.pullEvents());
    game.postMessage('hi', whiteClient);
    game.setDrawProposeFrom('w');
    game.rejectDraw();
    const events = Promise.all(
      [GameEvent.message, GameEvent.drawPropose, GameEvent.rejectDraw].map(
        (event) => next(black, event),
      ),
    );
    publisher.publish(game, game.pullEvents());
    for (const payload of await events) {
      expect(payload).toMatchObject({ gameId: 46 });
    }
  });

  it('should show spectators moves, time and the end, but no chat', async () => {
    const spectator = await connect(b.url, 4, { watch: '45' });
    const received: [string, unknown][] = [];
    spectator.onAny((event: string, payload) =>
      received.push([event, payload]),
    );

    const game = new Game(whiteClient, generateConfig('w', 0), 45);
    game.addPlayer(blackClient);
    game.start();
    game.pullEvents();
    game.makeTurn(1, 'pawn4', 'd4');
    game.postMessage('hi', whiteClient);
    game.setDrawProposeFrom('w');
    game.addTimeTo(game.players[1], 1000);
    game.endGame(game.players[0], game.players[1], GameEnd.mate);
    const end = next(spectator, Watch.end);
    publisher.publish(game, game.pullEvents());

    expect(await end).toStrictEqual({
      gameId: 45,
      winner: 'w',
      reason: GameEnd.mate,
    });
    spectator.disconnect();
    expect(received).toMatchObject([
      [GameEvent.boardUpdate, { gameId: 45 }],
      [GameEvent.addTime, { gameId: 45 }],
      [Watch.end, {}],
    ]);
  });
});
