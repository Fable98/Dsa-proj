import {
  BenchmarkComparisonResult,
  Order,
  OrderBookSnapshot,
  OrderType,
  Side,
  SymbolInfo,
  Trade,
  User,
} from '../types';

const TOKEN_KEY = 'apexlob_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const authToken = token !== undefined ? token : getStoredToken();

  const res = await fetch(path, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...headers,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return requestJson<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      token: null,
    });
  },

  login(payload: { email: string; password: string }) {
    return requestJson<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      token: null,
    });
  },

  me() {
    return requestJson<{ user: User }>('/auth/me');
  },

  getSymbols() {
    return requestJson<{ symbols: SymbolInfo[] }>('/symbols', { token: null });
  },

  getBook(symbol: string, levels = 10) {
    return requestJson<OrderBookSnapshot>(`/book/${symbol}?levels=${levels}`, { token: null });
  },

  getTrades(symbol: string, limit = 60) {
    return requestJson<{ symbol: string; trades: Trade[] }>(
      `/trades/${symbol}?limit=${limit}`,
      { token: null }
    );
  },

  placeOrder(
    payload: { symbol: string; side: Side; type: OrderType; price: number; qty: number },
    token?: string
  ) {
    return requestJson<{ order: Order; trades: Trade[] }>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
      token,
    });
  },

  cancelOrder(id: string, token?: string) {
    return requestJson<{ order: Order }>(`/orders/${id}`, {
      method: 'DELETE',
      token,
    });
  },

  getMyOrders(symbol?: string) {
    const q = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
    return requestJson<{ orders: Order[] }>(`/orders/mine${q}`);
  },

  runBenchmark(count: number, compare: boolean) {
    return requestJson<BenchmarkComparisonResult>(
      `/stats/benchmark?count=${count}&compare=${compare}`,
      { token: null }
    );
  },
};
