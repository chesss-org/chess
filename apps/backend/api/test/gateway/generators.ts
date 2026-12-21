import { faker } from '@faker-js/faker';
import type { GameConfig } from '@chess/contract';
import { Client } from '../../src/gateway/entities/client.entity';

export const generateClient = (
  authorized = true,
  userId = faker.number.int({ max: 99999, min: 1 }),
): Client => {
  const client = new Client();
  client.authorized = authorized;
  client.userId = userId;
  client.name = faker.person.firstName();
  return client;
};

export const generateSocket = (client?: Client, id = faker.string.uuid()) =>
  ({
    id,
    data: client ? { client } : {},
    emit: jest.fn(),
    join: jest.fn().mockResolvedValue(undefined),
    handshake: { query: {} },
  }) as any;

export const generateConfig = (
  side: 'w' | 'b' | 'rand' = 'w',
  bet?: number,
): GameConfig => {
  return {
    side,
    bet: bet || (bet === 0 ? bet : faker.number.int({ min: 0, max: 500 })),
    time: faker.number.int({ min: 3600, max: 100000 }),
    timeIncrement: faker.number.int({ min: 60, max: 10000 }),
  };
};
