import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from '@chess/backend-kit/logger';
import { TelemetryModule } from '@chess/backend-kit/telemetry';
import { RedisModule } from '@chess/backend-kit/redis';
import { HealthModule } from '@chess/backend-kit/health';
import { GameService } from '../game/game.service';
import { GameRepository } from '../infrastructure/game/game.repository';
import { GameClock } from '../infrastructure/game/game-clock.service';
import { GameMetrics } from '../infrastructure/game/game.metrics';
import { GamePublisher } from '../game/game.publisher';
import { GameAdapter } from '../game/game.adapter';
import { SocketEventPublisher } from './socket.publisher';
import { socketEmitterProvider } from './socket-emitter.provider';
import { GameCommandHandler } from '../game/game.command';
import { GameGrpcController } from './game.grpc.controller';
import { GrpcHealthController } from './grpc.health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule,
    TelemetryModule,
    RedisModule,
    HealthModule.forRoot(),
  ],
  controllers: [GameGrpcController, GrpcHealthController],
  providers: [
    GameService,
    GameRepository,
    GameClock,
    GameMetrics,
    GameCommandHandler,
    socketEmitterProvider,
    { provide: GamePublisher, useClass: SocketEventPublisher },
    { provide: 'GameAdapterI', useClass: GameAdapter },
  ],
})
export class GameServiceModule {}
