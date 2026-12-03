import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Wifi, WifiOff } from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import { Order, OrderBookSnapshot, SymbolInfo, Trade, User } from './types';
import { useExchangeSocket } from './hooks/useExchangeSocket';
import { useBotSimulator } from './hooks/useBotSimulator';
import { DashboardPage } from './pages/DashboardPage';
import { TradingPage } from './pages/TradingPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { AuthModal } from './components/AuthModal';

const EngineMark: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-[#221B3A]" aria-hidden="true">
    <path d="M12 2C13.4 6.6 17.4 10.6 22 12C17.4 13.4 13.4 17.4 12 22C10.6 17.4 6.6 13.4 2 12C6.6 10.6 10.6 6.6 12 2Z" />
  </svg>
);

export function App() {
  const [page, setPage] = useState<'dashboard' | 'trade' | 'benchmark'>('dashboard');
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [activeSymbol, setActiveSymbol] = useState('INFY');

  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [book, setBook] = useState<OrderBookSnapshot | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setMyOrders([]);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setToken(null);
        setUser(null);
      });
  }, [token]);

  useEffect(() => {
    api
      .getSymbols()
      .then((res) => setSymbols(res.symbols))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .getBook(activeSymbol, 10)
      .then(setBook)
      .catch(() => {});
    api
      .getTrades(activeSymbol, 60)
      .then((res) => setTrades(res.trades))
      .catch(() => {});
  }, [activeSymbol]);

  useEffect(() => {
    if (!token) return;
    api
      .getMyOrders()
      .then((res) => setMyOrders(res.orders))
      .catch(() => {});
  }, [token]);

  const handleBook = useCallback(
    (snapshot: OrderBookSnapshot) => {
      if (snapshot.symbol === activeSymbol) {
        setBook(snapshot);
      }
    },
    [activeSymbol]
  );

  const handleTrades = useCallback(
    (incoming: Trade[]) => {
      const relevant = incoming.filter((t) => t.symbol === activeSymbol);
      if (relevant.length === 0) return;
      setTrades((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const fresh = relevant.filter((t) => !seen.has(t.id));
        return [...fresh.reverse(), ...prev].slice(0, 80);
      });
    },
    [activeSymbol]
  );

  const handleOrderUpdate = useCallback((updated: Order) => {
    setMyOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === updated.id);
      if (idx === -1) return [updated, ...prev].slice(0, 100);
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  const { connected } = useExchangeSocket({
    symbol: activeSymbol,
    token,
    onBook: handleBook,
    onTrades: handleTrades,
    onOrderUpdate: handleOrderUpdate,
  });

  const { botEnabled, setBotEnabled, botOrdersSent } = useBotSimulator(activeSymbol, book);

  const handleAuthSuccess = (newToken: string, newUser: User) => {
    setStoredToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = () => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setMyOrders([]);
  };

  return (
    <div className="min-h-screen bg-[#F6F5F9] text-[#171326] flex flex-col">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 flex-1 flex flex-col">
        <header className="h-16 flex items-center justify-between gap-4 mb-3">
          <button
            type="button"
            onClick={() => setPage('dashboard')}
            className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity"
          >
            <EngineMark />
            <span className="font-semibold tracking-tight text-[#171326] text-base">
              Order Matching
            </span>
          </button>

          <nav className="flex items-center gap-1 sm:gap-3 text-xs font-medium text-[#5B5570]">
            <button
              type="button"
              onClick={() => setPage('dashboard')}
              className={`px-4 py-1.5 rounded-full transition-colors ${
                page === 'dashboard'
                  ? 'bg-[#EAE6FA] text-[#171326] font-semibold'
                  : 'hover:text-[#171326]'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setPage('trade')}
              className={`px-4 py-1.5 rounded-full transition-colors ${
                page === 'trade'
                  ? 'bg-[#EAE6FA] text-[#171326] font-semibold'
                  : 'hover:text-[#171326]'
              }`}
            >
              Trading
            </button>
            <button
              type="button"
              onClick={() => setPage('benchmark')}
              className={`px-4 py-1.5 rounded-full transition-colors ${
                page === 'benchmark'
                  ? 'bg-[#EAE6FA] text-[#171326] font-semibold'
                  : 'hover:text-[#171326]'
              }`}
            >
              Benchmark
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <div
              className={`hidden sm:flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border ${
                connected
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                  : 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
              }`}
            >
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>{connected ? 'WS Live' : 'Offline'}</span>
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline text-xs font-medium text-[#4A455E]">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 rounded-full border border-[#DFD8F2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#221B3A] hover:bg-[#F2EFFB] transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-full bg-[#221B3A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#332954] transition-colors shadow-sm"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1">
          {page === 'dashboard' ? (
            <DashboardPage
              symbols={symbols}
              activeSymbol={activeSymbol}
              book={book}
              tradeCount={trades.length}
              onSelectSymbolAndTrade={(ticker) => {
                setActiveSymbol(ticker);
                setPage('trade');
              }}
              onOpenTrading={() => setPage('trade')}
              onOpenBenchmark={() => setPage('benchmark')}
            />
          ) : page === 'trade' ? (
            <TradingPage
              symbols={symbols}
              activeSymbol={activeSymbol}
              onSelectSymbol={setActiveSymbol}
              book={book}
              trades={trades}
              myOrders={myOrders}
              isAuthenticated={Boolean(user)}
              botEnabled={botEnabled}
              botOrdersSent={botOrdersSent}
              onToggleBot={() => setBotEnabled((v) => !v)}
              onRequireAuth={() => setAuthModalOpen(true)}
              onOrderSubmitted={(order) => handleOrderUpdate(order)}
              onOrderCancelled={(order) => handleOrderUpdate(order)}
            />
          ) : (
            <BenchmarkPage />
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default App;
