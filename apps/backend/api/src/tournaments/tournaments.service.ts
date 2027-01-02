import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  TournamentResponse,
  TournamentsResponse,
  TournamentStatus,
  TournamentSummary,
} from '@chess/contract';
import type { CreateTournamentDto } from './dto';
import { TournamentsModel } from './tournaments.model';
import type { ListedTournament } from './tournaments.model';
import { WaitingModel } from './waiting.model';

// Keeps the standings small enough to send whole.
export const MAX_PLAYERS = 256;
const MINUTE_MS = 60_000;

type Period = { startsAt: Date; endsAt: Date };

const statusOf = ({ startsAt, endsAt }: Period, now: Date): TournamentStatus =>
  now < startsAt ? 'upcoming' : now < endsAt ? 'running' : 'finished';

const summary = (
  tournament: ListedTournament,
  now: Date,
): TournamentSummary => ({
  id: tournament.id,
  host: tournament.host.name,
  time: tournament.time,
  timeIncrement: tournament.timeIncrement,
  startsAt: tournament.startsAt.toISOString(),
  endsAt: tournament.endsAt.toISOString(),
  status: statusOf(tournament, now),
  players: tournament._count.players,
});

@Injectable()
export class TournamentsService {
  constructor(
    private readonly model: TournamentsModel,
    private readonly waiting: WaitingModel,
  ) {}

  public async list(): Promise<TournamentsResponse> {
    const now = new Date();
    const tournaments = await this.model.list(now);
    return { tournaments: tournaments.map((t) => summary(t, now)) };
  }

  public async get(id: number): Promise<TournamentResponse> {
    const tournament = await this.find(id);
    const standings = await this.model.standings(id);
    return {
      ...summary(tournament, new Date()),
      standings: standings.map(
        ({ userId, user, score, wins, games, matchId }) => ({
          userId,
          name: user.name,
          score,
          wins,
          games,
          playing: matchId !== null,
        }),
      ),
    };
  }

  public async create(
    hostId: number,
    { time, timeIncrement, startsInMinutes, minutes }: CreateTournamentDto,
  ): Promise<TournamentResponse> {
    const now = new Date();
    if (await this.model.hasOpen(hostId, now)) {
      throw new ConflictException('Your last tournament is not over yet');
    }
    const startsAt = new Date(now.getTime() + startsInMinutes * MINUTE_MS);
    const endsAt = new Date(startsAt.getTime() + minutes * MINUTE_MS);
    const { id } = await this.model.create({
      hostId,
      time,
      timeIncrement,
      startsAt,
      endsAt,
    });
    return this.get(id);
  }

  public async join(id: number, userId: number): Promise<TournamentResponse> {
    const tournament = await this.find(id);
    if (statusOf(tournament, new Date()) === 'finished') {
      throw new ConflictException('The tournament is over');
    }
    if (tournament._count.players >= MAX_PLAYERS) {
      throw new ConflictException('The tournament is full');
    }
    await this.model.addPlayer(id, userId);
    return this.get(id);
  }

  public wait(tournamentId: number, userId: number): Promise<void> {
    return this.waiting.add(tournamentId, userId);
  }

  private async find(id: number): Promise<ListedTournament> {
    const tournament = await this.model.find(id);
    if (!tournament) throw new NotFoundException('Tournament not found');
    return tournament;
  }
}
