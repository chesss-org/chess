import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { faker } from '@faker-js/faker';
import req from 'supertest';
import { EventStream } from '@chess/backend-kit/messaging';
import { AppModule } from '../../src/app.module';
import { AuthService } from '../../src/auth';
import { UserService } from '../../src/user';
import { GameHistoryConsumer } from '../../src/game-history/game-history.consumer';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { generateGameEndedEvent } from '../game-history/generators';

describe('User cache (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let users: UserService;
  let history: GameHistoryConsumer;
  let auth: AuthService;

  const createUser = async () => {
    const email = faker.internet.email();
    const user = await prisma.user.create({
      data: {
        name: faker.string.alpha(16),
        email,
        password: 'x',
        balance: 1000,
        confirmation: {
          create: { email, code: '12345', isConfirmed: true },
        },
      },
    });
    const { access } = await auth.createSession(
      user.id,
      faker.string.nanoid(8),
    );
    return { user, header: `Bearer ${access}` };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    users = app.get(UserService);
    history = app.get(GameHistoryConsumer);
    auth = app.get(AuthService);
  });
  afterAll(async () => {
    await app?.close();
  });

  const get = (path: string, header: string) =>
    req(app.getHttpServer()).get(path).set('Authorization', header);

  it('caches each route under its own key', async () => {
    const { user, header } = await createUser();
    await get('/user', header).expect(200);
    const profile = await get('/user', header).expect(200);
    expect(profile.headers['x-cache']).toBe('HIT');

    const games = await get('/user/games', header).expect(200);
    expect(games.headers['x-cache']).toBe('MISS');
    expect(games.body).toEqual({ games: [], wins: 0, looses: 0, draws: 0 });
    expect(profile.body.name).toBe(user.name);
  });

  it('serves the new name after PATCH /user', async () => {
    const { header } = await createUser();
    await get('/user', header).expect(200);
    const name = faker.string.alpha(16);

    await req(app.getHttpServer())
      .patch('/user')
      .set('Authorization', header)
      .send({ name })
      .expect(200);

    const { body } = await get('/user', header).expect(200);
    expect(body.name).toBe(name);
  });

  it('serves the new balance and invoice after a top-up', async () => {
    const { header, user } = await createUser();
    await get('/user', header).expect(200);
    await get('/user/payment/history', header).expect(200);

    await users.topUpBalance(user.id, 500, faker.string.uuid());

    const profile = await get('/user', header).expect(200);
    expect(profile.body.balance).toBe(1500);
    const invoices = await get('/user/payment/history', header).expect(200);
    expect(invoices.body.total).toBe(1);
  });

  it('serves the finished game and balances to both players', async () => {
    const winner = await createUser();
    const looser = await createUser();
    for (const { header } of [winner, looser]) {
      await get('/user', header).expect(200);
      await get('/user/games', header).expect(200);
    }

    await history.handleGameEnded(
      generateGameEndedEvent({}, winner.user.id, looser.user.id),
    );

    const won = await get('/user', winner.header).expect(200);
    expect(won.body.winningBalance).toBe(50);
    const lost = await get('/user', looser.header).expect(200);
    expect(lost.body.balance).toBe(950);
    const games = await get('/user/games', looser.header).expect(200);
    expect(games.body.looses).toBe(1);
  });
});
