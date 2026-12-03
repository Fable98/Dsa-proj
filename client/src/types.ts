export type Side = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET' | 'IOC';
export type OrderStatus = 'OPEN' | 'PARTIAL' | 'FILLED' | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  balance: number;
}

export interface SymbolInfo {
  id: string;
  ticker: string;
  name: string;
}

export interface DepthLevel {
  price: number;
  qty: number;
  orderCount: number;
}

export interface OrderBookSnapshot {
  symbol: string;
  bids: DepthLevel[];
  asks: DepthLevel[];
  bestBid: number | null;
  bestAsk: number | null;
  spread: number | null;
  lastPrice: number | null;
  timestamp: number;
}

export interface Order {
  id: string;
  userId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  price: number;
  qty: number;
  filledQty: number;
  remainingQty: number;
  status: OrderStatus;
  seq: number;
  createdAt: number;
}

export interface Trade {
  id: string;
  symbol: string;
  buyOrderId: string;
  sellOrderId: string;
  price: number;
  qty: number;
  executedAt: number;
}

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
