import { randomUUID } from 'crypto';
import { IndexedHeap } from './heap';
import {
  CancelResult,
  DepthLevel,
  IOrderBook,
  MatchResult,
  Order,
  OrderBookSnapshot,
  PlaceOrderInput,
  Side,
  Trade,
} from './types';

function normalizePrice(price: number): number {
  return Math.round(price * 100) / 100;
}

export class OrderBook implements IOrderBook {
  // Max-heap by price; ties broken by earliest sequence number (price-time priority)
  private readonly bids = new IndexedHeap<Order>((a, b) =>
    b.price !== a.price ? b.price - a.price : a.seq - b.seq
  );

  // Min-heap by price; ties broken by earliest sequence number (price-time priority)
  private readonly asks = new IndexedHeap<Order>((a, b) =>
    a.price !== b.price ? a.price - b.price : a.seq - b.seq
  );

  // O(1) lookup for active resting orders
  private readonly orders = new Map<string, Order>();

  // Incremental price-level aggregations for fast O(levels log levels) snapshots
  private readonly bidLevels = new Map<number, { qty: number; count: number }>();
  private readonly askLevels = new Map<number, { qty: number; count: number }>();

  private nextSeq = 1;
  private tradeSeq = 1;
  private lastPrice: number | null = null;

  constructor(
    public readonly symbol: string,
    private readonly useFastIds = false
  ) {}

  getNextSeq(): number {
    return this.nextSeq;
  }

  setNextSeq(seq: number): void {
    if (seq > this.nextSeq) {
      this.nextSeq = seq;
    }
  }

  setLastPrice(price: number | null): void {
    this.lastPrice = price;
  }

  getActiveOrderCount(): number {
    return this.orders.size;
  }

  getOrder(orderId: string): Order | undefined {
    return this.orders.get(orderId);
  }

  placeOrder(input: PlaceOrderInput): MatchResult {
    if (!Number.isInteger(input.qty) || input.qty <= 0) {
      throw new Error('Order quantity must be a positive integer');
    }

    const price = input.type === 'MARKET' ? 0 : normalizePrice(input.price);
    if (input.type !== 'MARKET' && (!Number.isFinite(price) || price <= 0)) {
      throw new Error('Limit and IOC orders require a positive price');
    }

    const seq = input.seq ?? this.nextSeq++;
    if (seq >= this.nextSeq) {
      this.nextSeq = seq + 1;
    }

    const filledQty = input.filledQty ?? 0;
    const order: Order = {
      id: input.id ?? this.generateOrderId(seq),
      userId: input.userId,
      symbol: this.symbol,
      side: input.side,
      type: input.type,
      price,
      qty: input.qty,
      filledQty,
      remainingQty: input.qty - filledQty,
      status: filledQty > 0 ? 'PARTIAL' : 'OPEN',
      seq,
      heapIdx: -1,
      createdAt: input.createdAt ?? Date.now(),
    };

    const trades: Trade[] = [];
    const affectedRestingOrders: Order[] = [];

    const oppositeHeap = order.side === 'BUY' ? this.asks : this.bids;

    while (order.remainingQty > 0) {
      const resting = oppositeHeap.peek();
      if (!resting) break;

      if (order.type !== 'MARKET') {
        const crosses =
          order.side === 'BUY' ? resting.price <= order.price : resting.price >= order.price;
        if (!crosses) break;
      }

      const fillQty = Math.min(order.remainingQty, resting.remainingQty);
      const tradePrice = resting.price;

      order.filledQty += fillQty;
      order.remainingQty -= fillQty;

      resting.filledQty += fillQty;
      resting.remainingQty -= fillQty;

      const restingFullyFilled = resting.remainingQty === 0;
      this.decrementLevel(resting.side, resting.price, fillQty, restingFullyFilled);

      if (restingFullyFilled) {
        resting.status = 'FILLED';
        oppositeHeap.pop();
        this.orders.delete(resting.id);
      } else {
        resting.status = 'PARTIAL';
      }

      affectedRestingOrders.push(resting);
      this.lastPrice = tradePrice;

      trades.push({
        id: this.generateTradeId(),
        symbol: this.symbol,
        buyOrderId: order.side === 'BUY' ? order.id : resting.id,
        sellOrderId: order.side === 'SELL' ? order.id : resting.id,
        buyUserId: order.side === 'BUY' ? order.userId : resting.userId,
        sellUserId: order.side === 'SELL' ? order.userId : resting.userId,
        price: tradePrice,
        qty: fillQty,
        executedAt: Date.now(),
      });
    }

    if (order.remainingQty === 0) {
      order.status = 'FILLED';
    } else if (order.type === 'LIMIT') {
      order.status = order.filledQty > 0 ? 'PARTIAL' : 'OPEN';
      this.restOrder(order);
    } else {
      // MARKET and IOC discard any unfilled remainder immediately
      order.status = 'CANCELLED';
    }

    return { order, trades, affectedRestingOrders };
  }

  /**
   * Replays an already-persisted OPEN or PARTIAL order directly onto the heap during recovery.
   */
  replayOrder(input: PlaceOrderInput): Order {
    const price = normalizePrice(input.price);
    const filledQty = input.filledQty ?? 0;
    const remainingQty = input.qty - filledQty;
    const seq = input.seq ?? this.nextSeq++;
    if (seq >= this.nextSeq) {
      this.nextSeq = seq + 1;
    }

    const order: Order = {
      id: input.id ?? this.generateOrderId(seq),
      userId: input.userId,
      symbol: this.symbol,
      side: input.side,
      type: input.type,
      price,
      qty: input.qty,
      filledQty,
      remainingQty,
      status: filledQty > 0 ? 'PARTIAL' : 'OPEN',
      seq,
      heapIdx: -1,
      createdAt: input.createdAt ?? Date.now(),
    };

    if (remainingQty > 0) {
      this.restOrder(order);
    }

    return order;
  }

  cancelOrder(orderId: string): CancelResult {
    const order = this.orders.get(orderId);
    if (!order) {
      return { cancelled: false, reason: 'Order not found or already closed' };
    }

    const heap = order.side === 'BUY' ? this.bids : this.asks;
    heap.removeAt(order.heapIdx);
    this.orders.delete(orderId);
    this.decrementLevel(order.side, order.price, order.remainingQty, true);
    order.status = 'CANCELLED';

    return { cancelled: true, order };
  }

  getDepth(levels = 10): OrderBookSnapshot {
    const bids: DepthLevel[] = Array.from(this.bidLevels.entries())
      .sort((a, b) => b[0] - a[0])
      .slice(0, levels)
      .map(([price, agg]) => ({ price, qty: agg.qty, orderCount: agg.count }));

    const asks: DepthLevel[] = Array.from(this.askLevels.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(0, levels)
      .map(([price, agg]) => ({ price, qty: agg.qty, orderCount: agg.count }));

    const bestBid = bids[0]?.price ?? null;
    const bestAsk = asks[0]?.price ?? null;
    const spread =
      bestBid !== null && bestAsk !== null ? normalizePrice(bestAsk - bestBid) : null;

    return {
      symbol: this.symbol,
      bids,
      asks,
      bestBid,
      bestAsk,
      spread,
      lastPrice: this.lastPrice,
      timestamp: Date.now(),
    };
  }

  clear(): void {
    this.bids.clear();
    this.asks.clear();
    this.orders.clear();
    this.bidLevels.clear();
    this.askLevels.clear();
    this.nextSeq = 1;
    this.tradeSeq = 1;
    this.lastPrice = null;
  }

  private restOrder(order: Order): void {
    const heap = order.side === 'BUY' ? this.bids : this.asks;
    heap.push(order);
    this.orders.set(order.id, order);
    this.incrementLevel(order.side, order.price, order.remainingQty);
  }

  private incrementLevel(side: Side, price: number, qty: number): void {
    const map = side === 'BUY' ? this.bidLevels : this.askLevels;
    const entry = map.get(price);
    if (entry) {
      entry.qty += qty;
      entry.count += 1;
    } else {
      map.set(price, { qty, count: 1 });
    }
  }

  private decrementLevel(side: Side, price: number, qty: number, removeOrder: boolean): void {
    const map = side === 'BUY' ? this.bidLevels : this.askLevels;
    const entry = map.get(price);
    if (!entry) return;

    entry.qty -= qty;
    if (removeOrder) {
      entry.count -= 1;
    }

    if (entry.qty <= 0 || entry.count <= 0) {
      map.delete(price);
    }
  }

  private generateOrderId(seq: number): string {
    return this.useFastIds ? `${this.symbol}-O-${seq}` : randomUUID();
  }

  private generateTradeId(): string {
    return this.useFastIds ? `${this.symbol}-T-${this.tradeSeq++}` : randomUUID();
  }
}
