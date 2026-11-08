import {
  Controller,
  Get,
  Inject,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { REDIS } from '../infrastructure/redis';
import { probe } from '../infrastructure/health';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  @Get('live')
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<Record<string, string>> {
    const [redis, database] = await Promise.all([
      probe(this.redis.ping()),
      this.prisma ? probe(this.prisma.$queryRaw`SELECT 1`) : undefined,
    ]);
    const checks: Record<string, string> = { redis };
    if (database) checks.database = database;
    if (Object.values(checks).includes('down')) {
      throw new ServiceUnavailableException(checks);
    }
    return checks;
  }
}
