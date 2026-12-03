import { IndexedHeap } from '../src/engine/heap';
import { OrderBook } from '../src/engine/orderBook';
import { NaiveOrderBook } from '../src/engine/naiveOrderBook';
import { Matcher } from '../src/engine/matcher';

describe('IndexedHeap', () => {
  test('maintains min-heap invariant and accurate heapIdx across middle removals', () => {
    interface Node {
      val: number;
      heapIdx: number;
    }

    const heap = new IndexedHeap<Node>((a, b) => a.val - b.val);
    const nodes: Node[] = [50, 20, 40, 10, 30, 60, 5, 25, 35, 15].map((val) => ({
      val,
      heapIdx: -1,
    }));

    for (const node of nodes) {
      heap.push(node);
    }

    // Verify heapIdx matches actual array position
    heap.items().forEach((item, idx) => {
      expect(item.heapIdx).toBe(idx);
    });

    // Remove middle elements that force both siftUp and siftDown cases
    const removed20 = heap.removeAt(nodes[1].heapIdx);
    expect(removed20?.val).toBe(20);
    expect(removed20?.heapIdx).toBe(-1);

    const removed35 = heap.removeAt(nodes[8].heapIdx);
    expect(removed35?.val).toBe(35);

    const removed50 = heap.removeAt(nodes[0].heapIdx);
    expect(removed50?.val).toBe(50);

    heap.items().forEach((item, idx) => {
      expect(item.heapIdx).toBe(idx);
    });

    const popped: number[] = [];
    while (heap.size > 0) {
      popped.push(heap.pop()!.val);
    }
    expect(popped).toEqual([5, 10, 15, 25, 30, 40, 60]);
  });
});

describe('OrderBook Matching Engine', () => {
  test('enforces price-time priority (best price first, earliest seq breaks ties)', () => {
    const book = new OrderBook('INFY');

    const sell1 = book.placeOrder({
      userId: 'u1',
      symbol: 'INFY',
      side: 'SELL',
      type: 'LIMIT',
      price: 1500,
      qty: 10,
    }).order;
    const sell2 = book.placeOrder({
      userId: 'u2',
      symbol: 'INFY',
      side: 'SELL',
      type: 'LIMIT',
      price: 1500,
      qty: 10,
    }).order;
    const sellBetter = book.placeOrder({
      userId: 'u3',
      symbol: 'INFY',
      side: 'SELL',
      type: 'LIMIT',
      price: 1495,
      qty: 5,
    }).order;

    // Incoming buy crosses both 1495 and first 1500 order
    const res = book.placeOrder({
      userId: 'buyer',
      symbol: 'INFY',
      side: 'BUY',
      type: 'LIMIT',
      price: 1505,
      qty: 12,
    });

    expect(res.trades).toHaveLength(2);
    // First trade hits 1495 (better price) at resting price 1495
    expect(res.trades[0].sellOrderId).toBe(sellBetter.id);
    expect(res.trades[0].price).toBe(1495);
    expect(res.trades[0].qty).toBe(5);

    // Second trade hits sell1 (seq earlier than sell2) at resting price 1500
    expect(res.trades[1].sellOrderId).toBe(sell1.id);
    expect(res.trades[1].price).toBe(1500);
    expect(res.trades[1].qty).toBe(7);

    expect(res.order.status).toBe('FILLED');
    expect(sell1.status).toBe('PARTIAL');
    expect(sell1.remainingQty).toBe(3);
    expect(sell2.status).toBe('OPEN');
    expect(sell2.remainingQty).toBe(10);
  });

  test('handles partial fills and removes order at zero remaining qty', () => {
    const book = new OrderBook('TCS');

    const ask = book.placeOrder({
      userId: 'seller',
      symbol: 'TCS',
      side: 'SELL',
      type: 'LIMIT',
      price: 3800,
      qty: 50,
    }).order;

    const buy1 = book.placeOrder({
      userId: 'b1',
      symbol: 'TCS',
      side: 'BUY',
      type: 'LIMIT',
      price: 3800,
      qty: 20,
    });
    expect(buy1.order.status).toBe('FILLED');
    expect(ask.status).toBe('PARTIAL');
    expect(ask.filledQty).toBe(20);
    expect(ask.remainingQty).toBe(30);
    expect(book.getActiveOrderCount()).toBe(1);

    const buy2 = book.placeOrder({
      userId: 'b2',
      symbol: 'TCS',
      side: 'BUY',
      type: 'LIMIT',
      price: 3800,
      qty: 40,
    });
    expect(buy2.trades).toHaveLength(1);
    expect(buy2.trades[0].qty).toBe(30);
    expect(ask.status).toBe('FILLED');
    expect(ask.remainingQty).toBe(0);
    expect(ask.heapIdx).toBe(-1);

    // Remainder of buy2 (10) rests on bids
    expect(buy2.order.status).toBe('PARTIAL');
    expect(buy2.order.remainingQty).toBe(10);
    expect(book.getActiveOrderCount()).toBe(1);
    expect(book.getDepth().bestBid).toBe(3800);
    expect(book.getDepth().bestAsk).toBeNull();
  });

  test('cancels a middle-of-heap order in O(log n) while preserving remaining priority', () => {
    const book = new OrderBook('RELIANCE');
    const prices = [2400, 2450, 2420, 2480, 2410, 2460, 2430];
    const placed = prices.map((price, i) =>
      book.placeOrder({
        userId: `u${i}`,
        symbol: 'RELIANCE',
        side: 'BUY',
        type: 'LIMIT',
        price,
        qty: 10,
      }).order
    );

    // Cancel middle-ranked bid (2450 and 2420)
    const cancelMid1 = book.cancelOrder(placed[1].id);
    const cancelMid2 = book.cancelOrder(placed[2].id);

    expect(cancelMid1.cancelled).toBe(true);
    expect(cancelMid1.order?.status).toBe('CANCELLED');
    expect(cancelMid2.cancelled).toBe(true);
    expect(book.getActiveOrderCount()).toBe(5);

    const depth = book.getDepth(10);
    expect(depth.bids.map((b) => b.price)).toEqual([2480, 2460, 2430, 2410, 2400]);

    // Sell market order should match remaining bids in exact descending price order
    const sell = book.placeOrder({
      userId: 'seller',
      symbol: 'RELIANCE',
      side: 'SELL',
      type: 'MARKET',
      price: 0,
      qty: 50,
    });
    expect(sell.trades.map((t) => t.price)).toEqual([2480, 2460, 2430, 2410, 2400]);
    expect(book.getActiveOrderCount()).toBe(0);
  });

  test('rejects cancelling an already-filled or already-cancelled order', () => {
    const book = new OrderBook('INFY');
    const sell = book.placeOrder({
      userId: 's1',
      symbol: 'INFY',
      side: 'SELL',
      type: 'LIMIT',
      price: 1500,
      qty: 10,
    }).order;

    book.placeOrder({
      userId: 'b1',
      symbol: 'INFY',
      side: 'BUY',
      type: 'LIMIT',
      price: 1500,
      qty: 10,
    });

    const cancelFilled = book.cancelOrder(sell.id);
    expect(cancelFilled.cancelled).toBe(false);

    const openBuy = book.placeOrder({
      userId: 'b2',
      symbol: 'INFY',
      side: 'BUY',
      type: 'LIMIT',
      price: 1490,
      qty: 10,
    }).order;

    expect(book.cancelOrder(openBuy.id).cancelled).toBe(true);
    expect(book.cancelOrder(openBuy.id).cancelled).toBe(false);
  });

  test('crossing the spread executes at resting order price across multiple levels', () => {
    const book = new OrderBook('INFY');
    book.placeOrder({ userId: 's1', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 100, qty: 10 });
    book.placeOrder({ userId: 's2', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 101, qty: 15 });
    book.placeOrder({ userId: 's3', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 105, qty: 20 });

    const buy = book.placeOrder({
      userId: 'b1',
      symbol: 'INFY',
      side: 'BUY',
      type: 'LIMIT',
      price: 102,
      qty: 30,
    });

    expect(buy.trades).toHaveLength(2);
    expect(buy.trades[0]).toMatchObject({ price: 100, qty: 10 });
    expect(buy.trades[1]).toMatchObject({ price: 101, qty: 15 });
    expect(buy.order.status).toBe('PARTIAL');
    expect(buy.order.remainingQty).toBe(5);

    const depth = book.getDepth();
    expect(depth.bestBid).toBe(102);
    expect(depth.bestAsk).toBe(105);
    expect(depth.spread).toBe(3);
    expect(depth.lastPrice).toBe(101);
  });

  test('handles MARKET and IOC orders without resting unfilled remainder', () => {
    const book = new OrderBook('INFY');
    book.placeOrder({ userId: 's1', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 100, qty: 5 });
    book.placeOrder({ userId: 's2', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 105, qty: 5 });

    // IOC at 102 fills only 100 level and cancels remainder
    const ioc = book.placeOrder({
      userId: 'b1',
      symbol: 'INFY',
      side: 'BUY',
      type: 'IOC',
      price: 102,
      qty: 12,
    });
    expect(ioc.trades).toHaveLength(1);
    expect(ioc.trades[0].qty).toBe(5);
    expect(ioc.order.status).toBe('CANCELLED');
    expect(ioc.order.filledQty).toBe(5);
    expect(book.getActiveOrderCount()).toBe(1);

    // MARKET sweeps remaining ask at 105 and discards remainder
    const mkt = book.placeOrder({
      userId: 'b2',
      symbol: 'INFY',
      side: 'BUY',
      type: 'MARKET',
      price: 0,
      qty: 20,
    });
    expect(mkt.trades).toHaveLength(1);
    expect(mkt.trades[0].price).toBe(105);
    expect(mkt.order.filledQty).toBe(5);
    expect(mkt.order.status).toBe('CANCELLED');
    expect(book.getActiveOrderCount()).toBe(0);
  });

  test('OrderBook and NaiveOrderBook produce identical results across random workload', () => {
    const heapBook = new OrderBook('INFY', true);
    const naiveBook = new NaiveOrderBook('INFY', true);

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const activeIds: string[] = [];

    for (let i = 0; i < 500; i++) {
      if (activeIds.length > 0 && rand() < 0.15) {
        const idx = Math.floor(rand() * activeIds.length);
        const id = activeIds.splice(idx, 1)[0];
        const r1 = heapBook.cancelOrder(id);
        const r2 = naiveBook.cancelOrder(id);
        expect(r1.cancelled).toBe(r2.cancelled);
      } else {
        const side = (rand() < 0.5 ? 'BUY' : 'SELL') as 'BUY' | 'SELL';
        const price = Math.round((100 + Math.floor(rand() * 20)) * 100) / 100;
        const qty = 1 + Math.floor(rand() * 25);
        const id = `ORD-${i}`;
        const input = { id, userId: 'bot', symbol: 'INFY', side, type: 'LIMIT' as const, price, qty };

        const r1 = heapBook.placeOrder(input);
        const r2 = naiveBook.placeOrder(input);

        expect(r1.order.status).toBe(r2.order.status);
        expect(r1.order.filledQty).toBe(r2.order.filledQty);
        expect(r1.trades.length).toBe(r2.trades.length);
        for (let t = 0; t < r1.trades.length; t++) {
          expect(r1.trades[t].price).toBe(r2.trades[t].price);
          expect(r1.trades[t].qty).toBe(r2.trades[t].qty);
        }

        if (r1.order.status === 'OPEN' || r1.order.status === 'PARTIAL') {
          activeIds.push(id);
        }
      }
    }

    expect(heapBook.getDepth(10).bids).toEqual(naiveBook.getDepth(10).bids);
    expect(heapBook.getDepth(10).asks).toEqual(naiveBook.getDepth(10).asks);
  });

  test('Matcher isolates order books per symbol', () => {
    const matcher = new Matcher(['INFY', 'TCS']);
    matcher.placeOrder({ userId: 'u1', symbol: 'INFY', side: 'SELL', type: 'LIMIT', price: 1500, qty: 10 });
    const tcsBuy = matcher.placeOrder({
      userId: 'u2',
      symbol: 'TCS',
      side: 'BUY',
      type: 'LIMIT',
      price: 1500,
      qty: 10,
    });

    expect(tcsBuy.trades).toHaveLength(0);
    expect(matcher.getDepth('INFY').bestAsk).toBe(1500);
    expect(matcher.getDepth('TCS').bestBid).toBe(1500);
  });
});
