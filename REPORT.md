# Stock Exchange Order Matching Engine — Technical Report

## 1. System Architecture

```mermaid
flowchart LR
    UI["React Terminal UI"] <-- "REST + WebSocket (/ws)" --> API["Express API Server"]
    API --> Engine["In-Memory Matching Engine\n(Per-Symbol OrderBook)"]
    API --> Queue["Async Batched WriteQueue"]
    Queue --> PG[("PostgreSQL\n(Prisma ORM)")]
    PG -. "Startup Recovery\n(OPEN & PARTIAL orders)" .-> Engine
    API --> Redis[("Redis Pub/Sub\nbook / trades / user")]
    Redis --> WS["WebSocket Broadcaster"]
    WS --> UI
```

### Key Design Decisions
1. **In-Memory Matching Hot Path**: Matching never waits on a database round-trip. Incoming orders execute deterministically against in-memory heaps and immediately return fills/resting statuses.
2. **Asynchronous Write Queue**: `WriteQueue` batches `Order` inserts, `Order` partial-fill/cancel updates, and `Trade` inserts into sequential Prisma transactions (`$transaction`), preserving strict FIFO ordering so inserts always commit before updates.
3. **Crash Recovery**: On boot, `recoverMatcherState` loads `OPEN` and `PARTIAL` orders ordered by `(symbol, seq)` and replays them into each symbol's `OrderBook` heaps, restoring `nextSeq` and `lastPrice`.
4. **Horizontal Fan-out via Redis Pub/Sub**: Book snapshots (`book:{symbol}`), trade executions (`trades:{symbol}`), and private order status updates (`user:{id}`) publish through Redis so multiple API/WebSocket instances can scale behind a load balancer.

## 2. Data Structures & Time Complexity

| Operation | Indexed Binary Heap + Hash Map | Naive Sorted Array |
| :--- | :---: | :---: |
| Best Bid / Best Ask (`peek`) | $O(1)$ | $O(1)$ |
| Insert Resting Order | $O(\log n)$ | $O(n)$ (array shift via `splice`) |
| Match / Remove Top Order (`pop`) | $O(\log n)$ | $O(1)$ |
| Cancel Order at Arbitrary Position | $O(\log n)$ (`Map` + `heapIdx` sift) | $O(n)$ (linear scan + `splice`) |

Each `Order` stores its current array position (`heapIdx`), updated on every heap swap in `siftUp` and `siftDown`. Combined with a `Map<orderId, Order>`, arbitrary cancellation locates the order in $O(1)$, swaps it with the heap tail, and restores the heap invariant in $O(\log n)$.

## 3. Measured Performance Benchmarks

Measured on local Apple Silicon macOS (Node.js v20.20.2) with 10% cancel workload (`bench/engine-bench.ts`):

| Engine | Order Count | Elapsed (ms) | Throughput (orders/sec) | p50 (µs) | p95 (µs) | p99 (µs) | Trades Executed | Cancels Succeeded |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Indexed Heap $O(\log n)$ | 10,000 | 7.34 | 1,362,011 | 0.46 | 1.33 | 2.04 | 3,107 | 761 |
| Naive Sorted Array $O(n)$ | 10,000 | 7.76 | 1,288,660 | 0.42 | 2.13 | 6.00 | 3,107 | 761 |
| Indexed Heap $O(\log n)$ | 100,000 | 43.45 | 2,301,706 | 0.25 | 0.71 | 1.33 | 30,934 | 7,726 |
| Naive Sorted Array $O(n)$ | 100,000 | 637.96 | 156,751 | 0.58 | 33.79 | 75.46 | 30,934 | 7,726 |
| Indexed Heap $O(\log n)$ | 1,000,000 | 625.89 | 1,597,728 | 0.38 | 0.96 | 1.54 | 309,040 | 77,442 |

**Key Observation**: At 100,000 orders with deep resting liquidity, the Indexed Heap delivers a **14.68x speedup** over the Naive Sorted Array and keeps **p99 latency at 1.33 µs** (vs. **75.46 µs** for the sorted array). Even at **1,000,000 orders**, the heap engine finishes in **625.89 ms** (~1.60M orders/sec).

### API Load Test (`autocannon` against `POST /orders`)
- **Concurrency**: 25 connections, 5-second burst (JWT auth + in-memory match + Redis pub/sub + async Postgres write queue)
- **Throughput**: **3,177 req/sec** average (**15,884** `2xx` responses, **0** errors)
- **Latency**: **7 ms** p50, **16 ms** p99

## 4. Verification Summary
- **Jest Unit & Integration Suite** (`3 suites, 12 tests`):
  - `IndexedHeap` invariant and `heapIdx` consistency across arbitrary middle deletions
  - Price-time priority, partial fills, multi-level spread crossing, MARKET & IOC orders
  - Middle-of-heap cancellation and rejection of already-filled/cancelled orders
  - Randomized parity test confirming identical outputs between `OrderBook` and `NaiveOrderBook`
  - End-to-end REST + PostgreSQL `WriteQueue` + `recoverMatcherState` restart recovery
  - Live Redis Pub/Sub to WebSocket feed delivery (`book:INFY`, `trades:INFY`, `user:{id}`)
