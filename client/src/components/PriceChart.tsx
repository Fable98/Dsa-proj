import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Trade } from '../types';

interface PriceChartProps {
  symbol: string;
  trades: Trade[];
}

export const PriceChart: React.FC<PriceChartProps> = ({ symbol, trades }) => {
  const [mode, setMode] = useState<'line' | 'candles'>('line');

  const chartData = useMemo(() => {
    const ordered = [...trades].sort((a, b) => a.executedAt - b.executedAt);
    if (mode === 'line') {
      return ordered.slice(-60).map((t, idx) => ({
        label: new Date(t.executedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        idx,
        price: t.price,
        qty: t.qty,
      }));
    }

    const buckets = new Map<
      number,
      { time: number; open: number; high: number; low: number; close: number; qty: number }
    >();
    for (const t of ordered) {
      const bucketTs = Math.floor(t.executedAt / 10000) * 10000;
      const existing = buckets.get(bucketTs);
      if (!existing) {
        buckets.set(bucketTs, {
          time: bucketTs,
          open: t.price,
          high: t.price,
          low: t.price,
          close: t.price,
          qty: t.qty,
        });
      } else {
        existing.high = Math.max(existing.high, t.price);
        existing.low = Math.min(existing.low, t.price);
        existing.close = t.price;
        existing.qty += t.qty;
      }
    }

    return Array.from(buckets.values())
      .slice(-30)
      .map((b) => ({
        label: new Date(b.time).toLocaleTimeString([], {
          minute: '2-digit',
          second: '2-digit',
        }),
        price: b.close,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        qty: b.qty,
      }));
  }, [trades, mode]);

  return (
    <div className="rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] p-5 flex flex-col h-full min-h-[300px]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#171326] tracking-tight">
            {symbol} Price
          </h2>
          <span className="rounded-full bg-[#F2EFFB] px-2.5 py-0.5 text-[11px] font-mono text-[#4C4469]">
            {trades.length} trades
          </span>
        </div>
        <div className="flex rounded-full bg-[#F4F1FC] p-0.5 border border-[#E7E3F3] text-[11px]">
          <button
            type="button"
            onClick={() => setMode('line')}
            className={`px-3 py-1 rounded-full font-medium transition-all ${
              mode === 'line'
                ? 'bg-[#221B3A] text-white'
                : 'text-[#6B6582] hover:text-[#171326]'
            }`}
          >
            Line
          </button>
          <button
            type="button"
            onClick={() => setMode('candles')}
            className={`px-3 py-1 rounded-full font-medium transition-all ${
              mode === 'candles'
                ? 'bg-[#221B3A] text-white'
                : 'text-[#6B6582] hover:text-[#171326]'
            }`}
          >
            OHLC
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-[#7A7490] border border-dashed border-[#DFD8F2] bg-[#FAF9FD] rounded-2xl px-6 text-center">
          No trades for {symbol} yet.
        </div>
      ) : (
        <div className="flex-1 min-h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="bloomPriceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7C6EE6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#7C6EE6" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFEBF8" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#7A7490', fontSize: 10 }}
                axisLine={{ stroke: '#E7E3F3' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="price"
                domain={['auto', 'auto']}
                tick={{ fill: '#7A7490', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={58}
                tickFormatter={(v) => `₹${v}`}
              />
              <YAxis yAxisId="vol" orientation="right" hide domain={[0, (max: number) => max * 4]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#221B3A',
                  borderColor: '#3B3063',
                  borderRadius: '14px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                }}
                labelStyle={{ color: '#C7BFEF' }}
              />
              <Bar yAxisId="vol" dataKey="qty" fill="#D9D2F5" radius={[4, 4, 0, 0]} name="Volume" />
              <Area
                yAxisId="price"
                type="monotone"
                dataKey="price"
                stroke="#5A4AD1"
                strokeWidth={2.2}
                fill="url(#bloomPriceFill)"
                name="Price (₹)"
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
