import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { EventStream } from '@chess/backend-kit/messaging';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { StripeService } from '../../src/infrastructure/stripe/stripe.service';
import { PaymentsService } from '../../src/payments/payments.service';
import { createUser } from '../user/utils';

describe('Stripe webhook (integration)', () => {
  let module: TestingModule;
  let payments: PaymentsService;
  let prisma: PrismaService;
  let stripe: StripeService;

  beforeAll(async () => {
    module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EventStream)
      .useValue({ subscribe: jest.fn() })
      .compile();
    payments = module.get(PaymentsService);
    prisma = module.get(PrismaService);
    stripe = module.get(StripeService);
  });
  afterAll(() => module?.close());

  const paidSession = (userId: number) => {
    const id = `cs_${randomUUID()}`;
    jest.spyOn(stripe, 'constructEventFromWebhook').mockReturnValue({
      type: 'checkout.session.completed',
      data: { object: { id } },
    } as any);
    jest.spyOn(stripe, 'retreiveSession').mockResolvedValue({
      id,
      payment_status: 'paid',
      metadata: { clientId: String(userId) },
      amount_total: 500,
    } as any);
  };
  const deliver = () => payments.handleStripeWebhook('signature', {});
  const topUps = (userId: number) =>
    prisma.payment.count({ where: { userId } });

  it('should credit a session once when Stripe repeats the webhook', async () => {
    const user = await createUser(prisma, 0);
    paidSession(user.id);

    await deliver();
    await expect(deliver()).resolves.toBeUndefined();

    const { balance } = await prisma.user.findUnique({
      where: { id: user.id },
    });
    expect(balance).toBe(500);
    expect(await topUps(user.id)).toBe(1);
  });

  it('should credit a session once when two webhooks arrive together', async () => {
    const user = await createUser(prisma, 0);
    paidSession(user.id);

    await Promise.all([deliver(), deliver()]);

    const { balance } = await prisma.user.findUnique({
      where: { id: user.id },
    });
    expect(balance).toBe(500);
    expect(await topUps(user.id)).toBe(1);
  });

  it('should credit two different sessions of one user', async () => {
    const user = await createUser(prisma, 0);
    paidSession(user.id);
    await deliver();
    paidSession(user.id);
    await deliver();

    const { balance } = await prisma.user.findUnique({
      where: { id: user.id },
    });
    expect(balance).toBe(1000);
  });
});
