import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import { returnBets } from '../bets';
import { isRated, ratingChange } from './rating.model';

export type SaveResult = 'saved' | 'duplicate';

@Injectable()
export class GameHistoryModel {
  constructor(private readonly prisma: PrismaService) {}

  public async save(event: GameEndedEvent): Promise<SaveResult> {
    const { config, isDraw } = event;
    const ratingChanges = await this.ratingChanges(event);
    const players = event.players.map((pl) => ({
      userId: pl.userId,
      side: pl.side,
      isWinner: !isDraw && pl.isWinner,
      balanceChange: isDraw ? 0 : pl.isWinner ? config.bet : -config.bet,
      ratingChange: ratingChanges?.get(pl.userId),
    }));

    const ops: Prisma.PrismaPromise<unknown>[] = [
      returnBets(this.prisma, event.gameId),
      this.prisma.game.create({
        data: {
          matchId: event.matchId,
          isDraw,
          maxTime: config.time,
          timeIncrement: config.timeIncrement,
          sideSelecting: config.side,
          moves: event.moves as Prisma.JsonArray,
          bet: config.bet,
          players: { create: players },
        },
      }),
      ...players.map((pl) =>
        this.prisma.user.update({
          where: { id: pl.userId },
          data: {
            ...(!isDraw &&
              (pl.isWinner
                ? { winningBalance: { increment: config.bet } }
                : { balance: { decrement: config.bet } })),
            ...(ratingChanges && {
              rating: { increment: pl.ratingChange },
              ratedGames: { increment: 1 },
            }),
          },
        }),
      ),
    ];

    try {
      await this.prisma.$transaction(ops, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
      return 'saved';
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        return 'duplicate';
      }
      throw e;
    }
  }

  // Null for an unrated game. The change is computed from the ratings just before the save,
  // and the save only increments, so two games that end together both count.
  private async ratingChanges({
    players,
    moves,
    isDraw,
  }: GameEndedEvent): Promise<Map<number, number> | null> {
    if (!isRated(moves)) return null;
    const [first, second] = players;
    const users = await this.prisma.user.findMany({
      select: { id: true, rating: true },
      where: { id: { in: [first.userId, second.userId] } },
    });
    const ratingOf = new Map(users.map(({ id, rating }) => [id, rating]));
    const change = ratingChange(
      ratingOf.get(first.userId),
      ratingOf.get(second.userId),
      isDraw ? 0.5 : first.isWinner ? 1 : 0,
    );
    return new Map([
      [first.userId, change],
      [second.userId, -change],
    ]);
  }
}
