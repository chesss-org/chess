import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { ConflictException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { User } from '@prisma/client';
import { io } from 'socket.io-client';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import { EventStream } from '@chess/backend-kit/messaging';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import type { GameCommandRequest } from '@chess/game-protocol';
import { Emit } from '@chess/contract';
import type { TournamentResponse } from '@chess/contract';
import { AppModule } from '../../src/app.module';
import { AuthGuard, AuthService } from '../../src/auth';
import { GameClient } from '../../src/gateway';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { PairingService } from '../../src/tournaments/pairing.service';
import { TournamentsModel } from '../../src/tournaments/tournaments.model';
import {
  MAX_PLAYERS,
  TournamentsService,
} from '../../src/tournaments/tournaments.service';
import { createUser } from '../user/utils';

const SETTINGS = {
  time: 180_000,
  timeIncrement: 2000,
  startsInMinutes: 5,
  minutes: 30,
};

type Started = GameCommandRequest<'start'>;

describe('Tournaments (integration)', () => {
  let app: INestApplication;
  let url: string;
  let prisma: PrismaService;
  let redis: Redis;
  let service: TournamentsService;
  let model: TournamentsModel;
  let pairing: PairingService;
  let signedIn: User;
  const startGame = jest.fn<Promise<{ id: number }>, [Started]>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .overrideProvider(GameClient)
      .useValue({ startGame })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (context) => {
          context.switchToHttp().getRequest().user = signedIn;
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}`;
    const get = <T>(token: new (...args: never[]) => T) =>
      app.get(token, { strict: false });
    service = get(TournamentsService);
    model = get(TournamentsModel);
    pairing = get(PairingService);
    redis = app.get(REDIS, { strict: false });
    pairing.onApplicationShutdown();
    prisma = new PrismaService();
  });
  beforeEach(() => startGame.mockReset().mockResolvedValue({ id: 1 }));
  afterEach(async () => {
    // A tournament of one test must not be paired in the next one.
    await prisma.tournament.updateMany({ data: { endsAt: new Date(0) } });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
    await app?.close();
  });

  const post = (path: string, body: unknown = {}) =>
    fetch(`${url}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  // A running tournament where every player waits for a game.
  const running = async (players: number) => {
    const users: User[] = [];
    for (let i = 0; i < players; i++) users.push(await createUser(prisma, 0));
    const { id } = await service.create(users[0].id, SETTINGS);
    await prisma.tournament.update({
      where: { id },
      data: { startsAt: new Date(Date.now() - 1000) },
    });
    for (const user of users) {
      await service.join(id, user.id);
      await service.wait(id, user.id);
    }
    return { id, users };
  };
  const tick = async (id: number) => {
    await redis.del(RedisKeys.tournamentLock(id));
    await pairing.tick();
  };
  const ended = (
    { matchId, tournamentId, players }: Started,
    winner: number | null,
  ) =>
    ({
      matchId,
      tournamentId,
      isDraw: winner === null,
      players: players.map(({ userId }, i) => ({
        userId,
        side: i === 0 ? 'w' : 'b',
        isWinner: userId === winner,
      })),
    }) as unknown as GameEndedEvent;
  const standing = async (id: number, userId: number) =>
    (await service.get(id)).standings.find((row) => row.userId === userId);

  it('should create a tournament over HTTP and let another player join once', async () => {
    const host = await createUser(prisma, 0);
    signedIn = host;
    const response = await post('/tournaments', SETTINGS);
    expect(response.status).toBe(201);
    const created = (await response.json()) as TournamentResponse;
    expect(created).toMatchObject({
      host: host.name,
      status: 'upcoming',
      players: 1,
    });

    signedIn = await createUser(prisma, 0);
    await post(`/tournaments/${created.id}/players`);
    const joined = await post(`/tournaments/${created.id}/players`);
    expect(await joined.json()).toMatchObject({
      players: 2,
      standings: [{ userId: host.id }, { userId: signedIn.id, playing: false }],
    });
  });

  it('should refuse settings out of range and a second open tournament', async () => {
    signedIn = await createUser(prisma, 0);
    for (const wrong of [
      { time: 1 },
      { timeIncrement: -1 },
      { startsInMinutes: 0 },
      { minutes: 9999 },
    ]) {
      const response = await post('/tournaments', { ...SETTINGS, ...wrong });
      expect(response.status).toBe(400);
    }
    expect((await post('/tournaments', SETTINGS)).status).toBe(201);
    expect((await post('/tournaments', SETTINGS)).status).toBe(409);
  });

  it('should refuse to join a finished or a full tournament', async () => {
    const { id } = await running(1);
    const late = await createUser(prisma, 0);
    const find = jest.spyOn(model, 'find');
    const tournament = await model.find(id);
    find.mockResolvedValueOnce({
      ...tournament,
      _count: { players: MAX_PLAYERS },
    });
    await expect(service.join(id, late.id)).rejects.toThrow('full');
    find.mockRestore();
    await prisma.tournament.update({
      where: { id },
      data: { endsAt: new Date() },
    });
    await expect(service.join(id, late.id)).rejects.toThrow(ConflictException);
  });

  it('should pair waiting players, each into one game', async () => {
    const { id, users } = await running(5);
    await tick(id);
    await tick(id);

    expect(startGame).toHaveBeenCalledTimes(2);
    const paired = startGame.mock.calls.flatMap(([{ players }]) =>
      players.map(({ userId }) => userId),
    );
    expect(new Set(paired).size).toBe(4);
    expect(startGame.mock.calls[0][0]).toMatchObject({
      tournamentId: id,
      config: { time: 180_000, timeIncrement: 2000, bet: 0 },
    });
    expect(await standing(id, users[0].id)).toMatchObject({ playing: true });
  });

  it('should pair only players who joined and have the page open', async () => {
    const { id, users } = await running(2);
    const stranger = await createUser(prisma, 0);
    await service.wait(id, stranger.id);
    await redis.zadd(RedisKeys.tournamentWaiting(id), 1, users[1].id);
    await tick(id);
    expect(startGame).not.toHaveBeenCalled();
  });

  it('should claim both players or neither', async () => {
    const { id, users } = await running(3);
    const [a, b, c] = users.map((user) => user.id);
    const matches = [crypto.randomUUID(), crypto.randomUUID()];
    const claims = await Promise.all([
      model.claim(id, [a, b], matches[0]),
      model.claim(id, [b, c], matches[1]),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const playing = (await service.get(id)).standings.filter((s) => s.playing);
    expect(playing).toHaveLength(2);
  });

  it('should score a win and a draw once, and then pair the players again', async () => {
    const { id, users } = await running(2);
    const winner = users[1].id;
    await tick(id);
    const first = ended(startGame.mock.calls[0][0], winner);
    await model.score(first);
    await model.score(first);
    expect(await standing(id, winner)).toMatchObject({
      score: 2,
      wins: 1,
      games: 1,
      playing: false,
    });
    expect(await standing(id, users[0].id)).toMatchObject({
      score: 0,
      games: 1,
    });

    await tick(id);
    const [[before], [second]] = startGame.mock.calls;
    expect(second.players[0].userId).toBe(before.players[1].userId);
    await model.score(ended(second, null));
    const { standings } = await service.get(id);
    expect(standings.map(({ userId, score }) => [userId, score])).toStrictEqual(
      [
        [winner, 3],
        [users[0].id, 1],
      ],
    );
  });

  it('should free players whose game is gone on the second sweep only', async () => {
    const { id, users } = await running(4);
    startGame.mockRejectedValue(new Error('no answer'));
    await tick(id);
    startGame.mockResolvedValue({ id: 2 });
    await tick(id);
    const [lost, alive] = startGame.mock.calls.map(([{ players }]) =>
      players.map(({ userId }) => userId),
    );
    for (const userId of alive) {
      const game = { gameId: 2, status: 'active', tournamentId: id };
      const key = RedisKeys.userGames(userId);
      await redis.hset(key, '2', JSON.stringify(game));
    }

    await pairing.sweep();
    expect(await standing(id, lost[0])).toMatchObject({ playing: true });
    await pairing.sweep();
    expect(await standing(id, lost[0])).toMatchObject({ playing: false });
    expect(await standing(id, alive[0])).toMatchObject({ playing: true });
    await redis.del(users.map((user) => RedisKeys.userGames(user.id)));
  });

  it('should take tournament:wait from a signed-in player', async () => {
    const user = await createUser(prisma, 0);
    jest
      .spyOn(app.get(AuthService, { strict: false }), 'checkoutUserSession')
      .mockResolvedValue({ ...user, deviceId: 'd' } as never);
    const socket = io(`${url}/game`, { transports: ['websocket'] });
    await new Promise((resolve) => socket.once('lobby:update', resolve));
    const key = RedisKeys.tournamentWaiting(777);

    socket.emit(Emit.tournamentWait, { tournamentId: 777 });
    for (let i = 0; i < 50 && !(await redis.zcard(key)); i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(await redis.zrange(key, 0, -1)).toStrictEqual([String(user.id)]);
    socket.disconnect();
    await redis.del(key);
  });
});
