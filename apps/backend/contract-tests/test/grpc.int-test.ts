import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import type { ClientGrpcProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { GameRepository } from 'game-svc/src/infrastructure/game/game.repository';
import { GameService } from 'game-svc/src/game/game.service';
import { GameClock } from 'game-svc/src/infrastructure/game/game-clock.service';
import { GameMetrics } from 'game-svc/src/infrastructure/game/game.metrics';
import { GamePublisher } from 'game-svc/src/game/game.publisher';
import { GameAdapter } from 'game-svc/src/game/game.adapter';
import { GameEnd } from '@chess/contract';
import { GameCommandHandler } from 'game-svc/src/game/game.command';
import { GameGrpcController } from 'game-svc/src/transport/game.grpc.controller';
import { GrpcHealthController } from 'game-svc/src/transport/grpc.health.controller';
import { connectGrpc } from 'game-svc/src/transport/grpc-server.config';
import { GameClient } from 'api/src/gateway/game.client';
import { GameReadModel } from 'api/src/game-read';
import {
  CLIENT_CHANNEL_OPTIONS,
  GAME_PACKAGE,
  GAME_PROTO,
  GameServiceUnavailableError,
  HEALTH_PACKAGE,
  HEALTH_PROTO,
  PROTO_LOADER,
} from '@chess/game-protocol/grpc';
import type { HealthClient } from '@chess/game-protocol/generated/grpc/health/v1/health';
import { EventType } from '@chess/backend-kit/messaging';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import { LoggerService } from '@chess/backend-kit/logger';
import {
  RedisTestDb,
  clearChessKeys,
  testRedis,
} from 'game-svc/test/redis/helpers';
import { generateClient, generateConfig } from 'game-svc/test/game/generators';
import { fakeMetrics, fakePublisher } from 'game-svc/test/game/fakes';

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer();
    server.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

const grpcClient = (port: number, pkg: string, protoPath: string) =>
  ClientProxyFactory.create({
    transport: Transport.GRPC,
    options: {
      package: pkg,
      protoPath,
      url: `localhost:${port}`,
      loader: PROTO_LOADER,
      channelOptions: CLIENT_CHANNEL_OPTIONS,
    },
  }) as ClientGrpcProxy;

describe('core <-> game-svc over gRPC (integration, Redis)', () => {
  let redis: Redis;
  let app: INestApplication;
  let port: number;
  let proxy: ClientGrpcProxy;
  let games: GameClient;
  let views: GameReadModel;
  let service: GameService;
  let clock: GameClock;
  let publisher: ReturnType<typeof fakePublisher>;
  const logger = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as LoggerService;

  const white = generateClient(true, 1);
  const black = generateClient(true, 2);
  const stranger = generateClient(true, 3);

  beforeAll(async () => {
    redis = testRedis(RedisTestDb.grpc);
    publisher = fakePublisher();
    const moduleRef = await Test.createTestingModule({
      controllers: [GameGrpcController, GrpcHealthController],
      providers: [
        GameCommandHandler,
        GameService,
        GameRepository,
        { provide: REDIS, useValue: redis },
        { provide: GameMetrics, useValue: fakeMetrics() },
        { provide: GamePublisher, useValue: publisher },
        { provide: 'GameAdapterI', useClass: GameAdapter },
        { provide: LoggerService, useValue: logger },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    port = await freePort();
    connectGrpc(app, port);
    await app.startAllMicroservices();
    await app.init();
    service = app.get(GameService);
    clock = new GameClock(
      redis,
      app.get(GameRepository),
      service,
      logger,
      fakeMetrics() as unknown as GameMetrics,
    );

    proxy = grpcClient(port, GAME_PACKAGE, GAME_PROTO);
    games = new GameClient(proxy);
    games.onModuleInit();
    views = new GameReadModel(redis);
  });
  beforeEach(async () => {
    await clearChessKeys(redis);
    publisher.published.length = 0;
    games.deadlineMs = 5000;
    jest.restoreAllMocks();
  });
  afterAll(async () => {
    await clock.onApplicationShutdown();
    proxy.close();
    await app.close();
    await redis.quit();
  });

  const startGame = async () => {
    const created = await games.createGame(white, generateConfig('w', 0));
    await games.joinGame(black, created.id);
    return created;
  };

  it('should create and join a game through commands and read it back from views', async () => {
    const created = await games.createGame(white, generateConfig('w', 0));
    expect(created).toStrictEqual({
      id: created.id,
      matchId: expect.any(String),
    });
    expect(await views.lobby()).toEqual([
      expect.objectContaining({ id: created.id }),
    ]);

    expect(await games.joinGame(black, created.id)).toStrictEqual({
      id: created.id,
    });
    expect(await views.lobby()).toEqual([]);
    expect(await views.userGames(white.userId)).toMatchObject([
      { gameId: created.id, status: 'active', opponentId: 2 },
    ]);
    expect(publisher.types()).toStrictEqual(['created', 'started']);
  });

  it('should carry the pending game with init data, and null without one', async () => {
    expect(await games.pendingGame(stranger)).toBeNull();
    const config = generateConfig('w', 0);
    const { id } = await games.createGame(white, config);
    await games.joinGame(black, id);

    const pending = await games.pendingGame(black);

    expect(pending.id).toBe(id);
    expect(pending.initData).toMatchObject({
      gameId: id,
      side: 'b',
      maxTime: config.time,
      timeIncrement: config.timeIncrement,
      clock: { running: 'w' },
    });
    expect(Object.keys(pending.initData.board.w)).toHaveLength(16);
  });

  it('should resume the asked game, only for its players and only while it runs', async () => {
    const first = await startGame();
    const second = await startGame();

    const { initData } = await games.resumeGame(black, first.id);
    expect(initData).toMatchObject({ gameId: first.id, side: 'b' });
    expect((await games.pendingGame(black)).id).toBe(second.id);

    await expect(games.resumeGame(stranger, first.id)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await games.surrender(white, first.id);
    await expect(games.resumeGame(black, first.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('should start a tournament game and say so to its players', async () => {
    const matchId = randomUUID();
    const { id } = await games.startGame({
      players: [black, white],
      config: generateConfig('w', 0),
      matchId,
      tournamentId: 7,
    });

    const { initData } = await games.resumeGame(black, id);
    expect(initData).toMatchObject({ side: 'w', tournamentId: 7 });
    expect(await views.userGames(white.userId)).toMatchObject([
      { gameId: id, tournamentId: 7 },
    ]);
    await games.surrender(black, id);
    const [[, fields]] = await redis.xrange(RedisKeys.events, '-', '+');
    expect(JSON.parse(fields[1]).payload).toMatchObject({ matchId });
  });

  it('should tell a player who the opponent is and which moves were made', async () => {
    const { id } = await startGame();
    await games.move(white, { gameId: id, figure: 'pawn5', cell: 'e4' });

    const { initData } = await games.pendingGame(black);

    expect(initData.opponent).toStrictEqual({
      userId: 1,
      name: white.name,
      side: 'w',
    });
    expect(initData.moves).toHaveLength(1);
    expect(initData.moves[0].update).toStrictEqual({
      figure: 'pawn5',
      cell: 'e4',
      prevCell: 'e2',
      side: 'w',
    });
  });

  it('should show a running and a finished game to a spectator, but not one in the lobby', async () => {
    const waiting = await games.createGame(stranger, generateConfig('w', 0));
    await expect(games.watchGame(waiting.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const { id } = await startGame();
    await games.move(white, { gameId: id, figure: 'pawn5', cell: 'e4' });
    const running = await games.watchGame(id);
    expect(running).toMatchObject({
      gameId: id,
      board: { w: { e4: 'pawn5' } },
      players: [
        { userId: 1, side: 'w' },
        { userId: 2, side: 'b' },
      ],
      moves: [{ update: { cell: 'e4' } }],
      clock: { running: 'b' },
    });
    expect(running.result).toBeUndefined();

    await games.surrender(black, id);
    expect((await games.watchGame(id)).result).toStrictEqual({
      winner: 'w',
      reason: GameEnd.surrender,
    });
  });

  it('should carry a private game and a rematch', async () => {
    const config = { ...generateConfig('w', 0), private: true };
    const { id, matchId } = await games.createGame(white, config);
    expect(await views.lobby()).toEqual([]);
    expect(await views.invite(id)).toStrictEqual({
      gameId: id,
      key: matchId,
      creatorId: 1,
    });

    await games.joinGame(black, id);
    await games.surrender(black, id);
    await games.rematch(white, id);
    await games.rematch(black, id);

    expect((await games.pendingGame(white)).initData.side).toBe('b');
  });

  it('should keep false and empty values on the wire', async () => {
    const anon = generateClient(false, 50);
    const { id } = await games.createGame(anon, generateConfig('b', 0));
    const stored = await new GameRepository(redis).get(id);
    expect(stored.players[0]).toMatchObject({ authorized: false, side: 'b' });
  });

  it('should apply moves and rebuild domain errors as the same exception classes', async () => {
    const { id } = await startGame();
    await expect(
      games.move(white, { gameId: id, figure: 'pawn4', cell: 'd4' }),
    ).resolves.toBeNull();
    expect(publisher.published.at(-1).event).toMatchObject({
      type: 'moved',
      prevCell: 'd2',
    });

    const outOfTurn = games.move(white, {
      gameId: id,
      figure: 'pawn5',
      cell: 'e4',
    });
    await expect(outOfTurn).rejects.toBeInstanceOf(ConflictException);
    await expect(outOfTurn).rejects.toThrow('Not your turn');
    await expect(games.chat(stranger, id, 'hi')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(games.surrender(stranger, 999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('should carry the chosen promotion figure', async () => {
    const { id } = await startGame();
    const moves = [
      ['pawn1', 'a4'],
      ['pawn2', 'b5'],
      ['pawn1', 'b5'],
      ['pawn1', 'a6'],
      ['pawn1', 'a6'],
      ['K1', 'c6'],
      ['pawn1', 'a7'],
      ['R1', 'b8'],
    ];
    for (const [i, [figure, cell]] of moves.entries()) {
      const player = i % 2 === 0 ? white : black;
      await games.move(player, { gameId: id, figure, cell });
    }
    await games.move(white, {
      gameId: id,
      figure: 'pawn1',
      cell: 'b8',
      promotion: 'K',
    });
    expect(publisher.published.at(-1).event).toMatchObject({
      type: 'moved',
      result: { promotedTo: 'K3' },
    });
  });

  it('should map unexpected server errors to a 500 and log them', async () => {
    const { id } = await startGame();
    jest
      .spyOn(service, 'pushMessage')
      .mockRejectedValueOnce(new Error('redis exploded'));

    const failed = games.chat(white, id, 'hi');

    await expect(failed).rejects.toBeInstanceOf(HttpException);
    await expect(failed).rejects.toMatchObject({ status: 500 });
    expect(logger.error).toHaveBeenCalled();
  });

  it('should end a game by surrender and append game.ended to the stream', async () => {
    const { id } = await startGame();
    await expect(games.surrender(white, id)).resolves.toBeNull();

    const [[, fields]] = await redis.xrange(RedisKeys.events, '-', '+');
    expect(JSON.parse(fields[1])).toMatchObject({
      type: EventType.GameEnded,
      payload: { gameId: id, reason: GameEnd.surrender },
    });
    expect(await views.userGames(white.userId)).toHaveLength(0);
  });

  it('should publish the end when game-svc ends a game on time', async () => {
    const { id } = await startGame();
    const stored = await new GameRepository(redis).get(id);

    await clock.tick(stored.deadline() + 1);

    expect(publisher.published.at(-1)).toStrictEqual({
      gameId: id,
      event: { type: 'ended', reason: GameEnd.timeout },
    });
  });

  it('should give up after the deadline and report the game service as unavailable', async () => {
    const { id } = await startGame();
    jest
      .spyOn(service, 'pushMessage')
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(resolve, 500)) as never,
      );
    games.deadlineMs = 100;

    const started = Date.now();
    await expect(games.chat(white, id, 'slow')).rejects.toBeInstanceOf(
      GameServiceUnavailableError,
    );
    expect(Date.now() - started).toBeLessThan(400);
  });

  it('should fail fast with UNAVAILABLE when no game-svc listens', async () => {
    const deadProxy = grpcClient(await freePort(), GAME_PACKAGE, GAME_PROTO);
    const dead = new GameClient(deadProxy);
    dead.onModuleInit();

    const started = Date.now();
    await expect(dead.pendingGame(white)).rejects.toBeInstanceOf(
      GameServiceUnavailableError,
    );
    expect(Date.now() - started).toBeLessThan(2000);
    deadProxy.close();
  });

  it('should answer the standard gRPC health check', async () => {
    const health = grpcClient(port, HEALTH_PACKAGE, HEALTH_PROTO);
    const client = health.getService<HealthClient>('Health');
    await expect(
      firstValueFrom(client.check({ service: '' })),
    ).resolves.toStrictEqual({
      status: 'SERVING',
    });
    health.close();
  });
});
