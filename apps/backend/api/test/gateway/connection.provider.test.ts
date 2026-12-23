import { Test } from '@nestjs/testing';
import { AuthService, TokenService } from '../../src/auth';
import { ConnectionPatchProvider } from '../../src/gateway/connection.provider';
import type { Client } from '../../src/gateway/entities/client.entity';
import { LoggerService } from '@chess/backend-kit/logger';

jest.mock('../../src/auth');

describe('Connection provider (unit)', () => {
  let authService: AuthService;
  let tokenService: TokenService;
  let provider: ConnectionPatchProvider;
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        TokenService,
        LoggerService,
        ConnectionPatchProvider,
      ],
    }).compile();
    authService = moduleRef.get(AuthService);
    tokenService = moduleRef.get(TokenService);
    provider = moduleRef.get(ConnectionPatchProvider);
  });
  describe('process client connection', () => {
    let socket: any;
    beforeEach(() => {
      socket = {
        handshake: {
          query: {},
        },
        emit: jest.fn(),
      };
    });
    const withPayload = (payload: object) =>
      jest.spyOn(tokenService, 'parseToken').mockReturnValueOnce(payload);
    const sessionGone = () =>
      jest
        .spyOn(authService, 'checkoutUserSession')
        .mockRejectedValueOnce(new Error('Unauthorized'));

    beforeEach(() => {
      socket.handshake.query.Authorization = 'old';
      jest
        .spyOn(tokenService, 'anonymousToken')
        .mockReturnValue({ token: 'new', exp: '1' });
    });

    const expectNewAnonymous = (client: Client) => {
      expect(client).toMatchObject({
        authorized: false,
        name: 'Anonymous',
        anonymousTempToken: 'new',
      });
      expect(client.userId).toBeLessThan(0);
    };

    it('gives a new anonymous id when the token is not valid', async () => {
      jest.spyOn(tokenService, 'parseToken').mockImplementationOnce(() => {
        throw new Error();
      });
      sessionGone();
      expectNewAnonymous(await provider.processClient(socket));
    });
    it('looks up the session by the id of a user token', async () => {
      withPayload({ id: 5, deviceId: 'device' });
      const checkout = jest
        .spyOn(authService, 'checkoutUserSession')
        .mockResolvedValueOnce({ id: 5, name: 'Test', deviceId: 'device' });
      const client = await provider.processClient(socket);
      expect(checkout).toHaveBeenCalledWith(5, 'device');
      expect(client).toEqual({ authorized: true, name: 'Test', userId: 5 });
    });
    it('gives a new anonymous id to a user whose session is gone', async () => {
      withPayload({ id: 5, deviceId: 'device' });
      sessionGone();
      expectNewAnonymous(await provider.processClient(socket));
    });
    it('keeps the id of a returning anonymous player', async () => {
      withPayload({ userId: -5, name: 'Anonymous' });
      sessionGone();
      expect(await provider.processClient(socket)).toEqual({
        authorized: false,
        name: 'Anonymous',
        userId: -5,
        anonymousTempToken: 'old',
      });
    });
    it('replaces an old anonymous id that may belong to a real user', async () => {
      withPayload({ userId: 5, name: 'Anonymous' });
      sessionGone();
      expectNewAnonymous(await provider.processClient(socket));
    });
  });
});
