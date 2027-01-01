import { Injectable } from '@nestjs/common';
import type { LeaderboardResponse } from '@chess/contract';
import { LeaderboardModel } from './leaderboard.model';

@Injectable()
export class LeaderboardService {
  constructor(private readonly model: LeaderboardModel) {}

  public async top(): Promise<LeaderboardResponse> {
    return { players: await this.model.top() };
  }
}
