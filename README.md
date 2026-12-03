# ApexLOB — Stock Exchange Order Matching Engine

A full-stack stock exchange limit order book (LOB) and matching engine built with **TypeScript**, **Node.js + Express**, **React**, **PostgreSQL (Prisma)**, **Redis Pub/Sub**, and **WebSockets**.

## Architecture

```
React UI  <-- REST + WebSocket -->  Express API  -->  In-Memory Matching Engine (per symbol)
                                         |                      |
                                    PostgreSQL              Redis Pub/Sub
                                 (async write queue)      (book, trades, user feeds)
```

- **Hot path in memory**: Every symbol (`INFY`, `TCS`, `RELIANCE`) owns a dedicated `OrderBook` backed by an **Indexed Binary Max-Heap** (bids) and **Indexed Binary Min-Heap** (asks) plus a `Map<orderId, Order>` for $O(1)$ lookup and $O(\log n)$ arbitrary-position cancellation.
- **Price-time priority**: Orders match strictly by best price first, breaking ties by monotonic sequence number (`seq`), executing at the **resting** (older) order's price.
- **Asynchronous persistence**: Matched orders, partial fill updates, cancels, and trades are queued onto a batched FIFO `WriteQueue` so matching never blocks on PostgreSQL I/O. On startup, `recoverMatcherState` replays `OPEN` and `PARTIAL` orders from PostgreSQL in `seq` order to rebuild the heaps.

## Project Structure

```
.
├── server/
│   ├── prisma/schema.prisma       # User, Symbol, Order, Trade models + indexes
│   ├── src/
│   │   ├── engine/                # IndexedHeap, OrderBook, NaiveOrderBook, Matcher
│   │   ├── persistence/           # Batched WriteQueue & startup recovery
│   │   ├── redis/                 # RedisPubSubBus & InMemoryPubSubBus
│   │   ├── ws/                    # WebSocket server (/ws)
│   │   ├── routes/                # /auth, /orders, /book, /trades, /stats/benchmark
│   │   └── benchmark/             # Shared Heap vs Naive benchmark runner
│   └── tests/                     # Jest correctness, API/recovery & Redis/WS tests
├── client/                        # Vite + React + Tailwind + Recharts trading UI
├── bench/                         # CLI benchmarks (engine 10k/100k/1M + autocannon API)
└── docker-compose.yml             # PostgreSQL 16 + Redis 7
```

## Quick Start

1. **Start PostgreSQL and Redis:**
   ```bash
   docker compose up -d
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env` (and `server/.env`) if not already present.

3. **Install dependencies and push Prisma schema:**
   ```bash
   npm --prefix server install
   npm --prefix client install
   npm --prefix bench install
   npm run db:push
   ```

4. **Run the backend and frontend:**
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   Open http://localhost:5173 in your browser. Use **Sign In → 1-Click Quick Demo Trader Sign-In** and toggle **Bot Simulator** to watch live order book depth, trades, and price charts update in real time.

## Tests & Benchmarks

- **Run Jest correctness & integration tests:**
  ```bash
  npm test
  ```
- **Run engine benchmark (10k, 100k, 1M orders; Heap vs Naive Sorted Array):**
  ```bash
  npm run bench:engine
  ```
- **Run HTTP load test against `POST /orders` (with server running):**
  ```bash
  npm run bench:api
  ```
