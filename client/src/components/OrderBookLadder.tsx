import React from 'react';
import { OrderBookSnapshot } from '../types';

interface OrderBookLadderProps {
  book: OrderBookSnapshot | null;
  onSelectPrice: (price: number, side: 'BUY' | 'SELL') => void;
}

export const OrderBookLadder: React.FC<OrderBookLadderProps> = ({ book, onSelectPrice }) => {
  const asks = [...(book?.asks ?? [])].slice(0, 10).reverse();
  const bids = (book?.bids ?? []).slice(0, 10);

  const maxQty = Math.max(
    1,
    ...asks.map((a) => a.qty),
    ...bids.map((b) => b.qty)
  );

  return (
    <div className="flex flex-col rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] overflow-hidden h-full">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFEBF8]">
        <h2 className="text-sm font-semibold text-[#171326] tracking-tight">Order Book</h2>
        <span className="rounded-full bg-[#F2EFFB] px-2.5 py-1 text-[11px] font-mono font-medium text-[#221B3A]">
          {book?.symbol ?? '—'} · Top 10
        </span>
      </div>

      <div className="grid grid-cols-3 px-5 py-2 text-[11px] font-medium text-[#7A7490] border-b border-[#F3F0FA] bg-[#FAF9FD]">
        <span>Price (₹)</span>
        <span className="text-right">Qty</span>
        <span className="text-right">Orders</span>
      </div>

      {/* Asks (Sell side) */}
      <div className="flex-1 flex flex-col justify-end min-h-[195px]">
        {asks.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#958FA8]">No resting asks</div>
        ) : (
          asks.map((level) => {
            const pct = Math.min(100, Math.round((level.qty / maxQty) * 100));
            return (
              <button
                key={`ask-${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price, 'BUY')}
                className="relative grid grid-cols-3 items-center px-5 py-1.5 text-xs font-mono tabular-nums hover:bg-[#FFF5F7] transition-colors text-left"
              >
                <span
                  className="absolute inset-y-0 right-0 bg-[#FFE4E9]/80 pointer-events-none transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
                <span className="relative text-[#D92D53] font-semibold">{level.price.toFixed(2)}</span>
                <span className="relative text-right text-[#171326]">{level.qty.toLocaleString()}</span>
                <span className="relative text-right text-[#7A7490]">{level.orderCount}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Spread Divider */}
      <div className="flex items-center justify-between px-5 py-2.5 bg-[#F4F1FC] border-y border-[#E7E3F3] text-xs font-mono tabular-nums">
        <span className="text-[#6B6582] font-sans text-[11px] font-medium">Spread</span>
        <span className="text-[#221B3A] font-semibold">
          {book?.spread !== null && book?.spread !== undefined ? `₹${book.spread.toFixed(2)}` : '—'}
        </span>
        <span className="text-[#6B6582] text-[11px]">
          Last:{' '}
          <span className="text-[#171326] font-semibold">
            {book?.lastPrice !== null && book?.lastPrice !== undefined
              ? `₹${book.lastPrice.toFixed(2)}`
              : '—'}
          </span>
        </span>
      </div>

      {/* Bids (Buy side) */}
      <div className="flex-1 flex flex-col justify-start min-h-[195px]">
        {bids.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#958FA8]">No resting bids</div>
        ) : (
          bids.map((level) => {
            const pct = Math.min(100, Math.round((level.qty / maxQty) * 100));
            return (
              <button
                key={`bid-${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price, 'SELL')}
                className="relative grid grid-cols-3 items-center px-5 py-1.5 text-xs font-mono tabular-nums hover:bg-[#F1FBF6] transition-colors text-left"
              >
                <span
                  className="absolute inset-y-0 right-0 bg-[#D7F5E8]/85 pointer-events-none transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
                <span className="relative text-[#0E9365] font-semibold">{level.price.toFixed(2)}</span>
                <span className="relative text-right text-[#171326]">{level.qty.toLocaleString()}</span>
                <span className="relative text-right text-[#7A7490]">{level.orderCount}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
