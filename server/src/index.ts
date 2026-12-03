import http from 'http';
import { config } from './config';
import { prisma } from './db';
import { Matcher } from './engine/matcher';
import { WriteQueue } from './persistence/writeQueue';
import { recoverMatcherState } from './persistence/recovery';
import { RedisPubSubBus } from './redis/pubsub';
import { attachWebSocketServer } from './ws/wsServer';
import { createApp } from './app';

async function main() {
  const matcher = new Matcher();
  const writeQueue = new WriteQueue(prisma);
  const pubsub = new RedisPubSubBus(config.redisUrl);

  const recovery = await recoverMatcherState(prisma, matcher);
  console.log(
    `[Startup] Recovered ${recovery.openOrdersReplayed} open orders across symbols: ${recovery.symbolsLoaded.join(', ')}`
  );

  const { app } = createApp({ prisma, matcher, writeQueue, pubsub });
  const server = http.createServer(app);
  attachWebSocketServer(server, pubsub, matcher);

  server.listen(config.port, () => {
    console.log(`[Server] Listening on http://localhost:${config.port} (WS at /ws)`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    server.close();
    await writeQueue.flush();
    await pubsub.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
