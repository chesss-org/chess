import { CacheInterceptor } from '@nestjs/cache-manager';
import { ExecutionContext, Injectable } from '@nestjs/common';
import { UserCache } from '../user.cache';

@Injectable()
export class UserCacheInterceptor extends CacheInterceptor {
  trackBy(context: ExecutionContext): string | undefined {
    const req = context.switchToHttp().getRequest();
    const path = req.route?.path;
    if (req.method !== 'GET' || !UserCache.paths.includes(path)) return;
    return UserCache.key(path, req.user.id);
  }
}
