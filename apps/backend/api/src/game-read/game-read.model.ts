import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import type { LobbyView, UserView } from '@chess/game-protocol';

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

  public async userGame(userId: number): Promise<UserView | null> {
    const view = await this.redis.hgetall(RedisKeys.userView(userId));
    if (!view.gameId) return null;
    return {
      gameId: Number(view.gameId),
      status: view.status as UserView['status'],
      opponentId: view.opponentId ? Number(view.opponentId) : null,
    };
  }
}
