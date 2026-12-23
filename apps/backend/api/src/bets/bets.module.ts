import { Module } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { GameReadModule } from '../game-read';
import { UserModule } from '../user';
import { BetsModel } from './bets.model';
import { StuckBetsService } from './stuck-bets.service';

@Module({
  imports: [GameReadModule, UserModule],
  providers: [BetsModel, PrismaService, StuckBetsService],
  exports: [BetsModel],
})
export class BetsModule {}
