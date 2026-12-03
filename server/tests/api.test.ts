import request from 'supertest';
import { prisma } from '../src/db';
import { Matcher } from '../src/engine/matcher';
import { WriteQueue } from '../src/persistence/writeQueue';
import { recoverMatcherState } from '../src/persistence/recovery';
import { InMemoryPubSubBus } from '../src/redis/pubsub';
import { createApp } from '../src/app';

describe('API, Persistence & Recovery Integration', () => {
  const matcher = new Matcher();
  const writeQueue = new WriteQueue(prisma, 20, 10);
  const pubsub = new InMemoryPubSubBus();
  const { app } = createApp({ prisma, matcher, writeQueue, pubsub });

  const testRunId = Date.now();
  const sellerEmail = `seller-${testRunId}@test.dev`;
  const buyerEmail = `buyer-${testRunId}@test.dev`;

  let sellerToken = '';
  let buyerToken = '';

  beforeAll(async () => {
    await recoverMatcherState(prisma, matcher);
  });

  afterAll(async () => {
    await writeQueue.flush();
    await prisma.user.deleteMany({
      where: { email: { in: [sellerEmail, buyerEmail] } },
    });
    await pubsub.close();
    await prisma.$disconnect();
  });

  test('registers users, places matching orders, cancels own order, and recovers state from Postgres', async () => {
    const regSeller = await request(app)
      .post('/auth/register')
      .send({ name: 'Seller One', email: sellerEmail, password: 'password123' });
    expect(regSeller.status).toBe(201);
    sellerToken = regSeller.body.token;

    const regBuyer = await request(app)
      .post('/auth/register')
      .send({ name: 'Buyer One', email: buyerEmail, password: 'password123' });
    expect(regBuyer.status).toBe(201);
    buyerToken = regBuyer.body.token;

    // Seller places two resting asks on INFY
    const ask1 = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 1500, qty: 10 });
    expect(ask1.status).toBe(201);
    expect(ask1.body.order.status).toBe('OPEN');

    const ask2 = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 1510, qty: 15 });
    expect(ask2.status).toBe(201);

    // Buyer crosses ask1 partially (qty 6 of 10)
    const buy1 = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ symbol: 'INFY', side: 'BUY', type: 'LIMIT', price: 1505, qty: 6 });
    expect(buy1.status).toBe(201);
    expect(buy1.body.trades).toHaveLength(1);
    expect(buy1.body.trades[0].price).toBe(1500);
    expect(buy1.body.trades[0].qty).toBe(6);
    expect(buy1.body.order.status).toBe('FILLED');

    // Buyer cannot cancel seller's order
    const badCancel = await request(app)
      .delete(`/orders/${ask2.body.order.id}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(badCancel.status).toBe(403);

    // Seller cancels ask2
    const goodCancel = await request(app)
      .delete(`/orders/${ask2.body.order.id}`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(goodCancel.status).toBe(200);
    expect(goodCancel.body.order.status).toBe('CANCELLED');

    // Buyer cannot cancel already-filled buy1
    const filledCancel = await request(app)
      .delete(`/orders/${buy1.body.order.id}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(filledCancel.status).toBe(409);

    // Check book snapshot and my orders
    const bookRes = await request(app).get('/book/INFY');
    expect(bookRes.status).toBe(200);
    expect(bookRes.body.asks).toEqual([{ price: 1500, qty: 4, orderCount: 1 }]);

    const myOrders = await request(app)
      .get('/orders/mine')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(myOrders.status).toBe(200);
    expect(myOrders.body.orders.length).toBeGreaterThanOrEqual(2);

    // Flush write queue and simulate restart recovery into a fresh Matcher instance
    await writeQueue.flush();
    const recoveredMatcher = new Matcher();
    await recoverMatcherState(prisma, recoveredMatcher);

    const recoveredBook = recoveredMatcher.getDepth('INFY');
    expect(recoveredBook.asks).toEqual([{ price: 1500, qty: 4, orderCount: 1 }]);

    // Clean up remaining open order ask1 so DB stays clean for future runs
    const cleanupCancel = await request(app)
      .delete(`/orders/${ask1.body.order.id}`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(cleanupCancel.status).toBe(200);
    await writeQueue.flush();
  });

  test('GET /stats/benchmark returns heap vs naive metrics', async () => {
    const res = await request(app).get('/stats/benchmark?count=2000&compare=true');
    expect(res.status).toBe(200);
    expect(res.body.heap.orderCount).toBe(2000);
    expect(res.body.naive.orderCount).toBe(2000);
    expect(res.body.heap.ordersPerSec).toBeGreaterThan(0);
  });
});
