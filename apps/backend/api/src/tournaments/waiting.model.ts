import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';

// An open tournament page repeats tournament:wait every 5 s.
export const WAITING_MS = 10_000;
const KEY_TTL_SECONDS = 60;

// Players who have the tournament page open and can start a game now.
@Injectable()
export class WaitingModel {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  public async add(
    tournamentId: number,
    userId: number,
    now = Date.now(),
  ): Promise<void> {
    const key = RedisKeys.tournamentWaiting(tournamentId);
    await this.redis
      .multi()
      .zadd(key, now, userId)
      .expire(key, KEY_TTL_SECONDS)
      .exec();
  }

  public async players(
    tournamentId: number,
    now = Date.now(),
  ): Promise<number[]> {
    const ids = await this.redis.zrangebyscore(
      RedisKeys.tournamentWaiting(tournamentId),
      now - WAITING_MS,
      '+inf',
    );
    return ids.map(Number);
  }

  // One core process at a time pairs a tournament. It saves work; TournamentsModel.claim keeps pairs correct.
  public async lock(tournamentId: number, ms: number): Promise<boolean> {
    const key = RedisKeys.tournamentLock(tournamentId);
    return (await this.redis.set(key, '1', 'PX', ms, 'NX')) === 'OK';
  }
}
