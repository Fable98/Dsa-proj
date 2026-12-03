import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { OrderBookSnapshot } from '../types';

const SYMBOL_SEED_PRICES: Record<string, number> = {
  INFY: 1520,
  TCS: 3890,
  RELIANCE: 2740,
};

async function ensureBotToken(): Promise<string> {
  const email = 'marketmaker.bot@apexlob.local';
  const password = 'bot-password-1234';
  try {
    const res = await api.login({ email, password });
    return res.token;
  } catch {
    const res = await api.register({
      name: 'Market Maker Bot',
      email,
      password,
    });
    return res.token;
  }
}

export function useBotSimulator(symbol: string, currentBook: OrderBookSnapshot | null) {
  const [enabled, setEnabled] = useState(false);
  const [ordersSent, setOrdersSent] = useState(0);
  const botTokenRef = useRef<string | null>(null);
  const openOrderIdsRef = useRef<string[]>([]);
  const bookRef = useRef<OrderBookSnapshot | null>(currentBook);
  bookRef.current = currentBook;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let timer: number | null = null;

    const tick = async () => {
      if (cancelled) return;
      try {
        if (!botTokenRef.current) {
          botTokenRef.current = await ensureBotToken();
        }
        const token = botTokenRef.current;
        const book = bookRef.current;

        const basePrice =
          book?.lastPrice ??
          (book?.bestBid && book?.bestAsk ? (book.bestBid + book.bestAsk) / 2 : null) ??
          SYMBOL_SEED_PRICES[symbol] ??
          1500;

        const roll = Math.random();

        // 15% cancel an existing bot order to simulate live book churn
        if (roll < 0.15 && openOrderIdsRef.current.length > 6) {
          const idx = Math.floor(Math.random() * openOrderIdsRef.current.length);
          const id = openOrderIdsRef.current.splice(idx, 1)[0];
          await api.cancelOrder(id, token).catch(() => {});
        } else if (roll < 0.35 && book && (book.bestBid || book.bestAsk)) {
          // 20% crossing / market taker order to generate live trades & chart ticks
          const side = Math.random() < 0.5 ? 'BUY' : 'SELL';
          const qty = 2 + Math.floor(Math.random() * 18);
          await api.placeOrder(
            { symbol, side, type: 'MARKET', price: 0, qty },
            token
          );
          setOrdersSent((n) => n + 1);
        } else {
          // 65% resting limit order around mid-price
          const side = Math.random() < 0.5 ? 'BUY' : 'SELL';
          const spreadOffset = (0.5 + Math.random() * 14) * (side === 'BUY' ? -1 : 1);
          const price = Math.max(10, Math.round((basePrice + spreadOffset) * 2) / 2);
          const qty = 5 + Math.floor(Math.random() * 40);

          const res = await api.placeOrder(
            { symbol, side, type: 'LIMIT', price, qty },
            token
          );
          if (res.order.status === 'OPEN' || res.order.status === 'PARTIAL') {
            openOrderIdsRef.current.push(res.order.id);
            if (openOrderIdsRef.current.length > 40) {
              openOrderIdsRef.current.shift();
            }
          }
          setOrdersSent((n) => n + 1);
        }
      } catch {
        // Keep simulator resilient if a single tick fails
      }

      if (!cancelled) {
        timer = window.setTimeout(tick, 420);
      }
    };

    void tick();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [enabled, symbol]);

  return {
    botEnabled: enabled,
    setBotEnabled: setEnabled,
    botOrdersSent: ordersSent,
  };
}
