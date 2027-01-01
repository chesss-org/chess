import { LeaderboardModel } from '../../src/leaderboard/leaderboard.model';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { createUser } from '../user/utils';

describe('LeaderboardModel (integration)', () => {
  it('should list rated players from the best, without newcomers', async () => {
    const prisma = new PrismaService();
    const [second, first, newcomer] = [
      await createUser(prisma, 0),
      await createUser(prisma, 0),
      await createUser(prisma, 0),
    ];
    const rate = (id: number, rating: number, ratedGames: number) =>
      prisma.user.update({ where: { id }, data: { rating, ratedGames } });
    await rate(second.id, 9000, 3);
    await rate(first.id, 9001, 2);
    await rate(newcomer.id, 9002, 0);

    const top = await new LeaderboardModel(prisma).top();

    expect(top.slice(0, 2)).toStrictEqual([
      { userId: first.id, name: first.name, rating: 9001, games: 2 },
      { userId: second.id, name: second.name, rating: 9000, games: 3 },
    ]);
    await rate(first.id, 1200, 0);
    await rate(second.id, 1200, 0);
    await prisma.$disconnect();
  });
});
