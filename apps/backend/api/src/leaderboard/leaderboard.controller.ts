import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import type { LeaderboardResponse } from '@chess/contract';
import { LeaderboardService } from './leaderboard.service';

@UseInterceptors(CacheInterceptor)
@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly service: LeaderboardService) {}

  // A fixed key: by default the query string is part of it, so anyone could skip the cache.
  @Get('')
  @CacheKey('leaderboard')
  @CacheTTL(60_000)
  top(): Promise<LeaderboardResponse> {
    return this.service.top();
  }
}
