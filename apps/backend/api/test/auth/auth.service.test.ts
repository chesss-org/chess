import { Test } from '@nestjs/testing';
import { CacheModule } from '@nestjs/cache-manager';
import { ConfigModule } from '@nestjs/config';
import bcrypt from 'bcrypt';
import { AuthService, TokenService } from '../../src/auth';
import { AuthModel } from '../../src/auth/auth.model';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { TestTokenModule } from '../utils/TestTokenModule';

describe('AuthService (unit)', () => {
  let service: AuthService;
  let model: AuthModel;
  let tokenService: TokenService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, TestTokenModule, CacheModule.register()],
      providers: [AuthService, PrismaService, AuthModel],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    service = moduleRef.get<AuthService>(AuthService);
    model = moduleRef.get<AuthModel>(AuthModel);
    tokenService = moduleRef.get<TokenService>(TokenService);
  });

  describe('use refresh', () => {
    beforeEach(() => {
      jest.spyOn(model, 'deleteSession').mockImplementation(async () => null);
      jest.spyOn(model, 'createSession').mockImplementation(async () => null);
    });
    it('should return pair of tokens', async () => {
      const token = 'test';
      const auth = {
        id: -1,
        userId: -1,
        deviceId: 'test',
        expiresIn: new Date(Date.now() + 1000 * 60 * 60),
        refreshToken: token,
      };
      jest.spyOn(model, 'findSession').mockImplementation(async () => auth);

      const result = { access: 'token', refresh: 'token' };
      jest
        .spyOn(tokenService, 'getPair')
        .mockImplementation(async () => result);
      expect(await service.useRefresh(token)).toStrictEqual(result);
    });
    it('should throw error if no auth found', () => {
      jest.spyOn(model, 'findSession').mockImplementation(async () => null);
      expect(service.useRefresh('test')).rejects.toThrow('Unauthorized');
    });
    it('should throw error if auth expired', () => {
      const auth: any = {
        expiresIn: new Date(Date.now() - 1000 * 60 * 60),
      };
      jest.spyOn(model, 'findSession').mockImplementation(async () => auth);
      expect(service.useRefresh('test')).rejects.toThrow('Session expired');
    });
  });
  describe('validate creds', () => {
    beforeEach(() => {
      jest.spyOn(model, 'deleteSession').mockImplementation(async () => null);
    });

    it('should return user', async () => {
      const auth: any = {
        expiresIn: new Date(Date.now() + 1000 * 60 * 60),
        user: { id: -1, name: 'test' },
        deviceId: 'test',
      };
      jest.spyOn(model, 'findSessionByUserId').mockImplementation(() => auth);
      expect(await service.checkoutUserSession(-1, 'test')).toStrictEqual({
        ...auth.user,
        deviceId: auth.deviceId,
      });
    });

    it('should throw error if no auth found', () => {
      jest.spyOn(model, 'findSessionByUserId').mockImplementation(() => null);
      expect(service.checkoutUserSession(-1, 'test')).rejects.toThrow(
        'Unauthorized',
      );
    });

    it.each([
      [undefined, undefined],
      [undefined, 'test'],
      [5, undefined],
    ])('should reject id %s with deviceId %s', async (id, deviceId) => {
      const find = jest.spyOn(model, 'findSessionByUserId').mockResolvedValue({
        expiresIn: new Date(Date.now() + 1000 * 60 * 60),
        user: { id: 1, name: 'victim' },
        deviceId: 'victim-device',
      } as any);
      find.mockClear();
      await expect(service.checkoutUserSession(id, deviceId)).rejects.toThrow(
        'Unauthorized',
      );
      expect(find).not.toHaveBeenCalled();
    });

    it('should throw error if auth expired', () => {
      const auth = {
        expiresIn: new Date(Date.now() - 1000 * 60 * 60),
      };
      jest
        .spyOn(model, 'findSessionByUserId')
        .mockImplementation(() => auth as any);
      expect(service.checkoutUserSession(-1, 'test')).rejects.toThrow(
        'Session expired',
      );
    });
  });
  describe('cached session', () => {
    it('should read the session once until logout', async () => {
      const user = { id: 1, name: 'test' };
      const find = jest.spyOn(model, 'findSessionByUserId').mockResolvedValue({
        expiresIn: new Date(Date.now() + 1000 * 60),
        user,
        deviceId: 'test',
      } as any);
      jest.spyOn(model, 'deleteSessionByUserId').mockResolvedValue(null);

      const session = { ...user, deviceId: 'test' };
      expect(await service.cachedUserSession(1, 'test')).toEqual(session);
      expect(await service.cachedUserSession(1, 'test')).toEqual(session);
      expect(find).toHaveBeenCalledTimes(1);

      await service.logout(1, 'test');
      find.mockResolvedValue(null);
      await expect(service.cachedUserSession(1, 'test')).rejects.toThrow(
        'Unauthorized',
      );
    });
  });
  describe('google oauth', () => {
    it('should confirm an email that is still waiting for its code', async () => {
      const email = 'pending@example.com';
      tokenService.getGoogleUser = jest.fn().mockResolvedValue({ email });
      jest.spyOn(model, 'findUserByEmail').mockResolvedValue(null);
      jest
        .spyOn(model, 'findConfirmation')
        .mockResolvedValue({ isConfirmed: false } as any);
      const confirm = jest
        .spyOn(model, 'confirmConfirmation')
        .mockResolvedValue(null);

      await service.googleOAuth('code');
      expect(confirm).toHaveBeenCalledWith(email);
    });
  });
  describe('login', () => {
    beforeEach(() => {
      jest.spyOn(model, 'createSession').mockImplementation(async () => null);
    });

    it('should return pair of tokens', async () => {
      jest.spyOn(bcrypt, 'compare').mockImplementation(async () => true);
      const user: any = { email: 'test', password: 'test' };
      jest.spyOn(model, 'findUserByEmail').mockImplementation(async () => user);
      const tokens = { access: 'token', refresh: 'token' };
      jest
        .spyOn(tokenService, 'getPair')
        .mockImplementation(async () => tokens);
      const loginDto = { ...user, deviceId: 'test' };
      expect(await service.login(loginDto)).toStrictEqual(tokens);
    });
    it('should return pair of tokens. By name', async () => {
      jest.spyOn(bcrypt, 'compare').mockImplementation(async () => true);
      const user: any = { name: 'test', password: 'test' };
      jest.spyOn(model, 'findUserByName').mockImplementation(async () => user);
      const tokens = { access: 'token', refresh: 'token' };
      jest
        .spyOn(tokenService, 'getPair')
        .mockImplementation(async () => tokens);
      const loginDto = { ...user, deviceId: 'test' };
      expect(await service.login(loginDto)).toStrictEqual(tokens);
    });

    it('should throw error if no user found', () => {
      jest.spyOn(model, 'findUserByEmail').mockImplementation(async () => null);
      jest.spyOn(model, 'findUserByName').mockImplementation(async () => null);
      const loginDto = { password: 'test' };
      expect(service.login(loginDto as any)).rejects.toThrow('Unauthorized');
    });

    it('should throw error if password is wrong', () => {
      jest.spyOn(bcrypt, 'compare').mockImplementation(async () => false);
      const user: any = { email: 'test', password: 'hsdfg235' };
      jest.spyOn(model, 'findUserByEmail').mockImplementation(async () => user);
      const loginDto = {
        email: user.email,
        deviceId: 'test',
        password: 'wrong',
      };
      expect(service.login(loginDto)).rejects.toThrow('Unauthorized');
    });
  });
});
