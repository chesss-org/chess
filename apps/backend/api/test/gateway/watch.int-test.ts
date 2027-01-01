import type { INestApplication } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { Emit, GameEnd, Watch } from '@chess/contract';
import { EventStream } from '@chess/backend-kit/messaging';
import { watchRoom } from '@chess/game-protocol';
import { AppModule } from '../../src/app.module';
import { GameClient } from '../../src/gateway/game.client';
import { GameGateway } from '../../src/gateway/game.gateway';

const next = (socket: Socket, event: string) =>
  new Promise((resolve) => socket.once(event, resolve));

describe('Watching a game (integration)', () => {
  let app: INestApplication;
  let gateway: GameGateway;
  let socket: Socket;

  beforeAll(async () => {
    const watchGame = jest.fn((gameId: number) =>
      gameId === 404
        ? Promise.reject(new NotFoundException())
        : Promise.resolve({ gameId }),
    );
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .overrideProvider(GameClient)
      .useValue({ watchGame })
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    gateway = app.get(GameGateway, { strict: false });
    const { port } = app.getHttpServer().address() as AddressInfo;
    socket = io(`http://localhost:${port}/game`, {
      transports: ['websocket'],
      reconnection: false,
    });
    await next(socket, 'lobby:update');
  });
  afterAll(async () => {
    socket?.disconnect();
    await app?.close();
  });

  const watch = async (gameId: number) => {
    const state = next(socket, Watch.state);
    socket.emit(Emit.watch, { gameId });
    return state;
  };
  const watchers = async (gameId: number) =>
    (await gateway.server.in(watchRoom(gameId)).fetchSockets()).length;

  it('should follow one game at a time', async () => {
    expect(await watch(1)).toStrictEqual({ gameId: 1 });
    const end = next(socket, Watch.end);
    const payload = { gameId: 1, winner: null, reason: GameEnd.draw };
    gateway.server.to(watchRoom(1)).emit(Watch.end, payload);
    expect(await end).toStrictEqual(payload);

    await watch(2);
    expect([await watchers(1), await watchers(2)]).toStrictEqual([0, 1]);
  });

  it('should say that there is no such game and stop following', async () => {
    const missing = next(socket, Watch.missing);
    socket.emit(Emit.watch, { gameId: 404 });
    expect(await missing).toStrictEqual({ gameId: 404 });
    expect([await watchers(2), await watchers(404)]).toStrictEqual([0, 0]);
  });
});
