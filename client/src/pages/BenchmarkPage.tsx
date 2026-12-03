import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Gauge, Play, Zap } from 'lucide-react';
import { api } from '../api/client';
import { BenchmarkComparisonResult } from '../types';

const PRESET_COUNTS = [10_000, 25_000, 50_000, 100_000];

export const BenchmarkPage: React.FC = () => {
  const [count, setCount] = useState(10_000);
  const [compare, setCompare] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BenchmarkComparisonResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    setError(null);
    setRunning(true);
    try {
      const res = await api.runBenchmark(count, compare);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed');
    } finally {
      setRunning(false);
    }
  };

  const chartData = result
    ? [
        {
          name: 'Throughput (k orders/s)',
          Heap: Math.round((result.heap.ordersPerSec / 1000) * 10) / 10,
          ...(result.naive
            ? { Naive: Math.round((result.naive.ordersPerSec / 1000) * 10) / 10 }
            : {}),
        },
        {
          name: 'p99 Latency (µs)',
          Heap: result.heap.p99Us,
          ...(result.naive ? { Naive: result.naive.p99Us } : {}),
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="rounded-3xl border border-[#E7E3F3] bg-gradient-to-br from-[#F4F1FC] via-white to-[#ECE7FA] p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_8px_30px_rgba(34,27,58,0.04)]">
        <div>
          <h1 className="text-xl font-semibold text-[#171326] tracking-tight flex items-center gap-2">
            <Gauge className="h-5 w-5 text-[#5A4AD1]" />
            Engine Benchmark
          </h1>
          <p className="text-xs text-[#5B5570] mt-1">
            Indexed Heap O(log n) vs. Naive Sorted Array O(n) · 10% cancels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-full bg-white p-1 border border-[#E7E3F3]">
            {PRESET_COUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCount(preset)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono transition-all ${
                  count === preset
                    ? 'bg-[#221B3A] text-white font-medium'
                    : 'text-[#6B6582] hover:text-[#171326]'
                }`}
              >
                {preset.toLocaleString()}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#4A455E] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
              className="rounded border-[#C7BFEF] text-[#221B3A]"
            />
            Compare Naive O(n)
          </label>

          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="flex items-center gap-2 rounded-full bg-[#221B3A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#332954] disabled:opacity-50 shadow-sm transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {running ? 'Running...' : `Run ${count.toLocaleString()} Orders`}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs text-[#9F1239]">
          {error}
        </div>
      )}

      {!result ? (
        <div className="rounded-3xl border border-dashed border-[#D7CFF0] bg-white/80 py-16 text-center text-sm text-[#6B6582]">
          Select an order volume (e.g., <span className="font-mono text-[#171326] font-semibold">10,000</span> or{' '}
          <span className="font-mono text-[#171326] font-semibold">100,000</span>) and click{' '}
          <span className="text-[#221B3A] font-semibold">Run Orders</span> to measure throughput and p50/p99 latency.
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="rounded-3xl border border-[#E7E3F3] bg-white p-5 shadow-[0_6px_24px_rgba(34,27,58,0.03)]">
              <span className="text-[11px] font-medium text-[#7A7490] uppercase">Heap Elapsed</span>
              <p className="mt-1.5 text-2xl font-mono font-bold text-[#171326] tabular-nums">
                {result.heap.elapsedMs} <span className="text-xs font-normal text-[#7A7490]">ms</span>
              </p>
            </div>
            <div className="rounded-3xl border border-[#E7E3F3] bg-white p-5 shadow-[0_6px_24px_rgba(34,27,58,0.03)]">
              <span className="text-[11px] font-medium text-[#7A7490] uppercase">Heap Throughput</span>
              <p className="mt-1.5 text-2xl font-mono font-bold text-[#0E9365] tabular-nums">
                {result.heap.ordersPerSec.toLocaleString()}
                <span className="text-xs font-normal text-[#7A7490]"> /s</span>
              </p>
            </div>
            <div className="rounded-3xl border border-[#E7E3F3] bg-white p-5 shadow-[0_6px_24px_rgba(34,27,58,0.03)]">
              <span className="text-[11px] font-medium text-[#7A7490] uppercase">Heap p50</span>
              <p className="mt-1.5 text-2xl font-mono font-bold text-[#5A4AD1] tabular-nums">
                {result.heap.p50Us} <span className="text-xs font-normal text-[#7A7490]">µs</span>
              </p>
            </div>
            <div className="rounded-3xl border border-[#E7E3F3] bg-white p-5 shadow-[0_6px_24px_rgba(34,27,58,0.03)]">
              <span className="text-[11px] font-medium text-[#7A7490] uppercase">Heap p99</span>
              <p className="mt-1.5 text-2xl font-mono font-bold text-[#171326] tabular-nums">
                {result.heap.p99Us} <span className="text-xs font-normal text-[#7A7490]">µs</span>
              </p>
            </div>
            <div className="rounded-3xl bg-[#221B3A] p-5 text-white shadow-[0_12px_30px_rgba(34,27,58,0.14)]">
              <span className="text-[11px] text-[#C7BFEF] uppercase flex items-center gap-1">
                <Zap className="h-3.5 w-3.5 text-[#C7BFEF]" /> Speedup vs Naive
              </span>
              <p className="mt-1.5 text-2xl font-mono font-bold text-white tabular-nums">
                {result.speedupFactor ? `${result.speedupFactor}x` : 'N/A'}
              </p>
            </div>
          </div>

          {result.naiveNote && (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-xs text-[#92400E]">
              {result.naiveNote} For 100k–1M naive vs. heap benchmarks, run{' '}
              <code className="font-mono bg-white/70 px-1.5 py-0.5 rounded">npm run bench:engine</code>.
            </div>
          )}

          {/* Chart & Comparison Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-3xl border border-[#E7E3F3] bg-white p-5 h-[330px] flex flex-col shadow-[0_8px_30px_rgba(34,27,58,0.04)]">
              <h2 className="text-sm font-semibold text-[#171326] mb-3 tracking-tight">
                Indexed Heap O(log n) vs Naive Sorted Array O(n)
              </h2>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEBF8" />
                    <XAxis dataKey="name" tick={{ fill: '#6B6582', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#6B6582', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#221B3A',
                        borderColor: '#3B3063',
                        borderRadius: '14px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Heap" fill="#5A4AD1" radius={[6, 6, 0, 0]} />
                    {result.naive && (
                      <Bar dataKey="Naive" fill="#E11D48" radius={[6, 6, 0, 0]} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E7E3F3] bg-white overflow-hidden shadow-[0_8px_30px_rgba(34,27,58,0.04)]">
              <div className="px-5 py-4 border-b border-[#EFEBF8]">
                <h2 className="text-sm font-semibold text-[#171326] tracking-tight">Benchmark Breakdown</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9FD] text-[#7A7490] border-b border-[#EFEBF8]">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Metric</th>
                    <th className="px-5 py-2.5 text-right text-[#5A4AD1] font-semibold">Indexed Heap</th>
                    {result.naive && (
                      <th className="px-5 py-2.5 text-right text-[#D92D53] font-semibold">Naive Array</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F0FA] font-mono tabular-nums">
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">Orders Processed</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.orderCount.toLocaleString()}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.orderCount.toLocaleString()}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">Elapsed Time (ms)</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.elapsedMs}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.elapsedMs}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">Throughput (orders/sec)</td>
                    <td className="px-5 py-2.5 text-right text-[#0E9365] font-semibold">
                      {result.heap.ordersPerSec.toLocaleString()}
                    </td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#D92D53]">
                        {result.naive.ordersPerSec.toLocaleString()}
                      </td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">p50 Latency (µs)</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.p50Us}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.p50Us}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">p95 Latency (µs)</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.p95Us}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.p95Us}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">p99 Latency (µs)</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.p99Us}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.p99Us}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">Trades Executed</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.tradesExecuted.toLocaleString()}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.tradesExecuted.toLocaleString()}</td>
                    )}
                  </tr>
                  <tr>
                    <td className="px-5 py-2.5 font-sans text-[#4A455E]">Cancels Succeeded</td>
                    <td className="px-5 py-2.5 text-right text-[#171326]">{result.heap.cancelsSucceeded.toLocaleString()}</td>
                    {result.naive && (
                      <td className="px-5 py-2.5 text-right text-[#171326]">{result.naive.cancelsSucceeded.toLocaleString()}</td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
