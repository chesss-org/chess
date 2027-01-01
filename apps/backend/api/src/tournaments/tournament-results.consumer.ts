import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { EventStream, EventType } from '@chess/backend-kit/messaging';
import type { GameEndedEvent } from '@chess/backend-kit/messaging';
import { TournamentsModel } from './tournaments.model';

export const TOURNAMENTS_GROUP = 'tournaments';

@Injectable()
export class TournamentResultsConsumer implements OnApplicationBootstrap {
  constructor(
    private readonly events: EventStream,
    private readonly model: TournamentsModel,
  ) {}

  onApplicationBootstrap(): void {
    this.events.subscribe<GameEndedEvent>(
      TOURNAMENTS_GROUP,
      EventType.GameEnded,
      async (event) => {
        if (event.tournamentId) await this.model.score(event);
      },
    );
  }
}
