import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { Matcher } from './engine/matcher';
import { WriteQueue } from './persistence/writeQueue';
import { PubSubBus } from './redis/pubsub';
import { createAuthRouter } from './routes/auth';
import { createOrdersRouter } from './routes/orders';
import { createMarketRouter } from './routes/market';
import { createBenchmarkRouter } from './routes/benchmark';
import { config } from './config';

export interface AppContext {
  app: express.Express;
  prisma: PrismaClient;
  matcher: Matcher;
  writeQueue: WriteQueue;
  pubsub: PubSubBus;
}

export function createApp(deps: {
  prisma: PrismaClient;
  matcher: Matcher;
  writeQueue: WriteQueue;
  pubsub: PubSubBus;
}): AppContext {
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      symbols: deps.matcher.getSymbols(),
      writeQueueDepth: deps.writeQueue.getQueueDepth(),
    });
  });

  app.use('/auth', createAuthRouter(deps.prisma));
  app.use(
    '/orders',
    createOrdersRouter({
      prisma: deps.prisma,
      matcher: deps.matcher,
      writeQueue: deps.writeQueue,
      pubsub: deps.pubsub,
    })
  );
  app.use(
    '/',
    createMarketRouter({
      prisma: deps.prisma,
      matcher: deps.matcher,
      writeQueue: deps.writeQueue,
    })
  );
  app.use('/stats', createBenchmarkRouter());

  return {
    app,
    ...deps,
  };
}
