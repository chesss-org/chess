import { Test } from '@nestjs/testing';
import { AuthService, TokenService } from '../../src/auth';
import { ConnectionPatchProvider } from '../../src/gateway/connection.provider';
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
    it('process without token', async () => {
      jest.spyOn(tokenService, 'parseToken').mockImplementationOnce(() => {
        throw new Error();
      });
      jest
        .spyOn(provider as any, 'createAnonymousToken')
        .mockImplementationOnce(() => {
          return null;
        });
      const res = await provider.processClient(socket);
      expect(res).toBeDefined();
      expect(provider['createAnonymousToken']).toHaveBeenCalled();
    });
    it('process with correct token', async () => {
      const tokenPayload = {
        id: 5,
        deviceId: 'string',
      };
      jest.spyOn(tokenService, 'parseToken').mockImplementationOnce(() => {
        return tokenPayload;
      });
      jest.spyOn(provider as any, 'withToken').mockImplementationOnce(() => {
        return null;
      });
      const res = await provider.processClient(socket);
      expect(res).toBeDefined();
      expect(provider['withToken']).toHaveBeenCalled();
    });
    it('looks up the session by the id of a user token', async () => {
      jest
        .spyOn(tokenService, 'parseToken')
        .mockReturnValueOnce({ id: 5, deviceId: 'device' });
      const checkout = jest
        .spyOn(authService, 'checkoutUserSession')
        .mockResolvedValueOnce({ id: 5, name: 'Test', deviceId: 'device' });
      const client = await provider.processClient(socket);
      expect(checkout).toHaveBeenCalledWith(5, 'device');
      expect(client.authorized).toBe(true);
      expect(client.userId).toBe(5);
    });
    it('never looks up a session by the userId of an anonymous token', async () => {
      jest
        .spyOn(tokenService, 'parseToken')
        .mockReturnValueOnce({ userId: 5, name: 'Anonymous' });
      const checkout = jest
        .spyOn(authService, 'checkoutUserSession')
        .mockRejectedValueOnce(new Error('Unauthorized'));
      const client = await provider.processClient(socket);
      expect(checkout).toHaveBeenCalledWith(undefined, undefined);
      expect(client.authorized).toBe(false);
      expect(client.userId).toBe(5);
    });
    it('createAnonymousToken', () => {
      jest.spyOn(Math, 'random').mockReturnValueOnce(1);
      jest
        .spyOn(tokenService, 'anonymousToken')
        .mockReturnValueOnce({ token: 'tkn', exp: '1' });
      provider['createAnonymousToken'](socket);
      expect(socket.userId).toEqual(100000);
      expect(socket.name).toEqual('Anonymous');
      expect(socket.anonymousTempToken).toEqual('tkn');
    });
  });
});
