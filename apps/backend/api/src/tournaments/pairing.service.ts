import { randomUUID } from 'node:crypto';
import {
  Injectable,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import type { Tournament } from '@prisma/client';
import { LoggerService } from '@chess/backend-kit/logger';
import { GameReadModel } from '../game-read';
import { GameClient } from '../gateway';
import { pairUp } from './pairing.model';
import type { Candidate } from './pairing.model';
import { TournamentsModel } from './tournaments.model';
import { WaitingModel } from './waiting.model';

const PAIR_MS = 3000;
const SWEEP_MS = 60_000;

// Starts the games of running tournaments.
@Injectable()
export class PairingService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private timers: NodeJS.Timeout[] = [];
  private pairing = false;
  private suspects = new Set<string>();

  constructor(
    private readonly model: TournamentsModel,
    private readonly waiting: WaitingModel,
    private readonly games: GameClient,
    private readonly views: GameReadModel,
    private readonly logger: LoggerService,
  ) {}

  onApplicationBootstrap(): void {
    this.timers = [
      setInterval(() => void this.tick(), PAIR_MS),
      setInterval(() => void this.sweep(), SWEEP_MS),
    ];
  }

  onApplicationShutdown(): void {
    this.timers.forEach((timer) => clearInterval(timer));
  }

  public async tick(): Promise<void> {
    if (this.pairing) return;
    this.pairing = true;
    try {
      for (const tournament of await this.model.running(new Date())) {
        // A bit shorter than the interval, so the next tick finds it free.
        if (await this.waiting.lock(tournament.id, PAIR_MS - 500)) {
          await this.pair(tournament);
        }
      }
    } catch (err) {
      this.fail('Pairing', err);
    } finally {
      this.pairing = false;
    }
  }

  // Frees players whose game never started or was lost. Only on the second sweep:
  // on the first one the game may be starting, or its result may be on the way.
  public async sweep(): Promise<void> {
    try {
      const playing = await this.model.playing();
      const running = await Promise.all(
        playing.map(async ({ userId, tournamentId }) => {
          const games = await this.views.userGames(userId);
          return games.some((game) => game.tournamentId === tournamentId);
        }),
      );
      const lost = playing
        .filter((_, i) => !running[i])
        .map(({ matchId }) => matchId);
      const stuck = lost.filter((matchId) => this.suspects.has(matchId));
      this.suspects = new Set(lost);
      if (stuck.length > 0) await this.model.free(stuck);
    } catch (err) {
      this.fail('Tournament sweep', err);
    }
  }

  private async pair(tournament: Tournament): Promise<void> {
    const ids = await this.waiting.players(tournament.id);
    if (ids.length < 2) return;
    const players = await this.model.freePlayers(tournament.id, ids);
    // While others play, a new opponent comes soon.
    const allowRematch = !(await this.model.hasRunningGame(tournament.id));
    for (const pair of pairUp(players, allowRematch)) {
      await this.start(tournament, pair);
    }
  }

  // If the game service does not answer, the players stay claimed until the sweep:
  // the game may have started anyway.
  private async start(
    { id, time, timeIncrement }: Tournament,
    players: [Candidate, Candidate],
  ): Promise<void> {
    const matchId = randomUUID();
    const userIds = players.map(({ userId }) => userId);
    if (!(await this.model.claim(id, userIds, matchId))) return;
    await this.games.startGame({
      players: players.map(({ userId, name }) => ({
        userId,
        name,
        authorized: true,
      })),
      config: { side: 'w', time, timeIncrement, bet: 0 },
      matchId,
      tournamentId: id,
    });
  }

  private fail(what: string, err: unknown): void {
    this.logger.error(
      `${what} failed: ${(err as Error).message}`,
      (err as Error).stack,
      PairingService.name,
    );
  }
}
