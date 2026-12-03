import http from 'http';
import request from 'supertest';
import WebSocket from 'ws';
import { config } from '../src/config';
import { prisma } from '../src/db';
import { Matcher } from '../src/engine/matcher';
import { WriteQueue } from '../src/persistence/writeQueue';
import { recoverMatcherState } from '../src/persistence/recovery';
import { RedisPubSubBus } from '../src/redis/pubsub';
import { attachWebSocketServer } from '../src/ws/wsServer';
import { createApp } from '../src/app';

describe('Redis Pub/Sub + WebSocket Feed', () => {
  const matcher = new Matcher();
  const writeQueue = new WriteQueue(prisma, 10, 10);
  const pubsub = new RedisPubSubBus(config.redisUrl);
  const { app } = createApp({ prisma, matcher, writeQueue, pubsub });
  const server = http.createServer(app);
  const wss = attachWebSocketServer(server, pubsub, matcher);

  let port = 0;
  const email = `ws-tester-${Date.now()}@test.dev`;
  let token = '';
  let userId = '';

  beforeAll(async () => {
    await recoverMatcherState(prisma, matcher);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await writeQueue.flush();
    await prisma.user.deleteMany({ where: { email } });
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pubsub.close();
    await prisma.$disconnect();
  });

  test('streams book:INFY, trades:INFY, and user:{id} updates via Redis pub/sub', async () => {
    const reg = await request(app)
      .post('/auth/register')
      .send({ name: 'WS Trader', email, password: 'password123' });
    token = reg.body.token;
    userId = reg.body.user.id;

    const ws = new WebSocket(`ws://localhost:${port}/ws?token=${encodeURIComponent(token)}`);
    const received: Array<{ channel: string; payload: { type: string; data: unknown } }> = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'subscribe', channels: ['book:INFY', 'trades:INFY'] }));
        setTimeout(resolve, 150);
      });
      ws.on('error', reject);
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString());
        if (parsed.channel) {
          received.push(parsed);
        }
      });
    });

    // Place a sell then a crossing buy
    const sell = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 1525, qty: 5 });
    expect(sell.status).toBe(201);

    const buy = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ symbol: 'INFY', side: 'BUY', type: 'LIMIT', price: 1525, qty: 5 });
    expect(buy.status).toBe(201);

    // Wait briefly for Redis pub/sub roundtrip
    await new Promise((r) => setTimeout(r, 200));
    ws.close();

    const channels = new Set(received.map((m) => m.channel));
    expect(channels.has('book:INFY')).toBe(true);
    expect(channels.has('trades:INFY')).toBe(true);
    expect(channels.has(`user:${userId}`)).toBe(true);

    await writeQueue.flush();
  });
});
