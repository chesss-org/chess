import { Module } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { GameGateway } from './game.gateway';
import { ConnectionPatchProvider } from './connection.provider';
import { ClientStore } from './client.store';
import { BalanceModel } from './balance.model';
import { GatewayMetrics } from './gateway.metrics';
import { SocketNotifier } from './socket.notifier';
import { GameClient } from './game.client';
import { GameReadModule } from '../game-read';
import { GameSvcClientModule } from './game-svc.client.module';
import { LiveStatsService } from './live-stats.service';
import { OnlineModel } from './online.model';
import { JoinService } from './join.service';
import { BetsModule } from '../bets';
import { UserModule } from '../user';

@Module({
  imports: [GameReadModule, GameSvcClientModule, BetsModule, UserModule],
  providers: [
    GameGateway,
    ConnectionPatchProvider,
    ClientStore,
    BalanceModel,
    PrismaService,
    GatewayMetrics,
    SocketNotifier,
    GameClient,
    JoinService,
    LiveStatsService,
    OnlineModel,
  ],
  exports: [GameClient, ClientStore],
})
export class GatewayModule {}
