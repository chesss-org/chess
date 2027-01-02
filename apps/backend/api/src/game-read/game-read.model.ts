import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import { userGamesOf } from '@chess/game-protocol';
import type { InviteView, LobbyView, UserGameView } from '@chess/game-protocol';

@Injectable()
export class GameReadModel {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  public async lobby(): Promise<LobbyView[]> {
    const entries = await this.redis.hvals(RedisKeys.lobbyView);
    return entries
      .map((entry) => JSON.parse(entry) as LobbyView)
      .sort((a, b) => a.id - b.id);
  }

  public async lobbyGame(gameId: number): Promise<LobbyView | null> {
    const entry = await this.redis.hget(RedisKeys.lobbyView, String(gameId));
    return entry ? (JSON.parse(entry) as LobbyView) : null;
  }

  public async invite(gameId: number): Promise<InviteView | null> {
    const entry = await this.redis.get(RedisKeys.inviteView(gameId));
    return entry ? (JSON.parse(entry) as InviteView) : null;
  }

  // The subset of the given games that is being played now.
  public async runningGames(gameIds: number[]): Promise<Set<number>> {
    if (gameIds.length === 0) return new Set();
    const active = await this.redis.smismember(RedisKeys.active, gameIds);
    return new Set(gameIds.filter((_, i) => active[i] === 1));
  }

  // Keeps the games that are already shown while they run, so the list does not jump.
  public async liveGames(
    shown: number[],
    limit: number,
  ): Promise<{ games: number; featured: LobbyView[] }> {
    const [games, kept, random] = await Promise.all([
      this.redis.scard(RedisKeys.active),
      shown.length > 0
        ? this.redis.hmget(RedisKeys.liveView, ...shown.map(String))
        : [],
      this.redis.hrandfield(RedisKeys.liveView, limit, 'WITHVALUES'),
    ]);
    const picked = (random as string[]).filter((_, i) => i % 2 === 1);
    const byId = new Map(
      [...kept, ...picked]
        .filter((entry) => entry !== null)
        .map((entry) => JSON.parse(entry) as LobbyView)
        .map((game) => [game.id, game]),
    );
    const running = await this.runningGames([...byId.keys()]);
    const featured = [...byId.values()]
      .filter((game) => running.has(game.id))
      .slice(0, limit);
    return { games, featured };
  }

  // The listed and running games of a player.
  public async userGames(userId: number): Promise<UserGameView[]> {
    const [entries, old] = await Promise.all([
      this.redis.hvals(RedisKeys.userGames(userId)),
      this.redis.hgetall(RedisKeys.userView(userId)),
    ]);
    return userGamesOf(entries, old);
  }
}
