import { Injectable } from '@nestjs/common';
import type { Tournament, TournamentPlayer } from '@prisma/client';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import type { Candidate } from './pairing.model';

const OPEN_SHOWN = 50;
const FINISHED_SHOWN = 10;
const WIN = 2;
const DRAW = 1;

const LISTED = {
  host: { select: { name: true } },
  _count: { select: { players: true } },
} as const;

export type ListedTournament = Tournament & {
  host: { name: string };
  _count: { players: number };
};
export type Standing = TournamentPlayer & { user: { name: string } };

@Injectable()
export class TournamentsModel {
  constructor(private readonly prisma: PrismaService) {}

  public async list(now: Date): Promise<ListedTournament[]> {
    const [open, finished] = await Promise.all([
      this.prisma.tournament.findMany({
        where: { endsAt: { gt: now } },
        include: LISTED,
        orderBy: { startsAt: 'asc' },
        take: OPEN_SHOWN,
      }),
      this.prisma.tournament.findMany({
        where: { endsAt: { lte: now } },
        include: LISTED,
        orderBy: { endsAt: 'desc' },
        take: FINISHED_SHOWN,
      }),
    ]);
    return [...open, ...finished];
  }

  public find(id: number): Promise<ListedTournament | null> {
    return this.prisma.tournament.findUnique({
      where: { id },
      include: LISTED,
    });
  }

  public standings(tournamentId: number): Promise<Standing[]> {
    return this.prisma.tournamentPlayer.findMany({
      where: { tournamentId },
      include: { user: { select: { name: true } } },
      orderBy: [
        { score: 'desc' },
        { wins: 'desc' },
        { games: 'asc' },
        { userId: 'asc' },
      ],
    });
  }

  public async hasOpen(hostId: number, now: Date): Promise<boolean> {
    const open = await this.prisma.tournament.count({
      where: { hostId, endsAt: { gt: now } },
    });
    return open > 0;
  }

  // The host plays too.
  public async create(
    tournament: Omit<Tournament, 'id'>,
  ): Promise<{ id: number }> {
    return this.prisma.tournament.create({
      data: {
        ...tournament,
        players: { create: { userId: tournament.hostId } },
      },
      select: { id: true },
    });
  }

  public async addPlayer(tournamentId: number, userId: number): Promise<void> {
    await this.prisma.tournamentPlayer.createMany({
      data: { tournamentId, userId },
      skipDuplicates: true,
    });
  }

  public running(now: Date): Promise<Tournament[]> {
    return this.prisma.tournament.findMany({
      where: { startsAt: { lte: now }, endsAt: { gt: now } },
    });
  }

  // From the highest score, so that neighbours play equally well.
  public async freePlayers(
    tournamentId: number,
    userIds: number[],
  ): Promise<Candidate[]> {
    const players = await this.prisma.tournamentPlayer.findMany({
      where: { tournamentId, userId: { in: userIds }, matchId: null },
      include: { user: { select: { name: true } } },
      orderBy: [{ score: 'desc' }, { userId: 'asc' }],
    });
    return players.map(({ user, ...player }) => ({ ...player, ...user }));
  }

  public async hasRunningGame(tournamentId: number): Promise<boolean> {
    const playing = await this.prisma.tournamentPlayer.count({
      where: { tournamentId, matchId: { not: null } },
    });
    return playing > 0;
  }

  // Takes both players, or neither if another process was faster.
  public async claim(
    tournamentId: number,
    userIds: number[],
    matchId: string,
  ): Promise<boolean> {
    const claimed = await this.prisma.$executeRaw`
      WITH free AS (
        SELECT "userId" FROM "TournamentPlayer"
        WHERE "tournamentId" = ${tournamentId}
          AND "userId" = ANY(${userIds})
          AND "matchId" IS NULL
        ORDER BY "userId"
        FOR UPDATE
      )
      UPDATE "TournamentPlayer" SET "matchId" = ${matchId}::uuid
      WHERE "tournamentId" = ${tournamentId}
        AND "userId" IN (SELECT "userId" FROM free)
        AND (SELECT count(*) FROM free) = ${userIds.length}`;
    return claimed > 0;
  }

  // matchId is cleared with the score, so a repeated event changes nothing.
  public async score({
    tournamentId,
    matchId,
    isDraw,
    players,
  }: GameEndedEvent): Promise<void> {
    const [first, second] = players;
    await this.prisma.$transaction(
      players.map(({ userId, side, isWinner }) =>
        this.prisma.tournamentPlayer.updateMany({
          where: { tournamentId, userId, matchId },
          data: {
            matchId: null,
            score: { increment: isDraw ? DRAW : isWinner ? WIN : 0 },
            wins: { increment: isWinner ? 1 : 0 },
            games: { increment: 1 },
            whites: { increment: side === 'w' ? 1 : 0 },
            lastOpponentId:
              userId === first.userId ? second.userId : first.userId,
          },
        }),
      ),
    );
  }

  public playing(): Promise<
    Pick<TournamentPlayer, 'tournamentId' | 'userId' | 'matchId'>[]
  > {
    return this.prisma.tournamentPlayer.findMany({
      where: { matchId: { not: null } },
      select: { tournamentId: true, userId: true, matchId: true },
    });
  }

  public async free(matchIds: string[]): Promise<void> {
    await this.prisma.tournamentPlayer.updateMany({
      where: { matchId: { in: matchIds } },
      data: { matchId: null },
    });
  }
}
