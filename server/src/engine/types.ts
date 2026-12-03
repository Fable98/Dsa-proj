export type Side = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET' | 'IOC';
export type OrderStatus = 'OPEN' | 'PARTIAL' | 'FILLED' | 'CANCELLED';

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
  heapIdx: number;
  createdAt: number;
}

export interface Trade {
  id: string;
  symbol: string;
  buyOrderId: string;
  sellOrderId: string;
  buyUserId: string;
  sellUserId: string;
  price: number;
  qty: number;
  executedAt: number;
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

export interface PlaceOrderInput {
  id?: string;
  userId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  price: number;
  qty: number;
  seq?: number;
  filledQty?: number;
  createdAt?: number;
}

export interface MatchResult {
  order: Order;
  trades: Trade[];
  affectedRestingOrders: Order[];
}

export interface CancelResult {
  cancelled: boolean;
  order?: Order;
  reason?: string;
}

export interface IOrderBook {
  readonly symbol: string;
  placeOrder(input: PlaceOrderInput): MatchResult;
  cancelOrder(orderId: string): CancelResult;
  getOrder(orderId: string): Order | undefined;
  getDepth(levels?: number): OrderBookSnapshot;
  getActiveOrderCount(): number;
}
