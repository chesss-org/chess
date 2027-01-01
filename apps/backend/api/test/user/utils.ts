import { faker } from '@faker-js/faker';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../src/infrastructure/prisma/prisma.service';

export const createUser = (prisma: PrismaService, balance: number) => {
  const email = `${randomUUID()}@example.com`;
  return prisma.user.create({
    data: {
      email,
      name: randomUUID(),
      password: faker.internet.password(),
      balance,
      confirmation: { create: { email, code: '12345', isConfirmed: true } },
    },
  });
};

export const generateUserGames = () => {
  const stub = [];
  for (let i = 0; i < 5; i++) {
    stub.push({
      id: i,
      maxTime: 360000,
      timeIncrement: 3600,
      sideSelecting: 'w',
      isDraw: false,
      moves: [],
      bet: 100,
      date: undefined,
      players: [
        {
          userId: 1,
          side: 'w',
          isWinner: true,
          ratingChange: 16,
          user: {
            id: 1,
            name: 'Test1',
          },
        },
        {
          userId: 2,
          side: 'b',
          isWinner: false,
          ratingChange: -16,
          user: {
            id: 2,
            name: 'Test2',
          },
        },
      ],
    });
  }
  const exp = [];
  for (let i = 0; i < 5; i++) {
    exp.push({
      id: i,
      key: i,
      sidepick: 'w',
      bet: 100,
      ratingChange: 16,
      date: undefined,
      cnf: {
        inc: 3,
        time: 6,
      },
      result: {
        winner: {
          userId: 1,
          side: 'w',
          winner: true,
          name: 'Test1',
        },
        looser: {
          userId: 2,
          side: 'b',
          winner: false,
          name: 'Test2',
        },
      },
    });
  }
  return { stub, exp };
};
