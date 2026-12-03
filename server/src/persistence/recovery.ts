import { PrismaClient } from '@prisma/client';
import { DEFAULT_SYMBOLS, Matcher } from '../engine/matcher';

export interface RecoverySummary {
  symbolsLoaded: string[];
  openOrdersReplayed: number;
}

/**
 * Seeds default symbols if absent and rebuilds every in-memory OrderBook
 * by replaying OPEN and PARTIAL orders from PostgreSQL in sequence order.
 */
export async function recoverMatcherState(
  prisma: PrismaClient,
  matcher: Matcher
): Promise<RecoverySummary> {
  for (const sym of DEFAULT_SYMBOLS) {
    await prisma.symbol.upsert({
      where: { ticker: sym.ticker },
      update: {},
      create: { ticker: sym.ticker, name: sym.name },
    });
  }

  const symbols = await prisma.symbol.findMany();
  const symbolsLoaded: string[] = [];

  for (const sym of symbols) {
    const book = matcher.getOrCreateBook(sym.ticker);
    symbolsLoaded.push(sym.ticker);

    const maxSeqAgg = await prisma.order.aggregate({
      where: { symbol: sym.ticker },
      _max: { seq: true },
    });
    if (maxSeqAgg._max.seq) {
      book.setNextSeq(maxSeqAgg._max.seq + 1);
    }

    const latestTrade = await prisma.trade.findFirst({
      where: { symbol: sym.ticker },
      orderBy: { executedAt: 'desc' },
      select: { price: true },
    });
    if (latestTrade) {
      book.setLastPrice(latestTrade.price);
    }
  }

  const openOrders = await prisma.order.findMany({
    where: {
      status: { in: ['OPEN', 'PARTIAL'] },
    },
    orderBy: [{ symbol: 'asc' }, { seq: 'asc' }],
  });

  for (const row of openOrders) {
    matcher.replayOrder({
      id: row.id,
      userId: row.userId,
      symbol: row.symbol,
      side: row.side,
      type: row.type,
      price: row.price,
      qty: row.qty,
      filledQty: row.filledQty,
      seq: row.seq,
      createdAt: row.createdAt.getTime(),
    });
  }

  return {
    symbolsLoaded,
    openOrdersReplayed: openOrders.length,
  };
}
