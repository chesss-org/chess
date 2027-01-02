import { Test, TestingModule } from '@nestjs/testing';

import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { GameGateway } from '../../src/gateway/game.gateway';
import { AuthService, TokenService } from '../../src/auth';
import { GameReadModel } from '../../src/game-read';
import type { UserGameView } from '../../src/game-read';
import { SocketNotifier } from '../../src/gateway/socket.notifier';
import { ClientStore } from '../../src/gateway/client.store';
import { AppModule } from '../../src/app.module';
import { LoggerService } from '@chess/backend-kit/logger';
import { EventStream } from '@chess/backend-kit/messaging';
import { Game, Lobby, User } from '@chess/contract';

const running = (gameId: number, opponentId: number): UserGameView => ({
  gameId,
  status: 'active',
  opponentId,
  side: 'w',
  turn: 'b',
});

describe('Socket connection (integration)', () => {
  let gateway: GameGateway;
  let authService: AuthService;
  let tokenService: TokenService;
  let views: GameReadModel;
  let store: ClientStore;
  let socket: any;
  let toOpponent: jest.SpyInstance;
  let moduleRef: TestingModule;
  afterEach(async () => {
    await moduleRef?.close();
  });
  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CACHE_MANAGER)
      .useValue({
        provide: CACHE_MANAGER,
        useValue: {
          get: () => null,
          set: () => jest.fn(),
        },
      })
      .overrideProvider(LoggerService)
      .useValue({
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .compile();
    gateway = moduleRef.get(GameGateway);
    authService = moduleRef.get(AuthService);
    tokenService = moduleRef.get(TokenService);
    views = moduleRef.get(GameReadModel);
    store = moduleRef.get(ClientStore);
    toOpponent = jest
      .spyOn(moduleRef.get(SocketNotifier), 'opponentReturned')
      .mockReturnValue(undefined);
    socket = {
      emit: jest.fn(),
      join: jest.fn().mockResolvedValue(undefined),
      data: {},
    };
    gateway.server = {
      emit: jest.fn(),
    } as any;
  });

  const connect = async () => {
    await gateway.identify(socket);
    await gateway.handleConnection(socket);
  };

  describe('anonymous flow', () => {
    beforeEach(() => {
      jest.spyOn(views, 'lobby').mockResolvedValueOnce([]);
      socket.id = 'test';
      socket.handshake = {
        query: '',
      };
    });
    it('anonymous connection without temp token', async () => {
      jest.spyOn(views, 'userGames').mockResolvedValueOnce([]);
      await connect();
      const cl = store.getClient(socket);
      expect(cl.name).toEqual('Anonymous');
      expect(cl).toHaveProperty('anonymousTempToken');
      expect(cl).toHaveProperty('userId');
      expect(cl.authorized).toBeFalsy();
    });
    it('anonymous connection without temp token - return pending game', async () => {
      jest
        .spyOn(views, 'userGames')
        .mockResolvedValueOnce([running(12344, 1), running(12345, 2)]);
      await connect();
      const cl = store.getClient(socket);
      expect(cl.name).toEqual('Anonymous');
      expect(cl).toHaveProperty('anonymousTempToken');
      expect(cl).toHaveProperty('userId');
      expect(cl.authorized).toBeFalsy();
      expect(socket.emit).toHaveBeenNthCalledWith(1, User.anonymousToken, {
        tempToken: cl.anonymousTempToken,
        userId: cl.userId,
      });
      expect(socket.emit).toHaveBeenNthCalledWith(2, Game.running, [
        { gameId: 12344, side: 'w', turn: 'b' },
        { gameId: 12345, side: 'w', turn: 'b' },
      ]);
      expect(socket.emit).toHaveBeenNthCalledWith(3, Game.pendingGame, {
        gameId: 12345,
      });
      expect(socket.emit).toHaveBeenNthCalledWith(4, Lobby.update, []);
      expect(toOpponent.mock.calls).toEqual([
        [1, { opponent: { id: cl.userId, name: cl.name }, gameId: 12344 }],
        [2, { opponent: { id: cl.userId, name: cl.name }, gameId: 12345 }],
      ]);
    });
    it('anonymous connection with temp token', async () => {
      jest.spyOn(views, 'userGames').mockResolvedValueOnce([]);
      socket.id = 'test';
      socket.handshake = {
        query: {
          Authorization: 'Bearer tempToken',
        },
      };
      await connect();
      const cl = store.getClient(socket);
      expect(cl.name).toEqual('Anonymous');
      expect(cl).toHaveProperty('userId');
      expect(cl.authorized).toBeFalsy();
    });
  });
  describe('authorized flow', () => {
    beforeEach(() => {
      socket.id = 'test';
      socket.handshake = {
        query: {
          Authorization: 'Bearer accessToken',
        },
      };
      jest.spyOn(tokenService, 'parseToken').mockImplementationOnce(() => {
        return {
          id: 12345,
          deviceId: 'devId',
        };
      });
      jest
        .spyOn(authService, 'checkoutUserSession')
        .mockImplementationOnce(async () => {
          return {
            name: 'Danek',
            id: 12345,
            deviceId: 'string',
          };
        });
      jest.spyOn(views, 'lobby').mockResolvedValueOnce([]);
    });
    it('authorized conn', async () => {
      jest.spyOn(views, 'userGames').mockResolvedValueOnce([]);
      await connect();
      const cl = store.getClient(socket);
      expect(cl.name).toEqual('Danek');
      expect(cl.userId).toEqual(12345);
      expect(cl.authorized).toBeTruthy();
    });
    it('authorized conn with pending game', async () => {
      jest
        .spyOn(views, 'userGames')
        .mockResolvedValueOnce([running(12344, 1), running(12345, 2)]);
      await connect();
      const cl = store.getClient(socket);
      expect(cl.name).toEqual('Danek');
      expect(cl.userId).toEqual(12345);
      expect(cl.authorized).toBeTruthy();
    });
  });
});
