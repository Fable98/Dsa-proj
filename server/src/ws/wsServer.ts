import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { Matcher } from '../engine/matcher';
import { verifyToken } from '../middleware/auth';
import { ChannelHandler, PubSubBus } from '../redis/pubsub';

interface ClientMessage {
  type: 'subscribe' | 'unsubscribe' | 'auth' | 'ping';
  channels?: string[];
  token?: string;
}

export function attachWebSocketServer(
  server: http.Server,
  pubsub: PubSubBus,
  matcher: Matcher
): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const subscriptions = new Map<string, ChannelHandler>();
    let authedUserId: string | null = null;

    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    if (queryToken) {
      try {
        authedUserId = verifyToken(queryToken).id;
      } catch {
        // Ignore invalid initial token; client can still subscribe to public feeds
      }
    }

    const subscribeChannel = async (channel: string) => {
      if (subscriptions.has(channel)) return;

      if (channel.startsWith('user:')) {
        const targetUser = channel.slice('user:'.length);
        if (!authedUserId || authedUserId !== targetUser) {
          ws.send(
            JSON.stringify({
              type: 'error',
              error: `Unauthorized channel subscription: ${channel}`,
            })
          );
          return;
        }
      }

      const handler: ChannelHandler = (message, ch) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ channel: ch, payload: JSON.parse(message) }));
        }
      };

      subscriptions.set(channel, handler);
      await pubsub.subscribe(channel, handler);

      // Push initial order book snapshot immediately upon subscribing to book:{symbol}
      if (channel.startsWith('book:')) {
        const symbol = channel.slice('book:'.length).toUpperCase();
        if (matcher.hasSymbol(symbol) && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              channel,
              payload: { type: 'book', data: matcher.getDepth(symbol, 10) },
            })
          );
        }
      }
    };

    const unsubscribeChannel = async (channel: string) => {
      const handler = subscriptions.get(channel);
      if (!handler) return;
      subscriptions.delete(channel);
      await pubsub.unsubscribe(channel, handler);
    };

    if (authedUserId) {
      void subscribeChannel(`user:${authedUserId}`);
    }

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as ClientMessage;

        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          return;
        }

        if (msg.type === 'auth' && msg.token) {
          try {
            const user = verifyToken(msg.token);
            authedUserId = user.id;
            await subscribeChannel(`user:${user.id}`);
            ws.send(JSON.stringify({ type: 'authed', userId: user.id }));
          } catch {
            ws.send(JSON.stringify({ type: 'error', error: 'Invalid auth token' }));
          }
          return;
        }

        if (msg.type === 'subscribe' && Array.isArray(msg.channels)) {
          for (const ch of msg.channels) {
            await subscribeChannel(String(ch));
          }
          return;
        }

        if (msg.type === 'unsubscribe' && Array.isArray(msg.channels)) {
          for (const ch of msg.channels) {
            await unsubscribeChannel(String(ch));
          }
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', error: 'Malformed WebSocket message' }));
      }
    });

    ws.on('close', () => {
      for (const [channel, handler] of subscriptions.entries()) {
        void pubsub.unsubscribe(channel, handler);
      }
      subscriptions.clear();
    });
  });

  return wss;
}
