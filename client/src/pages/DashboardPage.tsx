import React from 'react';
import { ArrowRight } from 'lucide-react';
import { OrderBookSnapshot, SymbolInfo } from '../types';
import heroLavenderBg from '../assets/hero-lavender.jpg';

interface DashboardPageProps {
  symbols: SymbolInfo[];
  activeSymbol: string;
  book: OrderBookSnapshot | null;
  tradeCount: number;
  onSelectSymbolAndTrade: (ticker: string) => void;
  onOpenTrading: () => void;
  onOpenBenchmark: () => void;
}

const EngineStar: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2C13.4 6.6 17.4 10.6 22 12C17.4 13.4 13.4 17.4 12 22C10.6 17.4 6.6 13.4 2 12C6.6 10.6 10.6 6.6 12 2Z" />
  </svg>
);

export const DashboardPage: React.FC<DashboardPageProps> = ({
  symbols,
  activeSymbol,
  book,
  tradeCount,
  onSelectSymbolAndTrade,
  onOpenTrading,
  onOpenBenchmark,
}) => {
  const symbolList =
    symbols.length > 0
      ? symbols
      : [
          { id: '1', ticker: 'INFY', name: 'Infosys Limited' },
          { id: '2', ticker: 'TCS', name: 'Tata Consultancy Services' },
          { id: '3', ticker: 'RELIANCE', name: 'Reliance Industries' },
        ];

  return (
    <div className="flex flex-col gap-10 pb-12">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[28px] border border-[#E6E1F4] bg-[#EFEBF9] shadow-[0_16px_50px_rgba(34,27,58,0.07)] min-h-[520px] flex flex-col items-center justify-start pt-14 pb-10 px-6 text-center">
        <img
          src={heroLavenderBg}
          alt="Dashboard coins and lavender backdrop"
          className="absolute inset-0 h-full w-full object-cover object-bottom pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(244,241,252,0.72) 0%, rgba(238,233,250,0.28) 38%, rgba(238,233,250,0.0) 62%)',
          }}
        />

        <div className="relative z-10 flex flex-col items-center">
          <div className="mb-4 text-[#221B3A]">
            <EngineStar className="w-6 h-6" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#171326] leading-[1.1] max-w-2xl">
            Stock Exchange Order Matching
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#4A455E] leading-relaxed max-w-xl">
            In-memory Limit Order Book powered by Indexed Binary Heaps, price-time priority,
            Redis Pub/Sub WebSockets, and asynchronous PostgreSQL persistence.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenTrading}
              className="rounded-full bg-[#171326] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#2B2446] transition-all shadow-sm"
            >
              Open Trading
            </button>
            <button
              type="button"
              onClick={onOpenBenchmark}
              className="rounded-full border border-[#D4CCF0] bg-white/85 backdrop-blur px-5 py-2.5 text-xs font-semibold text-[#221B3A] hover:bg-white transition-all"
            >
              Run Benchmark
            </button>
          </div>
        </div>
      </section>

      {/* Architecture Overview */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start px-1">
        <div className="md:col-span-5">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#171326]">
            Engine Architecture
          </h2>
          <button
            type="button"
            onClick={onOpenBenchmark}
            className="mt-4 rounded-full bg-[#221B3A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#332954] transition-colors"
          >
            View Benchmarks
          </button>
        </div>

        <div className="md:col-span-7">
          <p className="text-sm sm:text-base text-[#4A455E] leading-relaxed">
            Matching never waits on a database query. Each symbol maintains a single-threaded
            in-memory order book (<span className="font-mono text-[#221B3A]">OrderBook</span>),
            while orders and trades are batched to PostgreSQL through an async FIFO{' '}
            <span className="font-mono text-[#221B3A]">WriteQueue</span> and replayed on startup recovery.
          </p>
        </div>
      </section>

      {/* 3-Card Bento Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 relative overflow-hidden rounded-[24px] border border-[#DDD5F5] bg-gradient-to-br from-[#EDE9FA] via-[#DED7F7] to-[#C4B8EE] p-7 min-h-[220px] flex flex-col justify-between">
          <h3 className="text-xl font-semibold text-[#171326] tracking-tight">
            Indexed Heap Order Book
          </h3>
          <p className="text-sm text-[#393252] leading-relaxed max-w-md">
            Max-heap for bids and min-heap for asks with a{' '}
            <span className="font-mono font-semibold">Map&lt;orderId, Order&gt;</span> and{' '}
            <span className="font-mono font-semibold">heapIdx</span> tracking for{' '}
            <span className="font-mono font-semibold">O(log n)</span> cancel at any heap position.
          </p>
        </div>

        <div className="lg:col-span-3 rounded-[24px] bg-[#221B3A] p-7 text-white min-h-[220px] flex flex-col justify-between shadow-[0_14px_34px_rgba(34,27,58,0.14)]">
          <h3 className="text-xl font-semibold leading-snug tracking-tight">
            Price-Time
            <br />
            Priority
          </h3>
          <p className="text-xs text-[#C7BFEF] leading-relaxed">
            Supports Limit, Market, and IOC orders. Ties on price break by sequence number{' '}
            <span className="font-mono text-white">seq</span>, executing at the resting order price.
          </p>
        </div>

        <div className="lg:col-span-3 rounded-[24px] bg-[#221B3A] p-7 text-white min-h-[220px] flex flex-col justify-between shadow-[0_14px_34px_rgba(34,27,58,0.14)]">
          <h3 className="text-xl font-semibold leading-snug tracking-tight">
            14.68x Faster
            <br />
            at 100k Orders
          </h3>
          <p className="text-xs text-[#C7BFEF] leading-relaxed">
            Indexed Heap vs. Naive Sorted Array baseline (43.45 ms vs 637.96 ms) and 1.6M+
            orders/sec up to 1M orders.
          </p>
        </div>
      </section>

      {/* Live Book & Symbols Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-3xl border border-[#E7E3F3] bg-white p-6 shadow-[0_8px_30px_rgba(34,27,58,0.04)] flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#7A7490]">
              Active Order Book
            </span>
            <h3 className="mt-1 text-2xl font-semibold text-[#171326] tracking-tight">
              {activeSymbol} Snapshot
            </h3>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
            <div className="rounded-2xl bg-[#FAF9FD] border border-[#EFEBF8] p-3.5">
              <span className="text-[10px] font-sans uppercase text-[#7A7490] block">Best Bid</span>
              <span className="text-base font-semibold text-[#0E9365]">
                {book?.bestBid !== null && book?.bestBid !== undefined
                  ? `₹${book.bestBid.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className="rounded-2xl bg-[#FAF9FD] border border-[#EFEBF8] p-3.5">
              <span className="text-[10px] font-sans uppercase text-[#7A7490] block">Best Ask</span>
              <span className="text-base font-semibold text-[#D92D53]">
                {book?.bestAsk !== null && book?.bestAsk !== undefined
                  ? `₹${book.bestAsk.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className="rounded-2xl bg-[#FAF9FD] border border-[#EFEBF8] p-3.5">
              <span className="text-[10px] font-sans uppercase text-[#7A7490] block">Spread</span>
              <span className="text-base font-semibold text-[#221B3A]">
                {book?.spread !== null && book?.spread !== undefined
                  ? `₹${book.spread.toFixed(2)}`
                  : '—'}
              </span>
            </div>
            <div className="rounded-2xl bg-[#FAF9FD] border border-[#EFEBF8] p-3.5">
              <span className="text-[10px] font-sans uppercase text-[#7A7490] block">Recent Trades</span>
              <span className="text-base font-semibold text-[#171326]">{tradeCount}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-3xl border border-[#E7E3F3] bg-white p-6 shadow-[0_8px_30px_rgba(34,27,58,0.04)] flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#7A7490]">
              Exchange Symbols
            </span>
            <h3 className="mt-1 text-2xl font-semibold text-[#171326] tracking-tight">
              Select a Market
            </h3>
          </div>

          <div className="mt-5 divide-y divide-[#F3F0FA]">
            {symbolList.map((sym) => (
              <div
                key={sym.ticker}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div>
                  <span className="font-mono font-semibold text-sm text-[#171326]">
                    {sym.ticker}
                  </span>
                  <span className="ml-3 text-xs text-[#6B6582]">{sym.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectSymbolAndTrade(sym.ticker)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F1FC] px-4 py-1.5 text-xs font-semibold text-[#221B3A] hover:bg-[#EAE6FA] transition-colors"
                >
                  Trade {sym.ticker}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
