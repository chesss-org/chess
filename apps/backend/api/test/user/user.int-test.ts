import { Test, TestingModule } from '@nestjs/testing';

import { faker } from '@faker-js/faker';
import { ConflictException } from '@nestjs/common';
import { TokenService } from '../../src/auth/tokens/token.service';
import { UserService } from '../../src/user/user.service';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { AppModule } from '../../src/app.module';

describe('UserService', () => {
  let service: UserService;
  let prisma: PrismaService;
  let tokenService: TokenService;
  let module: TestingModule;
  afterAll(async () => {
    await module?.close();
  });
  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    tokenService = module.get(TokenService);
    service = module.get(UserService);
    prisma = module.get(PrismaService);
  });

  describe('create', () => {
    it('should throw Conflict err if confirmation is absent for email', async () => {
      const dto = {
        email: 'no@gmail.com',
        password: faker.internet.password(),
        name: faker.internet.username(),
        deviceId: faker.string.nanoid(8),
      };
      expect(service.create(dto)).rejects.toThrow(
        new ConflictException('Confirm email first'),
      );
    });
    it('should refuse an email whose code was never entered', async () => {
      const email = faker.internet.email();
      await prisma.confirmation.create({ data: { email, code: '12345' } });
      const dto = {
        email,
        password: faker.internet.password(),
        name: faker.internet.username(),
        deviceId: faker.string.nanoid(8),
      };
      await expect(service.create(dto)).rejects.toThrow(
        new ConflictException('Confirm email first'),
      );
    });
    it('should throw Conflict err if confirmation exist and user is missing', async () => {
      const { email } = await prisma.user.findFirst({
        include: { confirmation: true },
      });
      const dto = {
        email,
        password: faker.internet.password(),
        name: faker.internet.username(),
        deviceId: faker.string.nanoid(8),
      };
      expect(service.create(dto)).rejects.toThrow(
        new ConflictException('User already exists'),
      );
    });
    it('should create user and return tokens', async () => {
      const email = faker.internet.email();
      await prisma.confirmation.create({
        data: {
          email,
          code: '12345',
          isConfirmed: true,
        },
      });
      const newUser = {
        email,
        name: faker.internet.username(),
        password: faker.internet.password(),
        deviceId: faker.string.nanoid(5),
      };
      jest.spyOn(tokenService, 'getPair').mockImplementation(async () => {
        return {
          refresh: 'refresh',
          access: 'access',
        };
      });
      await expect(service.create(newUser)).resolves.toStrictEqual({
        access: 'access',
        refresh: 'refresh',
      });
      const userItem = await prisma.user.findUnique({
        where: { email },
      });
      expect(userItem).toBeDefined();
    });
  });
  describe('profile', () => {
    it('should return user profile', async () => {
      const {
        id,
        name,
        email,
        balance,
        winningBalance,
        createdAt,
        rating,
        ratedGames,
      } = await prisma.user.findFirst();
      await expect(service.profile(id)).resolves.toStrictEqual({
        id,
        name,
        email,
        createdAt,
        balance,
        winningBalance,
        rating,
        ratedGames,
      });
    });
  });
  describe('get user invoices', () => {
    it('should return invoices', async () => {
      const user = await prisma.user.findFirst({
        include: {
          payment: {
            orderBy: { date: 'desc' },
          },
        },
      });
      expect(service.getUserInvoices(user.id)).resolves.toStrictEqual({
        total: user.payment.length,
        invoices: user.payment,
      });
    });
  });
  it('should update user balance and add invoice', async () => {
    const user = await prisma.user.findFirst({
      include: {
        payment: {
          orderBy: { date: 'desc' },
        },
      },
    });
    await service.topUpBalance(user.id, 666, faker.string.uuid());
    const newUserBalance = (
      await prisma.user.findFirst({
        where: { id: user.id },
      })
    ).balance;
    expect(newUserBalance).toEqual(user.balance + 666);

    const invoice = await prisma.payment.findFirst({
      where: { userId: user.id, topUpAmount: 666 },
    });
    expect(invoice).not.toBeNull();
  });
  describe('update user name', () => {
    it('should throw Conflict error if provided name is already taken', async () => {
      const user = await prisma.user.findFirst();
      const userForUpdate = await prisma.user.findFirst({
        where: { id: 3 },
      });
      await expect(
        service.updateUserName(userForUpdate.id, user.name),
      ).rejects.toThrow(ConflictException);
    });
    it('should update user name', async () => {
      const user = await prisma.user.findFirst();
      const newName = faker.string.alpha({ length: { min: 5, max: 14 } });
      await service.updateUserName(user.id, newName);
      const newUser = await prisma.user.findUnique({ where: { id: user.id } });
      expect(newUser.name).toEqual(newName);
    });
  });
});
