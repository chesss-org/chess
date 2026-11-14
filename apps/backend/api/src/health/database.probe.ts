import { Injectable } from '@nestjs/common';
import { ReadinessProbe } from '@chess/backend-kit/health';
import { PrismaService } from '../infrastructure/prisma/prisma.service';

@Injectable()
export class DatabaseProbe extends ReadinessProbe {
  readonly name = 'database';

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  check(): PromiseLike<unknown> {
    return this.prisma.$queryRaw`SELECT 1`;
  }
}
