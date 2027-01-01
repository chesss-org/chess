import type { INestApplication } from '@nestjs/common';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { faker } from '@faker-js/faker';
import type { User } from '@prisma/client';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type Redis from 'ioredis';
import { io, Socket } from 'socket.io-client';
import { Emit } from '@chess/contract';
import { EventStream } from '@chess/backend-kit/messaging';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import { AppModule } from '../../src/app.module';
import { StuckBetsService } from '../../src/bets/stuck-bets.service';
import { ConnectionPatchProvider } from '../../src/gateway/connection.provider';
import { GameClient } from '../../src/gateway/game.client';
import { GameHistoryModel } from '../../src/game-history/game-history.model';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { generateGameEndedEvent } from '../game-history/generators';
import { createUser } from '../user/utils';
import { generateClient, generateConfig } from './generators';

const BET = 100;

describe('Bets from join to game end (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: Redis;
  let history: GameHistoryModel;
  let url: string;
  let sockets: Socket[];
  const games = { joinGame: jest.fn(), cancelLobbyGame: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .overrideProvider(GameClient)
      .useValue(games)
      .overrideProvider(ConnectionPatchProvider)
      .useValue({
        processClient: ({ handshake: { query } }) =>
          generateClient(query.authorized === 'true', Number(query.userId)),
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}/game`;
    prisma = app.get(PrismaService);
    redis = app.get(REDIS);
    history = app.get(GameHistoryModel, { strict: false });
  });
  beforeEach(() => {
    sockets = [];
    games.joinGame.mockReset().mockResolvedValue({ id: 1 });
  });
  afterEach(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await redis.del(RedisKeys.lobbyView);
  });
  afterAll(() => app?.close());

  const listGame = async (creator: User, bet = BET): Promise<number> => {
    const id = faker.number.int({ min: 1_000_000, max: 2_000_000_000 });
    const view = {
      id,
      players: [{ userId: creator.id, name: creator.name, side: 'w' }],
      config: generateConfig('w', bet),
    };
    await redis.hset(RedisKeys.lobbyView, id, JSON.stringify(view));
    return id;
  };

  // Resolves with 'started' or with the error the player sees.
  const join = async (userId: number, gameId: number, authorized = true) => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      query: { userId, authorized },
    });
    sockets.push(socket);
    await new Promise((resolve) => socket.once('lobby:update', resolve));
    let refusal: string | undefined;
    socket.once('exception', (e) => (refusal = e.message));
    const reachedGame = () =>
      games.joinGame.mock.calls.some(
        ([client, id]) => client.userId === userId && id === gameId,
      );

    socket.emit(Emit.gameJoin, { gameId });
    while (!refusal && !reachedGame()) await sleep(10);
    // Leaves time for the reply when the game service refuses.
    await sleep(200);
    return refusal ?? 'started';
  };

  const end = (
    gameId: number,
    winner: User,
    looser: User,
    overrides: Partial<GameEndedEvent> = {},
  ) => {
    const event = generateGameEndedEvent(overrides, winner.id, looser.id);
    return history.save({
      ...event,
      gameId,
      config: { ...event.config, bet: BET },
    });
  };

  const money = async ({ id }: User) => {
    const { balance, winningBalance } = await prisma.user.findUnique({
      where: { id },
    });
    return { balance, winningBalance };
  };

  it('should refuse a player whose balance is below the bet', async () => {
    const creator = await createUser(prisma, BET);
    const poor = await createUser(prisma, BET - 1);
    const gameId = await listGame(creator);

    expect(await join(poor.id, gameId)).not.toBe('started');

    expect(games.joinGame).not.toHaveBeenCalled();
    expect((await money(creator)).balance).toBe(BET);
    expect((await money(poor)).balance).toBe(BET - 1);
  });

  it('should refuse an anonymous player in a game with a bet', async () => {
    const creator = await createUser(prisma, BET);
    const other = await createUser(prisma, BET);
    const gameId = await listGame(creator);

    expect(await join(other.id, gameId, false)).not.toBe('started');
    expect((await money(other)).balance).toBe(BET);
  });

  it('should let an anonymous player join a game without a bet', async () => {
    const creator = await createUser(prisma, 0);
    const gameId = await listGame(creator, 0);

    expect(await join(77, gameId, false)).toBe('started');
  });

  it('should refuse the join when the creator has spent the bet', async () => {
    const creator = await createUser(prisma, 0);
    const joiner = await createUser(prisma, BET);
    const gameId = await listGame(creator);

    expect(await join(joiner.id, gameId)).not.toBe('started');
    expect((await money(joiner)).balance).toBe(BET);
  });

  it('should not let one balance cover two games and go negative', async () => {
    const looser = await createUser(prisma, BET);
    const winners = [
      await createUser(prisma, BET),
      await createUser(prisma, BET),
    ];
    const gameIds = [await listGame(winners[0]), await listGame(winners[1])];

    const results = await Promise.all(
      gameIds.map((gameId) => join(looser.id, gameId)),
    );
    for (const [i, result] of results.entries()) {
      if (result === 'started') await end(gameIds[i], winners[i], looser);
    }

    expect((await money(looser)).balance).toBe(0);
    expect(results.filter((result) => result === 'started')).toHaveLength(1);
  });

  it('should hold both bets during the game and pay the winner', async () => {
    const winner = await createUser(prisma, 300);
    const looser = await createUser(prisma, 300);
    const gameId = await listGame(winner);

    expect(await join(looser.id, gameId)).toBe('started');
    expect((await money(winner)).balance).toBe(200);
    expect((await money(looser)).balance).toBe(200);

    await end(gameId, winner, looser);
    expect(await money(winner)).toEqual({ balance: 300, winningBalance: BET });
    expect(await money(looser)).toEqual({ balance: 200, winningBalance: 0 });
  });

  it('should return both bets after a draw', async () => {
    const white = await createUser(prisma, BET);
    const black = await createUser(prisma, BET);
    const gameId = await listGame(white);

    expect(await join(black.id, gameId)).toBe('started');
    await end(gameId, white, black, { isDraw: true, reason: 'draw' });

    expect((await money(white)).balance).toBe(BET);
    expect((await money(black)).balance).toBe(BET);
  });

  it('should keep the bets held when the join timed out but the game started', async () => {
    const creator = await createUser(prisma, BET);
    const joiner = await createUser(prisma, BET);
    const gameId = await listGame(creator);
    const view = RedisKeys.userGames(joiner.id);
    const entry = (id: number) =>
      JSON.stringify({ gameId: id, status: 'active' });
    games.joinGame.mockImplementation(async () => {
      // Another game of the player runs too.
      await redis.hset(view, { 1: entry(1), [gameId]: entry(gameId) });
      throw new ConflictException('Timeout');
    });

    expect(await join(joiner.id, gameId)).toBe('Timeout');
    expect((await money(joiner)).balance).toBe(0);
    await redis.del(view);
  });

  it('should return both bets when the game service refuses the join', async () => {
    games.joinGame.mockRejectedValue(new ConflictException('Refused'));
    const creator = await createUser(prisma, BET);
    const joiner = await createUser(prisma, BET);
    const gameId = await listGame(creator);

    expect(await join(joiner.id, gameId)).toBe('Refused');
    expect((await money(creator)).balance).toBe(BET);
    expect((await money(joiner)).balance).toBe(BET);
  });

  describe('stuck bets', () => {
    const sweep = () => app.get(StuckBetsService, { strict: false }).sweep();
    const startGame = async () => {
      const creator = await createUser(prisma, BET);
      const joiner = await createUser(prisma, BET);
      const gameId = await listGame(creator);
      expect(await join(joiner.id, gameId)).toBe('started');
      return { gameId, players: [creator, joiner] };
    };
    const balances = (players: User[]) =>
      Promise.all(players.map(async (pl) => (await money(pl)).balance));

    it('should return the bets of a lost game on the second sweep', async () => {
      const { players } = await startGame();

      await sweep();
      expect(await balances(players)).toEqual([0, 0]);
      await sweep();
      expect(await balances(players)).toEqual([BET, BET]);
      await sweep();
      expect(await balances(players)).toEqual([BET, BET]);
    });

    it('should keep the bets of a running game', async () => {
      const { gameId, players } = await startGame();
      await redis.sadd(RedisKeys.active, gameId);

      await sweep();
      await sweep();
      expect(await balances(players)).toEqual([0, 0]);
      await redis.srem(RedisKeys.active, gameId);
    });
  });
});
