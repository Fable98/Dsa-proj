import { useEffect, useRef, useState } from 'react';
import { Order, OrderBookSnapshot, Trade } from '../types';

interface UseExchangeSocketOptions {
  symbol: string;
  token: string | null;
  onBook: (snapshot: OrderBookSnapshot) => void;
  onTrades: (trades: Trade[]) => void;
  onOrderUpdate: (order: Order) => void;
}

export function useExchangeSocket({
  symbol,
  token,
  onBook,
  onTrades,
  onOrderUpdate,
}: UseExchangeSocketOptions) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const callbacksRef = useRef({ onBook, onTrades, onOrderUpdate });
  callbacksRef.current = { onBook, onTrades, onOrderUpdate };

  const activeSymbolRef = useRef(symbol);
  activeSymbolRef.current = symbol;

  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws${qs}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        const sym = activeSymbolRef.current;
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            channels: [`book:${sym}`, `trades:${sym}`],
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (!msg.payload) return;

          if (msg.payload.type === 'book') {
            callbacksRef.current.onBook(msg.payload.data);
          } else if (msg.payload.type === 'trades') {
            callbacksRef.current.onTrades(msg.payload.data);
          } else if (msg.payload.type === 'order_update') {
            callbacksRef.current.onOrderUpdate(msg.payload.data);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [token]);

  // Switch symbol channel subscriptions dynamically without dropping WS connection
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    ws.send(
      JSON.stringify({
        type: 'subscribe',
        channels: [`book:${symbol}`, `trades:${symbol}`],
      })
    );

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'unsubscribe',
            channels: [`book:${symbol}`, `trades:${symbol}`],
          })
        );
      }
    };
  }, [symbol]);

  return { connected };
}
