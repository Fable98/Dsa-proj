import { PrismaClient } from '@prisma/client';
import { MatchResult, Order, Trade } from '../engine/types';

type QueueItem =
  | { kind: 'match'; result: MatchResult }
  | { kind: 'cancel'; order: Order };

/**
 * Asynchronous batching write queue that keeps PostgreSQL off the matching hot path.
 * Preserves strict FIFO ordering so inserts always commit before subsequent updates.
 */
export class WriteQueue {
  private queue: QueueItem[] = [];
  private flushing = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private drainWaiters: Array<() => void> = [];

  // In-flight / queued snapshots for instant read-your-writes before DB commit completes
  private readonly pendingOrders = new Map<string, Order>();
  private readonly pendingTrades: Trade[] = [];

  constructor(
    private readonly prisma: PrismaClient,
    private readonly batchSize = 50,
    private readonly flushIntervalMs = 25
  ) {}

  enqueueMatch(result: MatchResult): void {
    this.pendingOrders.set(result.order.id, { ...result.order });
    for (const resting of result.affectedRestingOrders) {
      this.pendingOrders.set(resting.id, { ...resting });
    }
    for (const trade of result.trades) {
      this.pendingTrades.push(trade);
    }

    this.queue.push({ kind: 'match', result });
    this.scheduleFlush();
  }

  enqueueCancel(order: Order): void {
    this.pendingOrders.set(order.id, { ...order });
    this.queue.push({ kind: 'cancel', order: { ...order } });
    this.scheduleFlush();
  }

  getPendingOrder(orderId: string): Order | undefined {
    return this.pendingOrders.get(orderId);
  }

  getPendingOrdersForUser(userId: string): Order[] {
    const out: Order[] = [];
    for (const order of this.pendingOrders.values()) {
      if (order.userId === userId) out.push(order);
    }
    return out;
  }

  getPendingTradesForSymbol(symbol: string): Trade[] {
    const upper = symbol.toUpperCase();
    return this.pendingTrades.filter((t) => t.symbol === upper);
  }

  getQueueDepth(): number {
    return this.queue.length;
  }

  async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (!this.flushing && this.queue.length === 0) {
      return;
    }

    return new Promise<void>((resolve) => {
      this.drainWaiters.push(resolve);
      void this.processQueue();
    });
  }

  private scheduleFlush(): void {
    if (this.flushing) return;
    if (this.queue.length >= this.batchSize) {
      if (this.flushTimer) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      void this.processQueue();
      return;
    }
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        void this.processQueue();
      }, this.flushIntervalMs);
    }
  }

  private async processQueue(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;

    try {
      while (this.queue.length > 0) {
        const batch = this.queue.splice(0, this.batchSize);
        await this.persistBatch(batch);
      }
    } catch (err) {
      console.error('[WriteQueue] Failed to persist batch:', err);
    } finally {
      this.flushing = false;
      if (this.queue.length > 0) {
        this.scheduleFlush();
      } else {
        const waiters = this.drainWaiters.splice(0, this.drainWaiters.length);
        for (const resolve of waiters) resolve();
      }
    }
  }

  private async persistBatch(batch: QueueItem[]): Promise<void> {
    const committedOrderIds = new Set<string>();
    const committedTradeIds = new Set<string>();

    await this.prisma.$transaction(async (tx) => {
      for (const item of batch) {
        if (item.kind === 'match') {
          const { order, trades, affectedRestingOrders } = item.result;

          await tx.order.create({
            data: {
              id: order.id,
              userId: order.userId,
              symbol: order.symbol,
              side: order.side,
              type: order.type,
              price: order.price,
              qty: order.qty,
              filledQty: order.filledQty,
              status: order.status,
              seq: order.seq,
              createdAt: new Date(order.createdAt),
            },
          });
          committedOrderIds.add(order.id);

          for (const resting of affectedRestingOrders) {
            await tx.order.update({
              where: { id: resting.id },
              data: {
                filledQty: resting.filledQty,
                status: resting.status,
              },
            });
            committedOrderIds.add(resting.id);
          }

          if (trades.length > 0) {
            await tx.trade.createMany({
              data: trades.map((t) => ({
                id: t.id,
                symbol: t.symbol,
                buyOrderId: t.buyOrderId,
                sellOrderId: t.sellOrderId,
                price: t.price,
                qty: t.qty,
                executedAt: new Date(t.executedAt),
              })),
            });
            for (const t of trades) committedTradeIds.add(t.id);
          }
        } else {
          await tx.order.update({
            where: { id: item.order.id },
            data: {
              status: 'CANCELLED',
            },
          });
          committedOrderIds.add(item.order.id);
        }
      }
    });

    // Clear committed snapshots only if no newer queued item overwrote them
    const stillQueuedOrderIds = new Set<string>();
    for (const item of this.queue) {
      if (item.kind === 'match') {
        stillQueuedOrderIds.add(item.result.order.id);
        for (const r of item.result.affectedRestingOrders) stillQueuedOrderIds.add(r.id);
      } else {
        stillQueuedOrderIds.add(item.order.id);
      }
    }

    for (const id of committedOrderIds) {
      if (!stillQueuedOrderIds.has(id)) {
        this.pendingOrders.delete(id);
      }
    }

    if (committedTradeIds.size > 0) {
      for (let i = this.pendingTrades.length - 1; i >= 0; i--) {
        if (committedTradeIds.has(this.pendingTrades[i].id)) {
          this.pendingTrades.splice(i, 1);
        }
      }
    }
  }
}
