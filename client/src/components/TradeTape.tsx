import React from 'react';
import { Trade } from '../types';

interface TradeTapeProps {
  trades: Trade[];
}

export const TradeTape: React.FC<TradeTapeProps> = ({ trades }) => {
  return (
    <div className="rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] overflow-hidden flex flex-col h-full">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EFEBF8]">
        <h2 className="text-sm font-semibold text-[#171326] tracking-tight">Trade Tape</h2>
        <span className="rounded-full bg-[#F2EFFB] px-2.5 py-0.5 text-[11px] font-mono text-[#4C4469]">
          Latest {trades.length}
        </span>
      </div>

      <div className="grid grid-cols-3 px-5 py-2 text-[11px] font-medium text-[#7A7490] border-b border-[#F3F0FA] bg-[#FAF9FD]">
        <span>Time</span>
        <span className="text-right">Price (₹)</span>
        <span className="text-right">Qty</span>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[250px] divide-y divide-[#F3F0FA]">
        {trades.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#958FA8]">Waiting for executions...</div>
        ) : (
          trades.map((trade, i) => {
            const prev = trades[i + 1];
            const up = !prev || trade.price >= prev.price;
            return (
              <div
                key={trade.id}
                className="grid grid-cols-3 px-5 py-2 text-xs font-mono tabular-nums hover:bg-[#FAF9FD] transition-colors"
              >
                <span className="text-[#7A7490]">
                  {new Date(trade.executedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
                <span className={`text-right font-semibold ${up ? 'text-[#0E9365]' : 'text-[#D92D53]'}`}>
                  {trade.price.toFixed(2)}
                </span>
                <span className="text-right text-[#171326]">{trade.qty.toLocaleString()}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
