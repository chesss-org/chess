import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { AuthGuard, TokenService, AuthService } from '../../src/auth';

describe('AuthGuard', () => {
  let guard: AuthGuard;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthGuard,
        {
          provide: TokenService,
          useValue: {
            parseAuthHeader: jest.fn(),
          },
        },
        {
          provide: AuthService,
          useValue: {
            cachedUserSession: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<AuthGuard>(AuthGuard);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow access when token is valid and credentials are valid', async () => {
    jest
      .spyOn(guard['jwtService'], 'parseAuthHeader')
      .mockReturnValue({ id: 'userId', deviceId: '123' });
    jest
      .spyOn(guard['authService'], 'cachedUserSession')
      .mockResolvedValue({ id: 123, name: 'Test', deviceId: 'string' });

    const mockContext = {
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          headers: { authorization: 'validToken' },
        }),
      }),
    };

    const result = await guard.canActivate(mockContext as any);
    expect(result).toBe(true);
  });

  it('should answer 401 when token is invalid', async () => {
    jest
      .spyOn(guard['jwtService'], 'parseAuthHeader')
      .mockImplementation(() => {
        throw new BadRequestException('Invalid token');
      });
    const mockContext = {
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          headers: { authorization: 'invalidToken' },
        }),
      }),
    };

    await expect(guard.canActivate(mockContext as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should not blame the token when the session lookup breaks', async () => {
    const outage = new Error('db down');
    jest
      .spyOn(guard['jwtService'], 'parseAuthHeader')
      .mockReturnValue({ id: 1, deviceId: '123' });
    jest
      .spyOn(guard['authService'], 'cachedUserSession')
      .mockRejectedValue(outage);
    const mockContext = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    };

    await expect(guard.canActivate(mockContext as any)).rejects.toBe(outage);
  });
});
