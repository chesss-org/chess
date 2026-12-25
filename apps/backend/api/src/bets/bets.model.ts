import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../infrastructure/prisma/prisma.service';

// Deletes the held bets and pays them back in one statement, so a repeat returns nothing.
export const returnBets = (prisma: PrismaService, gameId: number) =>
  prisma.$executeRaw`
    WITH held AS (
      DELETE FROM "HeldBet" WHERE "gameId" = ${gameId}
      RETURNING "userId", "amount"
    )
    UPDATE "User" SET "balance" = "balance" + held."amount"
    FROM held WHERE "User"."id" = held."userId"`;

@Injectable()
export class BetsModel {
  constructor(private readonly prisma: PrismaService) {}

  // Takes the bet from every player, or from nobody.
  public async hold(
    gameId: number,
    userIds: number[],
    amount: number,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.heldBet.createMany({
          data: userIds.map((userId) => ({ gameId, userId, amount })),
        });
        const { count } = await tx.user.updateMany({
          where: { id: { in: userIds }, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (count < userIds.length) {
          throw new ConflictException('A player cannot cover the bet');
        }
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Someone is already joining this game');
      }
      throw e;
    }
  }

  public held(): Promise<{ gameId: number; userId: number }[]> {
    return this.prisma.heldBet.findMany({
      select: { gameId: true, userId: true },
    });
  }

  public async release(gameId: number): Promise<void> {
    await returnBets(this.prisma, gameId);
  }
}
