import { IoAdapter } from '@nestjs/platform-socket.io';
import type { INestApplicationContext } from '@nestjs/common';
import type { Server, ServerOptions } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { logRedisErrors, whenReady } from '@chess/backend-kit/redis';

export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor: ReturnType<typeof createAdapter>;
  private pubClient: Redis;
  private subClient: Redis;

  constructor(
    app: INestApplicationContext,
    private readonly redisUrl: string,
  ) {
    super(app);
  }

  async connect(): Promise<void> {
    this.pubClient = logRedisErrors(new Redis(this.redisUrl), 'RedisIoPub');
    this.subClient = logRedisErrors(
      this.pubClient.duplicate({ maxRetriesPerRequest: null }),
      'RedisIoSub',
    );
    this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
    await Promise.all([whenReady(this.pubClient), whenReady(this.subClient)]);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server: Server = super.createIOServer(port, options);
    server.adapter(this.adapterConstructor);
    return server;
  }

  async close(server: Server): Promise<void> {
    await super.close(server);
    this.pubClient?.disconnect();
    this.subClient?.disconnect();
  }
}
