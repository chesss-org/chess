import { Injectable } from '@nestjs/common';
import type { LeaderboardEntry } from '@chess/contract';
import { PrismaService } from '../infrastructure/prisma/prisma.service';

const SIZE = 20;

@Injectable()
export class LeaderboardModel {
  constructor(private readonly prisma: PrismaService) {}

  public async top(): Promise<LeaderboardEntry[]> {
    const users = await this.prisma.user.findMany({
      select: { id: true, name: true, rating: true, ratedGames: true },
      where: { ratedGames: { gt: 0 } },
      orderBy: [{ rating: 'desc' }, { id: 'asc' }],
      take: SIZE,
    });
    return users.map(({ id, name, rating, ratedGames }) => ({
      userId: id,
      name,
      rating,
      games: ratedGames,
    }));
  }
}
