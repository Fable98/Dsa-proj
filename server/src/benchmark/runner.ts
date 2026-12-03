import { OrderBook } from '../engine/orderBook';
import { NaiveOrderBook } from '../engine/naiveOrderBook';
import { IOrderBook, Side } from '../engine/types';

export interface EngineBenchmarkMetrics {
  engine: 'heap' | 'naive';
  orderCount: number;
  cancelsAttempted: number;
  cancelsSucceeded: number;
  tradesExecuted: number;
  restingOrdersRemaining: number;
  elapsedMs: number;
  ordersPerSec: number;
  p50Us: number;
  p95Us: number;
  p99Us: number;
}

export interface BenchmarkComparisonResult {
  count: number;
  cancelRatio: number;
  heap: EngineBenchmarkMetrics;
  naive?: EngineBenchmarkMetrics;
  naiveNote?: string;
  speedupFactor?: number;
}

interface WorkloadOp {
  kind: 'place' | 'cancel';
  side: Side;
  price: number;
  qty: number;
  cancelIdx: number;
}

function generateWorkload(count: number, cancelRatio: number): WorkloadOp[] {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const ops: WorkloadOp[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const isCancel = i > 50 && rand() < cancelRatio;
    const side: Side = rand() < 0.5 ? 'BUY' : 'SELL';
    // 75% passive quotes building deep resting liquidity, 25% crossing quotes
    const isCrossing = rand() < 0.25;
    let price: number;
    if (isCrossing) {
      price = side === 'BUY' ? 1500 + Math.floor(rand() * 80) : 1500 - Math.floor(rand() * 80);
    } else {
      price =
        side === 'BUY'
          ? 1100 + Math.floor(rand() * 395)
          : 1505 + Math.floor(rand() * 395);
    }
    const qty = 1 + Math.floor(rand() * 50);

    ops[i] = {
      kind: isCancel ? 'cancel' : 'place',
      side,
      price,
      qty,
      cancelIdx: Math.floor(rand() * 1000000),
    };
  }
  return ops;
}

function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return Math.round(sorted[idx] * 100) / 100;
}

function runSingleEngine(
  engine: 'heap' | 'naive',
  book: IOrderBook,
  ops: WorkloadOp[]
): EngineBenchmarkMetrics {
  const count = ops.length;
  const latenciesUs = new Float64Array(count);
  const activeIds: string[] = [];

  let cancelsAttempted = 0;
  let cancelsSucceeded = 0;
  let tradesExecuted = 0;

  const totalStart = process.hrtime.bigint();

  for (let i = 0; i < count; i++) {
    const op = ops[i];
    const opStart = process.hrtime.bigint();

    if (op.kind === 'cancel' && activeIds.length > 0) {
      cancelsAttempted++;
      const pick = op.cancelIdx % activeIds.length;
      const orderId = activeIds[pick];
      // Swap-pop from tracking array in O(1) so benchmark overhead doesn't skew O(n) vs O(log n)
      const last = activeIds.pop()!;
      if (pick < activeIds.length) activeIds[pick] = last;

      const res = book.cancelOrder(orderId);
      if (res.cancelled) cancelsSucceeded++;
    } else {
      const res = book.placeOrder({
        userId: 'bench',
        symbol: 'INFY',
        side: op.side,
        type: 'LIMIT',
        price: op.price,
        qty: op.qty,
      });
      tradesExecuted += res.trades.length;
      if (res.order.status === 'OPEN' || res.order.status === 'PARTIAL') {
        activeIds.push(res.order.id);
      }
    }

    const opEnd = process.hrtime.bigint();
    latenciesUs[i] = Number(opEnd - opStart) / 1000;
  }

  const totalEnd = process.hrtime.bigint();
  const elapsedMs = Number(totalEnd - totalStart) / 1_000_000;
  const ordersPerSec = Math.round((count / elapsedMs) * 1000);

  latenciesUs.sort();

  return {
    engine,
    orderCount: count,
    cancelsAttempted,
    cancelsSucceeded,
    tradesExecuted,
    restingOrdersRemaining: book.getActiveOrderCount(),
    elapsedMs: Math.round(elapsedMs * 100) / 100,
    ordersPerSec,
    p50Us: percentile(latenciesUs, 0.5),
    p95Us: percentile(latenciesUs, 0.95),
    p99Us: percentile(latenciesUs, 0.99),
  };
}

export function runEngineBenchmark(
  count: number,
  options: { cancelRatio?: number; includeNaive?: boolean; maxNaiveCount?: number } = {}
): BenchmarkComparisonResult {
  const cancelRatio = options.cancelRatio ?? 0.1;
  const includeNaive = options.includeNaive ?? true;
  const maxNaiveCount = options.maxNaiveCount ?? 100_000;

  const ops = generateWorkload(count, cancelRatio);
  const heapBook = new OrderBook('INFY', true);
  const heap = runSingleEngine('heap', heapBook, ops);

  let naive: EngineBenchmarkMetrics | undefined;
  let naiveNote: string | undefined;
  let speedupFactor: number | undefined;

  if (includeNaive) {
    if (count <= maxNaiveCount) {
      const naiveBook = new NaiveOrderBook('INFY', true);
      naive = runSingleEngine('naive', naiveBook, ops);
      speedupFactor =
        naive.elapsedMs > 0
          ? Math.round((naive.elapsedMs / Math.max(0.01, heap.elapsedMs)) * 100) / 100
          : undefined;
    } else {
      naiveNote = `Naive sorted-array baseline skipped above ${maxNaiveCount.toLocaleString()} orders to prevent O(n²) stall.`;
    }
  }

  return {
    count,
    cancelRatio,
    heap,
    naive,
    naiveNote,
    speedupFactor,
  };
}
