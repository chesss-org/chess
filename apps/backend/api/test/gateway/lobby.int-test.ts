import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { Emit, Lobby, LOBBY_SUBSCRIBE_QUERY } from '@chess/contract';
import { EventStream } from '@chess/backend-kit/messaging';
import { lobbyRoom } from '@chess/game-protocol';
import { AppModule } from '../../src/app.module';
import { GameClient } from '../../src/gateway/game.client';
import { GameGateway } from '../../src/gateway/game.gateway';

describe('Lobby room (integration)', () => {
  let app: INestApplication;
  let gateway: GameGateway;
  let url: string;
  let sockets: Socket[];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .overrideProvider(GameClient)
      .useValue({ pendingGame: jest.fn().mockResolvedValue(null) })
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}/game`;
    gateway = app.get(GameGateway, { strict: false });
  });
  beforeEach(() => {
    sockets = [];
  });
  afterEach(() => {
    sockets.forEach((socket) => socket.disconnect());
  });
  afterAll(() => app?.close());

  const connect = (query: Record<string, string> = {}) => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      query,
    });
    sockets.push(socket);
    const received: string[] = [];
    socket.onAny((event: string) => received.push(event));
    return { socket, received };
  };

  const next = (socket: Socket, event: string) =>
    new Promise((resolve) => socket.once(event, resolve));

  const answered = async (socket: Socket) => {
    const reply = next(socket, 'exception');
    socket.emit(Emit.gameRejoin);
    await reply;
  };

  const announce = () =>
    gateway.server.to(lobbyRoom).emit(Lobby.removed, { gameId: 1 });

  it('should keep a tab without the flag in the lobby from the start', async () => {
    const { socket } = connect();
    await next(socket, Lobby.update);

    const removed = next(socket, Lobby.removed);
    announce();

    expect(await removed).toStrictEqual({ gameId: 1 });
  });

  it('should send lobby updates to a tab with the flag only while it is subscribed', async () => {
    const { socket, received } = connect(LOBBY_SUBSCRIBE_QUERY);
    await next(socket, 'user:anon-token');
    announce();
    await answered(socket);
    expect(received.filter((e) => e.startsWith('lobby:'))).toStrictEqual([]);

    const update = next(socket, Lobby.update);
    socket.emit(Emit.lobbySubscribe);
    await update;
    const removed = next(socket, Lobby.removed);
    announce();
    await removed;

    received.length = 0;
    socket.emit(Emit.lobbyUnsubscribe);
    await answered(socket);
    announce();
    await answered(socket);
    expect(received.filter((e) => e.startsWith('lobby:'))).toStrictEqual([]);
  });
});
