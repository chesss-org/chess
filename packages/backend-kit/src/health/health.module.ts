import { DynamicModule, Module } from '@nestjs/common';
import type { Provider, Type } from '@nestjs/common';
import { HealthController } from './health.controller';
import { READINESS_PROBES, ReadinessProbe } from './readiness.probe';

export type HealthOptions = {
  probes?: Type<ReadinessProbe>[];
  providers?: Provider[];
};

@Module({})
export class HealthModule {
  static forRoot({
    probes = [],
    providers = [],
  }: HealthOptions = {}): DynamicModule {
    return {
      module: HealthModule,
      controllers: [HealthController],
      providers: [
        ...providers,
        ...probes,
        {
          provide: READINESS_PROBES,
          useFactory: (...instances: ReadinessProbe[]) => instances,
          inject: probes,
        },
      ],
    };
  }
}
