import { Module } from '@nestjs/common';
import { GameReadModule } from '../game-read';
import { GatewayModule } from '../gateway';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { PairingService } from './pairing.service';
import { TournamentResultsConsumer } from './tournament-results.consumer';
import { TournamentsController } from './tournaments.controller';
import { TournamentsGateway } from './tournaments.gateway';
import { TournamentsModel } from './tournaments.model';
import { TournamentsService } from './tournaments.service';
import { WaitingModel } from './waiting.model';

@Module({
  imports: [GameReadModule, GatewayModule],
  controllers: [TournamentsController],
  providers: [
    PairingService,
    PrismaService,
    TournamentResultsConsumer,
    TournamentsGateway,
    TournamentsModel,
    TournamentsService,
    WaitingModel,
  ],
})
export class TournamentsModule {}
