import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';

export function logRedisErrors(client: Redis, name: string): Redis {
  const logger = new Logger(name);
  let lastMessage: string | undefined;
  client.on('error', (error: Error) => {
    if (error.message === lastMessage) return;
    lastMessage = error.message;
    logger.warn(`redis error: ${error.message}`);
  });
  client.on('ready', () => {
    if (lastMessage) logger.log('redis reconnected');
    lastMessage = undefined;
  });
  return client;
}

export function whenReady(client: Redis): Promise<void> {
  if (client.status === 'ready') return Promise.resolve();
  return new Promise((resolve) => client.once('ready', () => resolve()));
}
