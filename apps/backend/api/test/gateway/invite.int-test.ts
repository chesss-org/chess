import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import type Redis from 'ioredis';
import { io, Socket } from 'socket.io-client';
import { Emit, Game } from '@chess/contract';
import { EventStream } from '@chess/backend-kit/messaging';
import { REDIS, RedisKeys } from '@chess/backend-kit/redis';
import { AppModule } from '../../src/app.module';
import { ConnectionPatchProvider } from '../../src/gateway/connection.provider';
import { GameClient } from '../../src/gateway/game.client';
import { generateClient } from './generators';

const GAME = 77;
const CREATOR = 901;
const FRIEND = 902;

const next = (socket: Socket, event: string) =>
  new Promise((resolve) => socket.once(event, resolve));

describe('Joining by an invite link (integration)', () => {
  let app: INestApplication;
  let redis: Redis;
  let url: string;
  let sockets: Socket[];
  const games = { joinGame: jest.fn(), cancelLobbyGame: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .overrideProvider(GameClient)
      .useValue(games)
      .overrideProvider(ConnectionPatchProvider)
      .useValue({
        processClient: ({ handshake: { query } }) =>
          generateClient(false, Number(query.userId)),
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}/game`;
    redis = app.get(REDIS);
  });
  beforeEach(async () => {
    sockets = [];
    games.joinGame.mockReset().mockResolvedValue({ id: GAME });
    const invite = { gameId: GAME, key: 'secret', creatorId: CREATOR };
    await redis.set(RedisKeys.inviteView(GAME), JSON.stringify(invite));
  });
  afterEach(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await redis.del(RedisKeys.inviteView(GAME));
  });
  afterAll(() => app?.close());

  const connect = (userId: number) => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      query: { userId },
    });
    sockets.push(socket);
    return socket;
  };

  it('should join right after the connection, without waiting for anything else', async () => {
    await next(connect(CREATOR), 'lobby:update');
    const friend = connect(FRIEND);
    const joined = new Promise((resolve) =>
      games.joinGame.mockImplementation((...args) => resolve(args)),
    );
    friend.once('connect', () =>
      friend.emit(Emit.gameJoin, { gameId: GAME, key: 'secret' }),
    );
    expect(await joined).toMatchObject([{ userId: FRIEND }, GAME]);
  });

  it.each([
    ['a wrong key', 'guess', 'This invite is no longer open'],
    ['an offline creator', 'secret', 'The player who invited you is offline'],
  ])('should refuse %s', async (_name, key, message) => {
    const friend = connect(FRIEND);
    await next(friend, 'lobby:update');
    const refused = next(friend, Game.joinRefused);
    friend.emit(Emit.gameJoin, { gameId: GAME, key });
    expect(await refused).toStrictEqual({ gameId: GAME, message });
    expect(games.joinGame).not.toHaveBeenCalled();
  });
});
