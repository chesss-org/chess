import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';

@Injectable()
export class UserCache {
  static readonly paths = ['/user', '/user/games', '/user/payment/history'];

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  static key(path: string, userId: number): string {
    return `user:${userId}:${path}`;
  }

  async invalidate(...userIds: number[]): Promise<void> {
    await this.cache.mdel(
      userIds.flatMap((id) =>
        UserCache.paths.map((path) => UserCache.key(path, id)),
      ),
    );
  }
}
