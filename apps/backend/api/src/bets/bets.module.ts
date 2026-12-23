import { Module } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { BetsModel } from './bets.model';

@Module({
  providers: [BetsModel, PrismaService],
  exports: [BetsModel],
})
export class BetsModule {}
