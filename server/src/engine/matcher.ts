import { OrderBook } from './orderBook';
import {
  CancelResult,
  MatchResult,
  Order,
  OrderBookSnapshot,
  PlaceOrderInput,
} from './types';

export const DEFAULT_SYMBOLS = [
  { ticker: 'INFY', name: 'Infosys Limited' },
  { ticker: 'TCS', name: 'Tata Consultancy Services' },
  { ticker: 'RELIANCE', name: 'Reliance Industries' },
];

export class Matcher {
  private readonly books = new Map<string, OrderBook>();

  constructor(symbols: string[] = DEFAULT_SYMBOLS.map((s) => s.ticker)) {
    for (const sym of symbols) {
      this.getOrCreateBook(sym);
    }
  }

  getOrCreateBook(symbol: string): OrderBook {
    const normalized = symbol.toUpperCase();
    let book = this.books.get(normalized);
    if (!book) {
      book = new OrderBook(normalized);
      this.books.set(normalized, book);
    }
    return book;
  }

  hasSymbol(symbol: string): boolean {
    return this.books.has(symbol.toUpperCase());
  }

  getSymbols(): string[] {
    return Array.from(this.books.keys());
  }

  placeOrder(input: PlaceOrderInput): MatchResult {
    const book = this.getOrCreateBook(input.symbol);
    return book.placeOrder(input);
  }

  replayOrder(input: PlaceOrderInput): Order {
    const book = this.getOrCreateBook(input.symbol);
    return book.replayOrder(input);
  }

  cancelOrder(symbol: string, orderId: string): CancelResult {
    const book = this.books.get(symbol.toUpperCase());
    if (!book) {
      return { cancelled: false, reason: `Unknown symbol ${symbol}` };
    }
    return book.cancelOrder(orderId);
  }

  getOrder(symbol: string, orderId: string): Order | undefined {
    return this.books.get(symbol.toUpperCase())?.getOrder(orderId);
  }

  getDepth(symbol: string, levels = 10): OrderBookSnapshot {
    return this.getOrCreateBook(symbol).getDepth(levels);
  }

  clearAll(): void {
    for (const book of this.books.values()) {
      book.clear();
    }
  }
}
