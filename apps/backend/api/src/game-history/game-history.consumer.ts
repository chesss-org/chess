import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { EventStream, EventType } from '@chess/backend-kit/messaging';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import { LoggerService } from '@chess/backend-kit/logger';
import { annotateActiveSpan } from '@chess/backend-kit/telemetry';
import { GameHistoryModel } from './game-history.model';
import { UserCache } from '../user';

export const HISTORY_GROUP = 'history';

@Injectable()
export class GameHistoryConsumer implements OnApplicationBootstrap {
  constructor(
    private readonly events: EventStream,
    private readonly model: GameHistoryModel,
    private readonly logger: LoggerService,
    private readonly users: UserCache,
  ) {}

  onApplicationBootstrap(): void {
    this.events.subscribe<GameEndedEvent>(
      HISTORY_GROUP,
      EventType.GameEnded,
      (event) => this.handleGameEnded(event),
    );
  }

  public async handleGameEnded(event: GameEndedEvent): Promise<void> {
    annotateActiveSpan({
      'chess.match.id': event.matchId,
      'chess.game.end_reason': event.reason,
    });
    if (!event.players.every((pl) => pl.authorized)) return;

    const result = await this.model.save(event);
    await this.users.invalidate(...event.players.map((pl) => pl.userId));
    if (result === 'duplicate') {
      this.logger.warn(
        `Match ${event.matchId} already saved, skipping redelivery`,
        GameHistoryConsumer.name,
      );
    }
  }
}
