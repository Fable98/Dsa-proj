import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { Matcher } from '../engine/matcher';
import { OrderType, Side } from '../engine/types';
import { WriteQueue } from '../persistence/writeQueue';
import { PubSubBus } from '../redis/pubsub';
import { requireAuth } from '../middleware/auth';

const VALID_SIDES = new Set<Side>(['BUY', 'SELL']);
const VALID_TYPES = new Set<OrderType>(['LIMIT', 'MARKET', 'IOC']);

export interface OrdersRouterDeps {
  prisma: PrismaClient;
  matcher: Matcher;
  writeQueue: WriteQueue;
  pubsub: PubSubBus;
}

export function createOrdersRouter({
  prisma,
  matcher,
  writeQueue,
  pubsub,
}: OrdersRouterDeps): Router {
  const router = Router();

  router.post('/', requireAuth, async (req, res) => {
    try {
      const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
      const side = String(req.body?.side ?? '').trim().toUpperCase() as Side;
      const type = String(req.body?.type ?? 'LIMIT').trim().toUpperCase() as OrderType;
      const qty = Number(req.body?.qty);
      const price = type === 'MARKET' ? 0 : Number(req.body?.price);

      if (!symbol || !matcher.hasSymbol(symbol)) {
        res.status(400).json({ error: `Unsupported symbol: ${symbol || 'empty'}` });
        return;
      }
      if (!VALID_SIDES.has(side)) {
        res.status(400).json({ error: 'side must be BUY or SELL' });
        return;
      }
      if (!VALID_TYPES.has(type)) {
        res.status(400).json({ error: 'type must be LIMIT, MARKET, or IOC' });
        return;
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        res.status(400).json({ error: 'qty must be a positive integer' });
        return;
      }
      if (type !== 'MARKET' && (!Number.isFinite(price) || price <= 0)) {
        res.status(400).json({ error: 'price must be a positive number for LIMIT and IOC orders' });
        return;
      }

      const result = matcher.placeOrder({
        userId: req.user!.id,
        symbol,
        side,
        type,
        price,
        qty,
      });

      // Offload Postgres persistence to async batch queue (hot path stays in-memory)
      writeQueue.enqueueMatch(result);

      // Broadcast updates over Redis pub/sub -> WebSockets
      const snapshot = matcher.getDepth(symbol, 10);
      await pubsub.publish(`book:${symbol}`, { type: 'book', data: snapshot });

      if (result.trades.length > 0) {
        await pubsub.publish(`trades:${symbol}`, { type: 'trades', data: result.trades });
      }

      const notifiedUsers = new Set<string>();
      const emitUserUpdate = async (order: typeof result.order) => {
        if (!notifiedUsers.has(order.userId)) {
          notifiedUsers.add(order.userId);
        }
        await pubsub.publish(`user:${order.userId}`, {
          type: 'order_update',
          data: order,
        });
      };

      await emitUserUpdate(result.order);
      for (const resting of result.affectedRestingOrders) {
        await emitUserUpdate(resting);
      }

      res.status(201).json({
        order: result.order,
        trades: result.trades,
      });
    } catch (err) {
      console.error('[POST /orders]', err);
      res.status(500).json({ error: 'Failed to place order' });
    }
  });

  router.delete('/:id', requireAuth, async (req, res) => {
    try {
      const id = String(req.params.id);

      // Locate order in memory first, then pending write queue, then Postgres
      let targetSymbol: string | undefined;
      let ownerId: string | undefined;
      let currentStatus: string | undefined;

      for (const sym of matcher.getSymbols()) {
        const active = matcher.getOrder(sym, id);
        if (active) {
          targetSymbol = sym;
          ownerId = active.userId;
          currentStatus = active.status;
          break;
        }
      }

      if (!targetSymbol) {
        const pending = writeQueue.getPendingOrder(id);
        if (pending) {
          targetSymbol = pending.symbol;
          ownerId = pending.userId;
          currentStatus = pending.status;
        } else {
          const dbOrder = await prisma.order.findUnique({ where: { id } });
          if (dbOrder) {
            targetSymbol = dbOrder.symbol;
            ownerId = dbOrder.userId;
            currentStatus = dbOrder.status;
          }
        }
      }

      if (!targetSymbol || !ownerId) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      if (ownerId !== req.user!.id) {
        res.status(403).json({ error: 'You can only cancel your own orders' });
        return;
      }

      if (currentStatus === 'FILLED' || currentStatus === 'CANCELLED') {
        res.status(409).json({ error: `Order is already ${currentStatus}` });
        return;
      }

      const cancelRes = matcher.cancelOrder(targetSymbol, id);
      if (!cancelRes.cancelled || !cancelRes.order) {
        res.status(409).json({ error: cancelRes.reason ?? 'Order could not be cancelled' });
        return;
      }

      writeQueue.enqueueCancel(cancelRes.order);

      const snapshot = matcher.getDepth(targetSymbol, 10);
      await pubsub.publish(`book:${targetSymbol}`, { type: 'book', data: snapshot });
      await pubsub.publish(`user:${req.user!.id}`, {
        type: 'order_update',
        data: cancelRes.order,
      });

      res.json({ order: cancelRes.order });
    } catch (err) {
      console.error('[DELETE /orders/:id]', err);
      res.status(500).json({ error: 'Failed to cancel order' });
    }
  });

  router.get('/mine', requireAuth, async (req, res) => {
    try {
      const symbolFilter = req.query.symbol
        ? String(req.query.symbol).trim().toUpperCase()
        : undefined;

      const dbOrders = await prisma.order.findMany({
        where: {
          userId: req.user!.id,
          ...(symbolFilter ? { symbol: symbolFilter } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      // Overlay any queued-but-unflushed orders for instant read-your-writes consistency
      const merged = new Map<string, Record<string, unknown>>();
      for (const o of dbOrders) {
        merged.set(o.id, {
          id: o.id,
          userId: o.userId,
          symbol: o.symbol,
          side: o.side,
          type: o.type,
          price: o.price,
          qty: o.qty,
          filledQty: o.filledQty,
          remainingQty: o.qty - o.filledQty,
          status: o.status,
          seq: o.seq,
          createdAt: o.createdAt.getTime(),
        });
      }

      for (const pending of writeQueue.getPendingOrdersForUser(req.user!.id)) {
        if (symbolFilter && pending.symbol !== symbolFilter) continue;
        merged.set(pending.id, {
          id: pending.id,
          userId: pending.userId,
          symbol: pending.symbol,
          side: pending.side,
          type: pending.type,
          price: pending.price,
          qty: pending.qty,
          filledQty: pending.filledQty,
          remainingQty: pending.remainingQty,
          status: pending.status,
          seq: pending.seq,
          createdAt: pending.createdAt,
        });
      }

      const orders = Array.from(merged.values()).sort(
        (a, b) => Number(b.createdAt) - Number(a.createdAt)
      );

      res.json({ orders });
    } catch (err) {
      console.error('[GET /orders/mine]', err);
      res.status(500).json({ error: 'Failed to fetch orders' });
    }
  });

  return router;
}
