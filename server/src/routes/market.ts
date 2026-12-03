import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { Matcher } from '../engine/matcher';
import { WriteQueue } from '../persistence/writeQueue';

export interface MarketRouterDeps {
  prisma: PrismaClient;
  matcher: Matcher;
  writeQueue: WriteQueue;
}

export function createMarketRouter({
  prisma,
  matcher,
  writeQueue,
}: MarketRouterDeps): Router {
  const router = Router();

  router.get('/symbols', async (_req, res) => {
    try {
      const symbols = await prisma.symbol.findMany({ orderBy: { ticker: 'asc' } });
      res.json({ symbols });
    } catch (err) {
      console.error('[GET /symbols]', err);
      res.status(500).json({ error: 'Failed to load symbols' });
    }
  });

  router.get('/book/:symbol', (req, res) => {
    const symbol = String(req.params.symbol).trim().toUpperCase();
    if (!matcher.hasSymbol(symbol)) {
      res.status(404).json({ error: `Unknown symbol ${symbol}` });
      return;
    }

    const levels = Math.min(50, Math.max(1, Number(req.query.levels ?? 10) || 10));
    const snapshot = matcher.getDepth(symbol, levels);
    res.json(snapshot);
  });

  router.get('/trades/:symbol', async (req, res) => {
    try {
      const symbol = String(req.params.symbol).trim().toUpperCase();
      if (!matcher.hasSymbol(symbol)) {
        res.status(404).json({ error: `Unknown symbol ${symbol}` });
        return;
      }

      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50) || 50));
      const dbTrades = await prisma.trade.findMany({
        where: { symbol },
        orderBy: { executedAt: 'desc' },
        take: limit,
      });

      const merged = new Map<string, Record<string, unknown>>();
      for (const t of dbTrades) {
        merged.set(t.id, {
          id: t.id,
          symbol: t.symbol,
          buyOrderId: t.buyOrderId,
          sellOrderId: t.sellOrderId,
          price: t.price,
          qty: t.qty,
          executedAt: t.executedAt.getTime(),
        });
      }

      for (const pending of writeQueue.getPendingTradesForSymbol(symbol)) {
        merged.set(pending.id, {
          id: pending.id,
          symbol: pending.symbol,
          buyOrderId: pending.buyOrderId,
          sellOrderId: pending.sellOrderId,
          price: pending.price,
          qty: pending.qty,
          executedAt: pending.executedAt,
        });
      }

      const trades = Array.from(merged.values())
        .sort((a, b) => Number(b.executedAt) - Number(a.executedAt))
        .slice(0, limit);

      res.json({ symbol, trades });
    } catch (err) {
      console.error('[GET /trades/:symbol]', err);
      res.status(500).json({ error: 'Failed to load trades' });
    }
  });

  return router;
}
