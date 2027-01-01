import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { GatewayModule } from './gateway/gateway.module';
import { PaymentsModule } from './payments/payments.module';
import { UserModule } from './user/user.module';
import { MailService } from './infrastructure/mail/mail.service';
import { LoggerModule } from '@chess/backend-kit/logger';
import { CacheModule } from '@nestjs/cache-manager';
import KeyvRedis from '@keyv/redis';
import { TelemetryModule } from '@chess/backend-kit/telemetry';
import { MessagingModule } from '@chess/backend-kit/messaging';
import { RedisModule } from '@chess/backend-kit/redis';
import { GameHistoryModule } from './game-history/game-history.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { HealthModule } from '@chess/backend-kit/health';
import { DatabaseProbe } from './health/database.probe';
import { PrismaService } from './infrastructure/prisma/prisma.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    CacheModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        stores: [new KeyvRedis(configService.get<string>('REDIS_URL'))],
      }),
      isGlobal: true,
      inject: [ConfigService],
    }),
    LoggerModule,
    TelemetryModule,
    RedisModule,
    MessagingModule,
    HealthModule.forRoot({
      probes: [DatabaseProbe],
      providers: [PrismaService],
    }),
    AuthModule,
    GatewayModule,
    PaymentsModule,
    UserModule,
    GameHistoryModule,
    LeaderboardModule,
    TournamentsModule,
  ],
  controllers: [],
  providers: [MailService],
})
export class AppModule {}
