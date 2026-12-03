import React, { useState } from 'react';
import { Bot } from 'lucide-react';
import { Order, OrderBookSnapshot, Side, SymbolInfo, Trade } from '../types';
import { OrderBookLadder } from '../components/OrderBookLadder';
import { OrderForm } from '../components/OrderForm';
import { PriceChart } from '../components/PriceChart';
import { TradeTape } from '../components/TradeTape';
import { MyOrdersTable } from '../components/MyOrdersTable';

interface TradingPageProps {
  symbols: SymbolInfo[];
  activeSymbol: string;
  onSelectSymbol: (ticker: string) => void;
  book: OrderBookSnapshot | null;
  trades: Trade[];
  myOrders: Order[];
  isAuthenticated: boolean;
  botEnabled: boolean;
  botOrdersSent: number;
  onToggleBot: () => void;
  onRequireAuth: () => void;
  onOrderSubmitted: (order: Order, trades: Trade[]) => void;
  onOrderCancelled: (order: Order) => void;
}

export const TradingPage: React.FC<TradingPageProps> = ({
  symbols,
  activeSymbol,
  onSelectSymbol,
  book,
  trades,
  myOrders,
  isAuthenticated,
  botEnabled,
  botOrdersSent,
  onToggleBot,
  onRequireAuth,
  onOrderSubmitted,
  onOrderCancelled,
}) => {
  const [selectedPrice, setSelectedPrice] = useState<{
    price: number;
    side?: Side;
    seq: number;
  } | null>(null);

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Symbol Bar & Live Ticker Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] px-5 py-3.5">
        <div className="flex items-center gap-1.5 rounded-full bg-[#F4F1FC] p-1 border border-[#E7E3F3]">
          {(symbols.length > 0
            ? symbols
            : [
                { id: '1', ticker: 'INFY', name: 'Infosys Limited' },
                { id: '2', ticker: 'TCS', name: 'Tata Consultancy Services' },
                { id: '3', ticker: 'RELIANCE', name: 'Reliance Industries' },
              ]
          ).map((sym) => (
            <button
              key={sym.ticker}
              type="button"
              onClick={() => onSelectSymbol(sym.ticker)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                activeSymbol === sym.ticker
                  ? 'bg-[#221B3A] text-white shadow-sm'
                  : 'text-[#6B6582] hover:text-[#171326]'
              }`}
            >
              {sym.ticker}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
          <div>
            <span className="text-[#7A7490] block text-[10px] font-sans uppercase">Last</span>
            <span className="text-[#171326] font-semibold">
              {book?.lastPrice !== null && book?.lastPrice !== undefined
                ? `₹${book.lastPrice.toFixed(2)}`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-[#7A7490] block text-[10px] font-sans uppercase">Best Bid</span>
            <span className="text-[#0E9365] font-semibold">
              {book?.bestBid !== null && book?.bestBid !== undefined
                ? `₹${book.bestBid.toFixed(2)}`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-[#7A7490] block text-[10px] font-sans uppercase">Best Ask</span>
            <span className="text-[#D92D53] font-semibold">
              {book?.bestAsk !== null && book?.bestAsk !== undefined
                ? `₹${book.bestAsk.toFixed(2)}`
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-[#7A7490] block text-[10px] font-sans uppercase">Spread</span>
            <span className="text-[#221B3A] font-semibold">
              {book?.spread !== null && book?.spread !== undefined
                ? `₹${book.spread.toFixed(2)}`
                : '—'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleBot}
          className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all ${
            botEnabled
              ? 'border-[#221B3A] bg-[#221B3A] text-white shadow-sm'
              : 'border-[#DFD8F2] bg-[#FAF9FD] text-[#221B3A] hover:bg-[#F2EFFB]'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          <span>Bot Simulator: {botEnabled ? 'ON' : 'OFF'}</span>
          {botOrdersSent > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                botEnabled ? 'bg-white/20 text-white' : 'bg-[#EAE6FA] text-[#221B3A]'
              }`}
            >
              {botOrdersSent}
            </span>
          )}
        </button>
      </div>

      {/* Main Trading Terminal Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3">
          <OrderBookLadder
            book={book}
            onSelectPrice={(price, side) =>
              setSelectedPrice({ price, side, seq: Date.now() })
            }
          />
        </div>

        <div className="lg:col-span-6 flex flex-col gap-5">
          <PriceChart symbol={activeSymbol} trades={trades} />
          <TradeTape trades={trades} />
        </div>

        <div className="lg:col-span-3">
          <OrderForm
            symbol={activeSymbol}
            isAuthenticated={isAuthenticated}
            selectedPrice={selectedPrice}
            onRequireAuth={onRequireAuth}
            onOrderSubmitted={onOrderSubmitted}
          />
        </div>
      </div>

      {/* My Orders Table */}
      <MyOrdersTable
        orders={myOrders}
        isAuthenticated={isAuthenticated}
        onOrderCancelled={onOrderCancelled}
      />
    </div>
  );
};
