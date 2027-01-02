import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import type { IntegrationEvent } from '@chess/backend-kit/messaging';
import {
  Game,
  GameSnapshot,
  GameStatus,
} from '../../domain/game/entities/game';
import { gameEndedMessage } from './game-event.mapper';
import { userGamesOf } from '@chess/game-protocol';
import type { UserGameView } from '@chess/game-protocol';
import {
  inviteView,
  lobbyView,
  userGameView,
} from '../../game/game-view.mapper';

const SAVE_GAME = `
local current = redis.call('HGET', KEYS[1], 'version') or '0'
if current ~= ARGV[1] then return 0 end
local version = tonumber(ARGV[1]) + 1
local status = ARGV[3]
local id = ARGV[4]
local finished = status == 'ended' or status == 'cancelled'
local private = ARGV[11] == '1'
redis.call('HSET', KEYS[1], 'data', ARGV[2], 'version', version)
if status == 'lobby' and not private then
  redis.call('ZADD', KEYS[3], ARGV[6], id)
  redis.call('HSET', KEYS[6], id, ARGV[9])
else
  redis.call('ZREM', KEYS[3], id)
  redis.call('HDEL', KEYS[6], id)
end
if status == 'active' then
  redis.call('SADD', KEYS[4], id)
  redis.call('ZADD', KEYS[5], ARGV[5], id)
  if not private then redis.call('HSET', KEYS[7], id, ARGV[9]) end
else
  redis.call('SREM', KEYS[4], id)
  redis.call('ZREM', KEYS[5], id)
  redis.call('HDEL', KEYS[7], id)
end
if private then
  if status == 'lobby' then
    redis.call('EXPIRE', KEYS[1], ARGV[13])
    if ARGV[12] ~= '' then redis.call('SET', KEYS[8], ARGV[12], 'EX', ARGV[13]) end
  else
    redis.call('PERSIST', KEYS[1])
    redis.call('DEL', KEYS[8])
  end
end
local players = (#KEYS - 8) / 2
for i = 1, players do
  local last, all = KEYS[8 + i], KEYS[8 + players + i]
  if finished then
    if redis.call('HGET', last, 'gameId') == id then redis.call('DEL', last) end
    redis.call('HDEL', all, id)
  else
    redis.call('HSET', last, 'gameId', id, 'status', status, 'opponentId', ARGV[13 + i])
    redis.call('HSET', all, id, ARGV[13 + players + i])
    if private and status == 'lobby' then
      redis.call('HEXPIRE', last, ARGV[13], 'FIELDS', 1, 'gameId')
      redis.call('HEXPIRE', all, ARGV[13], 'FIELDS', 1, id)
    end
  end
end
if finished then redis.call('EXPIRE', KEYS[1], ARGV[8]) end
if ARGV[7] ~= '' then
  redis.call('XADD', KEYS[2], 'MAXLEN', '~', ARGV[10], 'ACKED', '*', 'message', ARGV[7])
end
return version
`;

const FINISHED_GAME_TTL_SECONDS = 600;
// Nothing else removes an invite whose creator never comes back.
export const PRIVATE_LOBBY_TTL_SECONDS = 24 * 60 * 60;
export const EVENTS_MAXLEN = 100000;
const MAX_ATTEMPTS = 10;
const BACKOFF_MS = 5;

type SaveGameCommand = {
  chessSaveGame(numKeys: number, ...args: (string | number)[]): Promise<number>;
};

export type Loaded = { game: Game; version: number };

export type Updated<T> = {
  game: Game;
  result: T;
  previousStatus: GameStatus;
};

@Injectable()
export class GameRepository {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    this.redis.defineCommand('chessSaveGame', { lua: SAVE_GAME });
  }

  public nextId(): Promise<number> {
    return this.redis.incr(RedisKeys.gameSeq);
  }

  public async load(id: number): Promise<Loaded | null> {
    const [data, version] = await this.redis.hmget(
      RedisKeys.game(id),
      'data',
      'version',
    );
    if (!data) return null;
    return {
      game: Game.fromSnapshot(JSON.parse(data) as GameSnapshot),
      version: Number(version),
    };
  }

  public async get(id: number): Promise<Game | null> {
    return (await this.load(id))?.game ?? null;
  }

  public async create(game: Game): Promise<void> {
    const saved = await this.save(game, 0, null);
    if (!saved) throw new ConflictException('Game already exists');
  }

  // mutate runs again on a version conflict: no side effects inside it.
  public async update<T>(
    id: number,
    mutate: (game: Game) => T,
  ): Promise<Updated<T>> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const loaded = await this.load(id);
      if (!loaded) throw new NotFoundException('Game not found');
      const { game, version } = loaded;
      const previousStatus = game.status;

      const result = mutate(game);

      const event =
        previousStatus === 'active' && game.status === 'ended'
          ? gameEndedMessage(game)
          : null;
      if (await this.save(game, version, event)) {
        return { game, result, previousStatus };
      }
      const delay = Math.random() * BACKOFF_MS * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    throw new ConflictException('Game was changed concurrently, try again');
  }

  public async findUserGames(userId: number): Promise<UserGameView[]> {
    const [entries, old] = await Promise.all([
      this.redis.hvals(RedisKeys.userGames(userId)),
      this.redis.hgetall(RedisKeys.userView(userId)),
    ]);
    return userGamesOf(entries, old);
  }

  public lobbyIds(): Promise<string[]> {
    return this.redis.zrange(RedisKeys.lobby, 0, -1);
  }

  public async reproject(id: number): Promise<boolean> {
    const loaded = await this.load(id);
    if (!loaded || loaded.game.isFinished) return false;
    return this.save(loaded.game, loaded.version, null);
  }

  public activeIds(): Promise<string[]> {
    return this.redis.smembers(RedisKeys.active);
  }

  public async dueDeadlines(now: number, limit = 100): Promise<number[]> {
    const ids = await this.redis.zrangebyscore(
      RedisKeys.deadlines,
      '-inf',
      now,
      'LIMIT',
      0,
      limit,
    );
    return ids.map(Number);
  }

  public async loadMany(ids: (string | number)[]): Promise<Game[]> {
    if (ids.length === 0) return [];
    const pipeline = this.redis.pipeline();
    for (const id of ids) pipeline.hget(RedisKeys.game(id), 'data');
    const results = await pipeline.exec();
    return results
      .map(([, data]) => data as string | null)
      .filter((data): data is string => !!data)
      .map((data) => Game.fromSnapshot(JSON.parse(data) as GameSnapshot));
  }

  public async counts(): Promise<{ active: number; lobby: number }> {
    const [active, lobby] = await Promise.all([
      this.redis.scard(RedisKeys.active),
      this.redis.zcard(RedisKeys.lobby),
    ]);
    return { active, lobby };
  }

  private async save(
    game: Game,
    expectedVersion: number,
    event: IntegrationEvent | null,
  ): Promise<boolean> {
    const keys = [
      RedisKeys.game(game.id),
      RedisKeys.events,
      RedisKeys.lobby,
      RedisKeys.active,
      RedisKeys.deadlines,
      RedisKeys.lobbyView,
      RedisKeys.liveView,
      RedisKeys.inviteView(game.id),
      ...game.players.map((pl) => RedisKeys.userView(pl.userId)),
      ...game.players.map((pl) => RedisKeys.userGames(pl.userId)),
    ];
    const args = [
      expectedVersion,
      JSON.stringify(game.toSnapshot()),
      game.status,
      game.id,
      game.deadline() ?? '',
      game.createdAt,
      event ? JSON.stringify(event) : '',
      FINISHED_GAME_TTL_SECONDS,
      game.isFinished ? '' : JSON.stringify(lobbyView(game)),
      EVENTS_MAXLEN,
      game.config.private ? 1 : 0,
      game.inviteKey ? JSON.stringify(inviteView(game)) : '',
      PRIVATE_LOBBY_TTL_SECONDS,
      ...game.players.map((pl) => game.opponentOf(pl.userId)?.userId ?? ''),
      ...game.players.map((pl) =>
        JSON.stringify(userGameView(game, pl.userId)),
      ),
    ];
    const version = await (
      this.redis as unknown as SaveGameCommand
    ).chessSaveGame(keys.length, ...keys, ...args);
    return version !== 0;
  }
}
