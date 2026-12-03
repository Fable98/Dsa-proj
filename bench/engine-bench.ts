import { runEngineBenchmark, EngineBenchmarkMetrics } from '../server/src/benchmark/runner';

function formatRow(m: EngineBenchmarkMetrics): Record<string, string | number> {
  return {
    Engine: m.engine === 'heap' ? 'Indexed Heap O(log n)' : 'Naive Sorted Array O(n)',
    Orders: m.orderCount.toLocaleString(),
    'Elapsed (ms)': m.elapsedMs,
    'Orders/sec': m.ordersPerSec.toLocaleString(),
    'p50 (µs)': m.p50Us,
    'p95 (µs)': m.p95Us,
    'p99 (µs)': m.p99Us,
    Trades: m.tradesExecuted.toLocaleString(),
    Cancels: m.cancelsSucceeded.toLocaleString(),
  };
}

function main() {
  console.log('=== Stock Exchange Matching Engine Benchmark (10% cancels) ===\n');

  // Warmup JIT
  runEngineBenchmark(2_000, { includeNaive: true });

  const sizes = [
    { count: 10_000, includeNaive: true },
    { count: 100_000, includeNaive: true },
    { count: 1_000_000, includeNaive: false },
  ];

  const rows: Array<Record<string, string | number>> = [];

  for (const { count, includeNaive } of sizes) {
    console.log(`Running ${count.toLocaleString()} orders...`);
    const res = runEngineBenchmark(count, {
      cancelRatio: 0.1,
      includeNaive,
      maxNaiveCount: 100_000,
    });

    rows.push(formatRow(res.heap));
    if (res.naive) {
      rows.push(formatRow(res.naive));
      console.log(
        `  -> Heap speedup at ${count.toLocaleString()}: ${res.speedupFactor}x faster than Naive\n`
      );
    } else {
      console.log(`  -> Heap completed ${count.toLocaleString()} orders in ${res.heap.elapsedMs} ms\n`);
    }
  }

  console.table(rows);
}

main();
