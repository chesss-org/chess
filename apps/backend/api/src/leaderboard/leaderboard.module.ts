import { Module } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardModel } from './leaderboard.model';
import { LeaderboardService } from './leaderboard.service';

@Module({
  controllers: [LeaderboardController],
  providers: [LeaderboardModel, LeaderboardService, PrismaService],
})
export class LeaderboardModule {}
