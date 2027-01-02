import { CacheInterceptor } from '@nestjs/cache-manager';
import { ExecutionContext, Injectable } from '@nestjs/common';

// Without the query string in the key, so nobody can skip the cache with it.
@Injectable()
export class TournamentsCacheInterceptor extends CacheInterceptor {
  trackBy(context: ExecutionContext): string | undefined {
    const { method, params } = context.switchToHttp().getRequest();
    if (method !== 'GET') return undefined;
    return params.id ? `tournament:${Number(params.id)}` : 'tournaments';
  }
}
