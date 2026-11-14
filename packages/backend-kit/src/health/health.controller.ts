import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../redis';
import { probe } from './probe';
import { READINESS_PROBES } from './readiness.probe';
import type { ReadinessProbe } from './readiness.probe';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(READINESS_PROBES) private readonly probes: ReadinessProbe[],
  ) {}

  @Get('live')
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<Record<string, string>> {
    const [redis, ...results] = await Promise.all([
      probe(this.redis.ping()),
      ...this.probes.map((p) => probe(p.check())),
    ]);
    const checks: Record<string, string> = { redis };
    this.probes.forEach((p, i) => (checks[p.name] = results[i]));
    if (Object.values(checks).includes('down')) {
      throw new ServiceUnavailableException(checks);
    }
    return checks;
  }
}
