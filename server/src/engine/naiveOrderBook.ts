import { randomUUID } from 'crypto';
import {
  CancelResult,
  DepthLevel,
  IOrderBook,
  MatchResult,
  Order,
  OrderBookSnapshot,
  PlaceOrderInput,
  Trade,
} from './types';

function normalizePrice(price: number): number {
  return Math.round(price * 100) / 100;
}

/**
 * Naive O(n) sorted-array order book used as a baseline against IndexedHeap O(log n).
 * Maintains bids sorted descending by priority at the tail (so best bid is popped in O(1)
 * or scanned from head/tail), or sorted with highest priority at index 0 via splice.
 * Insertion and arbitrary cancel both shift O(n) array elements.
 */
export class NaiveOrderBook implements IOrderBook {
  // Stored in ascending priority order? Let's keep highest priority at index 0
  // so matching peeks index 0 / shifts, and insertion + cancel splice O(n).
  // Actually storing highest priority at the END lets pop() be O(1) while insertion & cancel
  // remain O(n) via binary search + Array.splice (best possible sorted-array baseline!).
  private readonly bids: Order[] = [];
  private readonly asks: Order[] = [];
  private readonly orders = new Map<string, Order>();

  private nextSeq = 1;
  private tradeSeq = 1;
  private lastPrice: number | null = null;

  constructor(
    public readonly symbol: string,
    private readonly useFastIds = false
  ) {}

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
      id: input.id ?? (this.useFastIds ? `${this.symbol}-NO-${seq}` : randomUUID()),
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
    const oppositeArr = order.side === 'BUY' ? this.asks : this.bids;

    while (order.remainingQty > 0 && oppositeArr.length > 0) {
      const resting = oppositeArr[oppositeArr.length - 1];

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

      if (resting.remainingQty === 0) {
        resting.status = 'FILLED';
        oppositeArr.pop();
        this.orders.delete(resting.id);
      } else {
        resting.status = 'PARTIAL';
      }

      affectedRestingOrders.push(resting);
      this.lastPrice = tradePrice;

      trades.push({
        id: this.useFastIds ? `${this.symbol}-NT-${this.tradeSeq++}` : randomUUID(),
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
      this.insertSorted(order);
      this.orders.set(order.id, order);
    } else {
      order.status = 'CANCELLED';
    }

    return { order, trades, affectedRestingOrders };
  }

  cancelOrder(orderId: string): CancelResult {
    const order = this.orders.get(orderId);
    if (!order) {
      return { cancelled: false, reason: 'Order not found or already closed' };
    }

    const arr = order.side === 'BUY' ? this.bids : this.asks;
    // Linear scan + O(n) splice
    const idx = arr.findIndex((o) => o.id === orderId);
    if (idx !== -1) {
      arr.splice(idx, 1);
    }
    this.orders.delete(orderId);
    order.status = 'CANCELLED';

    return { cancelled: true, order };
  }

  getDepth(levels = 10): OrderBookSnapshot {
    const bidMap = new Map<number, { qty: number; count: number }>();
    for (let i = this.bids.length - 1; i >= 0; i--) {
      const o = this.bids[i];
      const e = bidMap.get(o.price);
      if (e) {
        e.qty += o.remainingQty;
        e.count += 1;
      } else {
        if (bidMap.size >= levels) break;
        bidMap.set(o.price, { qty: o.remainingQty, count: 1 });
      }
    }

    const askMap = new Map<number, { qty: number; count: number }>();
    for (let i = this.asks.length - 1; i >= 0; i--) {
      const o = this.asks[i];
      const e = askMap.get(o.price);
      if (e) {
        e.qty += o.remainingQty;
        e.count += 1;
      } else {
        if (askMap.size >= levels) break;
        askMap.set(o.price, { qty: o.remainingQty, count: 1 });
      }
    }

    const bids: DepthLevel[] = Array.from(bidMap.entries()).map(([price, agg]) => ({
      price,
      qty: agg.qty,
      orderCount: agg.count,
    }));
    const asks: DepthLevel[] = Array.from(askMap.entries()).map(([price, agg]) => ({
      price,
      qty: agg.qty,
      orderCount: agg.count,
    }));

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

  private insertSorted(order: Order): void {
    // Keep highest-priority order at the END of the array (index length - 1).
    const arr = order.side === 'BUY' ? this.bids : this.asks;
    const cmp =
      order.side === 'BUY'
        ? (a: Order, b: Order) => (a.price !== b.price ? a.price - b.price : b.seq - a.seq)
        : (a: Order, b: Order) => (a.price !== b.price ? b.price - a.price : b.seq - a.seq);

    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cmp(arr[mid], order) <= 0) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    arr.splice(lo, 0, order);
  }
}
