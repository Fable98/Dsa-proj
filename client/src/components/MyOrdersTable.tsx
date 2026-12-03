import React, { useState } from 'react';
import { api } from '../api/client';
import { Order } from '../types';

interface MyOrdersTableProps {
  orders: Order[];
  isAuthenticated: boolean;
  onOrderCancelled: (order: Order) => void;
}

const STATUS_STYLE: Record<Order['status'], string> = {
  OPEN: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
  PARTIAL: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  FILLED: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  CANCELLED: 'bg-[#F3F1F8] text-[#6B6582] border-[#E2DDF0]',
};

export const MyOrdersTable: React.FC<MyOrdersTableProps> = ({
  orders,
  isAuthenticated,
  onOrderCancelled,
}) => {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCancel = async (id: string) => {
    setError(null);
    setCancellingId(id);
    try {
      const res = await api.cancelOrder(id);
      onOrderCancelled(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="rounded-3xl border border-[#E7E3F3] bg-white shadow-[0_8px_30px_rgba(34,27,58,0.04)] overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFEBF8]">
        <h2 className="text-sm font-semibold text-[#171326] tracking-tight">My Orders</h2>
        {error && <span className="text-xs text-[#D92D53]">{error}</span>}
      </div>

      {!isAuthenticated ? (
        <div className="py-10 text-center text-xs text-[#7A7490]">
          Sign in to view your orders.
        </div>
      ) : orders.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#958FA8]">
          No orders yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9FD] text-[11px] text-[#7A7490] border-b border-[#EFEBF8]">
              <tr>
                <th className="px-5 py-2.5 font-medium">Symbol</th>
                <th className="px-5 py-2.5 font-medium">Side / Type</th>
                <th className="px-5 py-2.5 font-medium text-right">Price</th>
                <th className="px-5 py-2.5 font-medium text-right">Filled / Qty</th>
                <th className="px-5 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium">Time</th>
                <th className="px-5 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F0FA] font-mono tabular-nums">
              {orders.map((o) => {
                const canCancel = o.status === 'OPEN' || o.status === 'PARTIAL';
                return (
                  <tr key={o.id} className="hover:bg-[#FAF9FD] transition-colors">
                    <td className="px-5 py-3 font-semibold text-[#171326]">{o.symbol}</td>
                    <td className="px-5 py-3">
                      <span
                        className={
                          o.side === 'BUY' ? 'text-[#0E9365] font-semibold' : 'text-[#D92D53] font-semibold'
                        }
                      >
                        {o.side}
                      </span>{' '}
                      <span className="text-[#7A7490]">{o.type}</span>
                    </td>
                    <td className="px-5 py-3 text-right text-[#171326]">
                      {o.type === 'MARKET' ? 'MKT' : `₹${o.price.toFixed(2)}`}
                    </td>
                    <td className="px-5 py-3 text-right text-[#171326]">
                      {o.filledQty} / {o.qty}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-sans font-semibold ${STATUS_STYLE[o.status]}`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[#7A7490]">
                      {new Date(o.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canCancel ? (
                        <button
                          type="button"
                          disabled={cancellingId === o.id}
                          onClick={() => handleCancel(o.id)}
                          className="rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-3 py-1 text-[11px] font-sans font-medium text-[#D92D53] hover:bg-[#FFE4E6] disabled:opacity-50 transition-colors"
                        >
                          {cancellingId === o.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      ) : (
                        <span className="text-[#C4BED6]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
