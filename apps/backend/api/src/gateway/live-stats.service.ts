import { isDeepStrictEqual } from 'node:util';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Lobby } from '@chess/contract';
import type { LiveStats } from '@chess/contract';
import { lobbyRoom } from '@chess/game-protocol';
import type { GameNamespace } from '@chess/game-protocol';
import { LoggerService } from '@chess/backend-kit/logger';
import { GameReadModel } from '../game-read';
import { ClientStore } from './client.store';
import { OnlineModel } from './online.model';

const INTERVAL_MS = 5000;
const FEATURED_GAMES = 5;

// Each core process reads the numbers once per interval and sends them to its own lobby sockets.
// So the load on Redis grows with processes, not with players.
@Injectable()
export class LiveStatsService implements OnModuleDestroy {
  latest: LiveStats | null = null;
  private server: GameNamespace;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly views: GameReadModel,
    private readonly online: OnlineModel,
    private readonly clients: ClientStore,
    private readonly logger: LoggerService,
  ) {}

  public bind(server: GameNamespace): void {
    this.server = server;
    this.timer = setInterval(() => void this.refresh(), INTERVAL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.online.remove();
  }

  public async refresh(): Promise<void> {
    try {
      const shown = this.latest?.featured.map((game) => game.id) ?? [];
      const [online, live] = await Promise.all([
        this.online.report(this.localPlayers()),
        this.views.liveGames(shown, FEATURED_GAMES),
      ]);
      const stats = { online, ...live };
      if (isDeepStrictEqual(stats, this.latest)) return;
      this.latest = stats;
      this.server.local.to(lobbyRoom).emit(Lobby.live, stats);
    } catch (err) {
      this.logger.warn(
        `Live numbers are not refreshed: ${(err as Error).message}`,
        LiveStatsService.name,
      );
    }
  }

  // A player with several tabs counts once.
  private localPlayers(): number {
    const ids = new Set<number>();
    for (const socket of this.server.sockets.values()) {
      const client = this.clients.getClient(socket);
      if (client) ids.add(client.userId);
    }
    return ids.size;
  }
}
