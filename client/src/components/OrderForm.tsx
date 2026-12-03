import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Order, OrderType, Side, Trade } from '../types';

interface OrderFormProps {
  symbol: string;
  isAuthenticated: boolean;
  selectedPrice: { price: number; side?: Side; seq: number } | null;
  onRequireAuth: () => void;
  onOrderSubmitted: (order: Order, trades: Trade[]) => void;
}

export const OrderForm: React.FC<OrderFormProps> = ({
  symbol,
  isAuthenticated,
  selectedPrice,
  onRequireAuth,
  onOrderSubmitted,
}) => {
  const [side, setSide] = useState<Side>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('LIMIT');
  const [price, setPrice] = useState('1520');
  const [qty, setQty] = useState('10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (selectedPrice) {
      setPrice(selectedPrice.price.toFixed(2));
      if (selectedPrice.side) setSide(selectedPrice.side);
    }
  }, [selectedPrice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }

    setFeedback(null);
    setSubmitting(true);
    try {
      const numQty = parseInt(qty, 10);
      const numPrice = orderType === 'MARKET' ? 0 : parseFloat(price);
      const res = await api.placeOrder({
        symbol,
        side,
        type: orderType,
        price: numPrice,
        qty: numQty,
      });

      onOrderSubmitted(res.order, res.trades);
      const tradeSummary =
        res.trades.length > 0
          ? `Matched ${res.order.filledQty} qty across ${res.trades.length} trade(s)`
          : `Resting on book (${res.order.status})`;
      setFeedback({ kind: 'ok', text: `${res.order.side} ${res.order.symbol}: ${tradeSummary}` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Order rejected',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const notional =
    orderType === 'MARKET'
      ? null
      : (parseFloat(price) || 0) * (parseInt(qty, 10) || 0);

  return (
    <div className="rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#171326] tracking-tight">Place Order</h2>
        <span className="rounded-full bg-[#F2EFFB] px-2.5 py-0.5 text-[11px] font-mono font-medium text-[#221B3A]">
          {symbol}
        </span>
      </div>

      {/* Side Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#F4F1FC] p-1 border border-[#E7E3F3]">
        <button
          type="button"
          onClick={() => setSide('BUY')}
          className={`py-2 text-xs font-semibold rounded-full transition-all ${
            side === 'BUY'
              ? 'bg-[#0E9365] text-white shadow-sm'
              : 'text-[#6B6582] hover:text-[#171326]'
          }`}
        >
          BUY
        </button>
        <button
          type="button"
          onClick={() => setSide('SELL')}
          className={`py-2 text-xs font-semibold rounded-full transition-all ${
            side === 'SELL'
              ? 'bg-[#D92D53] text-white shadow-sm'
              : 'text-[#6B6582] hover:text-[#171326]'
          }`}
        >
          SELL
        </button>
      </div>

      {/* Order Type Pills */}
      <div className="grid grid-cols-3 gap-1.5">
        {(['LIMIT', 'MARKET', 'IOC'] as OrderType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setOrderType(t)}
            className={`py-1.5 text-xs font-mono rounded-full border transition-all ${
              orderType === t
                ? 'border-[#221B3A] bg-[#221B3A] text-white font-medium'
                : 'border-[#E7E3F3] bg-[#FAF9FD] text-[#6B6582] hover:text-[#171326]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label className="block text-[11px] font-medium text-[#6B6582] mb-1.5">
            Limit Price (₹)
          </label>
          <input
            type="number"
            step="0.05"
            min="0.05"
            disabled={orderType === 'MARKET'}
            value={orderType === 'MARKET' ? '' : price}
            placeholder={orderType === 'MARKET' ? 'Best Market Price' : '1520.00'}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full rounded-2xl border border-[#E2DDF0] bg-[#FAF9FD] px-3.5 py-2.5 text-sm font-mono text-[#171326] focus:border-[#7C6EE6] focus:bg-white focus:outline-none disabled:opacity-45 transition-colors"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[11px] font-medium text-[#6B6582]">Quantity</label>
            <div className="flex gap-1">
              {[10, 25, 50, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQty(String(preset))}
                  className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-[#F2EFFB] text-[#4C4469] hover:bg-[#E5DFF7] transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            step="1"
            min="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full rounded-2xl border border-[#E2DDF0] bg-[#FAF9FD] px-3.5 py-2.5 text-sm font-mono text-[#171326] focus:border-[#7C6EE6] focus:bg-white focus:outline-none transition-colors"
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[#6B6582] pt-1 px-1">
          <span>Est. Notional</span>
          <span className="font-mono text-[#171326] font-semibold tabular-nums">
            {notional !== null
              ? `₹${notional.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
              : 'Best Available'}
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={`w-full py-3 rounded-full text-xs font-semibold tracking-wide transition-all disabled:opacity-50 shadow-sm ${
            !isAuthenticated
              ? 'bg-[#221B3A] hover:bg-[#312852] text-white'
              : side === 'BUY'
                ? 'bg-[#0E9365] hover:bg-[#0B7C55] text-white'
                : 'bg-[#D92D53] hover:bg-[#BD2244] text-white'
          }`}
        >
          {submitting
            ? 'Routing Order...'
            : isAuthenticated
              ? `${side} ${symbol} · ${orderType}`
              : 'Sign In to Trade'}
        </button>

        {feedback && (
          <div
            className={`rounded-2xl px-3.5 py-2.5 text-xs ${
              feedback.kind === 'ok'
                ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]'
                : 'bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </form>
    </div>
  );
};
