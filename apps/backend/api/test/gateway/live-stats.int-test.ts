import Redis from 'ioredis';
import { RedisKeys } from '@chess/backend-kit/redis';
import { Lobby } from '@chess/contract';
import { LoggerService } from '@chess/backend-kit/logger';
import { GameReadModel } from '../../src/game-read';
import { ClientStore } from '../../src/gateway/client.store';
import { LiveStatsService } from '../../src/gateway/live-stats.service';
import { OnlineModel } from '../../src/gateway/online.model';
import { generateClient, generateConfig, generateSocket } from './generators';

describe('Live numbers (integration, Redis)', () => {
  let redis: Redis;
  const services: LiveStatsService[] = [];

  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL);
  });
  const clear = () =>
    redis.del(RedisKeys.online, RedisKeys.liveView, RedisKeys.active);
  beforeEach(clear);
  afterEach(async () => {
    for (const service of services.splice(0)) await service.onModuleDestroy();
  });
  afterAll(async () => {
    await clear();
    await redis.quit();
  });

  const run = async (id: number, active = true) => {
    const game = { id, players: [], config: generateConfig() };
    await redis.hset(RedisKeys.liveView, id, JSON.stringify(game));
    if (active) await redis.sadd(RedisKeys.active, id);
  };

  const startCore = (...userIds: number[]) => {
    const emit = jest.fn();
    const service = new LiveStatsService(
      new GameReadModel(redis),
      new OnlineModel(redis),
      new ClientStore(),
      { warn: jest.fn() } as unknown as LoggerService,
    );
    const sockets = userIds.map((id) =>
      generateSocket(generateClient(true, id)),
    );
    service.bind({
      sockets: new Map(sockets.map((socket) => [socket.id, socket])),
      local: { to: () => ({ emit }) },
    } as never);
    services.push(service);
    return { service, emit };
  };

  it('should count players of all core processes, each once', async () => {
    const a = startCore(1, 1, 2);
    const b = startCore(3);
    await a.service.refresh();
    await b.service.refresh();
    expect(b.service.latest).toMatchObject({ online: 3, games: 0 });

    await b.service.onModuleDestroy();
    await a.service.refresh();
    expect(a.service.latest.online).toBe(2);
  });

  it('should forget a process that stopped reporting', async () => {
    await new OnlineModel(redis).report(5, Date.now() - 20000);
    expect(await new OnlineModel(redis).report(1)).toBe(1);
    expect(await redis.hlen(RedisKeys.online)).toBe(1);
  });

  it('should send the numbers only when they change', async () => {
    const { service, emit } = startCore(1);
    await service.refresh();
    await service.refresh();
    expect(emit).toHaveBeenCalledTimes(1);

    await run(7);
    await service.refresh();
    expect(emit).toHaveBeenLastCalledWith(Lobby.live, {
      online: 1,
      games: 1,
      featured: [expect.objectContaining({ id: 7 })],
    });
  });

  it('should keep showing the same games while they run', async () => {
    for (let id = 1; id <= 20; id++) await run(id);
    const views = new GameReadModel(redis);
    const { games, featured } = await views.liveGames([], 3);
    expect(games).toBe(20);
    const shown = featured.map((game) => game.id);
    expect(shown).toHaveLength(3);

    await redis.hdel(RedisKeys.liveView, String(shown[0]));
    const next = (await views.liveGames(shown, 3)).featured.map((g) => g.id);
    expect(next.slice(0, 2)).toStrictEqual(shown.slice(1));
    expect(next).toHaveLength(3);
  });

  it('should skip a game that is not active any more', async () => {
    await run(1, false);
    const views = new GameReadModel(redis);
    expect((await views.liveGames([1], 3)).featured).toStrictEqual([]);
  });
});
