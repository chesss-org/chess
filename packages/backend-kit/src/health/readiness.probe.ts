export abstract class ReadinessProbe {
  abstract readonly name: string;
  abstract check(): PromiseLike<unknown>;
}

export const READINESS_PROBES = Symbol('READINESS_PROBES');
