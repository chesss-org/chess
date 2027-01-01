import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';

const STALE_MS = 15000;

type Report = { players: number; at: number };

// How many players are connected to all core processes. Each process owns one field of a Redis hash.
@Injectable()
export class OnlineModel {
  private readonly id = randomUUID();

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  public async report(players: number, now = Date.now()): Promise<number> {
    const report: Report = { players, at: now };
    await this.redis.hset(RedisKeys.online, this.id, JSON.stringify(report));
    const reports = Object.entries(
      await this.redis.hgetall(RedisKeys.online),
    ).map(([id, data]) => ({ id, ...(JSON.parse(data) as Report) }));

    // A process that crashed leaves its field behind.
    const stale = reports.filter(({ at }) => now - at > STALE_MS);
    if (stale.length > 0) {
      await this.redis.hdel(RedisKeys.online, ...stale.map(({ id }) => id));
    }
    return reports
      .filter((entry) => !stale.includes(entry))
      .reduce((sum, entry) => sum + entry.players, 0);
  }

  public async remove(): Promise<void> {
    await this.redis.hdel(RedisKeys.online, this.id);
  }
}
