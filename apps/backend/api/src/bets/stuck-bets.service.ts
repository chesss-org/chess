import {
  Injectable,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { LoggerService } from '@chess/backend-kit/logger';
import { GameReadModel } from '../game-read';
import { UserCache } from '../user';
import { BetsModel } from './bets.model';

const SWEEP_MS = 60_000;

// Returns bets that no game will settle: core died during a join, or Redis lost the game.
@Injectable()
export class StuckBetsService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private timer: NodeJS.Timeout;
  private suspects = new Set<number>();

  constructor(
    private readonly bets: BetsModel,
    private readonly views: GameReadModel,
    private readonly users: UserCache,
    private readonly logger: LoggerService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep(), SWEEP_MS);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  // Releases only on the second sweep without a running game: on the first one
  // the join may be in flight, or the ended game may not be settled yet.
  public async sweep(): Promise<void> {
    try {
      const held = await this.bets.held();
      const running = await this.views.runningGames(held.map((b) => b.gameId));
      const orphans = held.filter((b) => !running.has(b.gameId));
      const stuck = orphans.filter((b) => this.suspects.has(b.gameId));
      this.suspects = new Set(orphans.map((b) => b.gameId));

      for (const gameId of new Set(stuck.map((b) => b.gameId))) {
        await this.bets.release(gameId);
        this.logger.warn(
          `Returned stuck bets of game ${gameId}`,
          StuckBetsService.name,
        );
      }
      if (stuck.length > 0) {
        await this.users.invalidate(...stuck.map((b) => b.userId));
      }
    } catch (err) {
      this.logger.error(
        `Stuck bets sweep failed: ${(err as Error).message}`,
        (err as Error).stack,
        StuckBetsService.name,
      );
    }
  }
}
