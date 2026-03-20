'use client';

import { useEffect, useState } from 'react';

interface Stats {
  totalQueries: number;
  totalCostPruned: number;
  totalCostBaseline: number;
  totalSaved: number;
  avgSavingsPct: number;
  avgLatencyMs: number;
  avgPrunedTokens: number;
  avgBaselineTokens: number;
  byBoard: { board: string; queries: number; avgSavingsPct: number; totalSaved: number }[];
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/cost-stats')
      .then(r => r.json())
      .then(data => { setStats(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-56px)] text-muted-foreground">
        Loading dashboard…
      </div>
    );
  }

  const empty = !stats || stats.totalQueries === 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-1" style={{ fontFamily: 'var(--font-serif)' }}>
          💰 Cost Savings Dashboard
        </h1>
        <p className="text-muted-foreground">How Context Pruning saves money for rural India</p>
      </div>

      {empty ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center">
          <p className="text-4xl mb-3">📊</p>
          <p className="text-lg font-medium text-foreground mb-1">No data yet</p>
          <p className="text-sm text-muted-foreground">Ask some questions on the chat page to see cost savings here.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Stat cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total Queries" value={stats!.totalQueries.toLocaleString()} />
            <StatCard label="Actual Cost" value={`$${stats!.totalCostPruned.toFixed(4)}`} />
            <StatCard label="Would Have Cost" value={`$${stats!.totalCostBaseline.toFixed(4)}`} muted />
            <StatCard
              label="Total Saved"
              value={`$${stats!.totalSaved.toFixed(4)}`}
              sub={`${stats!.avgSavingsPct}% avg`}
              green
            />
          </div>

          {/* Token comparison */}
          <div className="bg-white border border-border rounded-2xl p-6">
            <h2 className="font-semibold text-foreground mb-4">Token Usage Per Query (Average)</h2>
            <div className="space-y-3">
              <TokenBar
                label="With Context Pruning"
                tokens={stats!.avgPrunedTokens}
                max={stats!.avgBaselineTokens}
                color="bg-primary"
              />
              <TokenBar
                label="Full Chapter (Baseline)"
                tokens={stats!.avgBaselineTokens}
                max={stats!.avgBaselineTokens}
                color="bg-slate-300"
              />
            </div>
          </div>

          {/* Board breakdown */}
          {stats!.byBoard.length > 0 && (
            <div className="bg-white border border-border rounded-2xl p-6">
              <h2 className="font-semibold text-foreground mb-4">Savings by Board</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="pb-2 font-medium">Board</th>
                    <th className="pb-2 font-medium text-right">Queries</th>
                    <th className="pb-2 font-medium text-right">Avg Saved</th>
                    <th className="pb-2 font-medium text-right">$ Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {stats!.byBoard.map(row => (
                    <tr key={row.board} className="border-b border-border last:border-0">
                      <td className="py-2.5 font-medium text-foreground">{row.board}</td>
                      <td className="py-2.5 text-right text-muted-foreground">{row.queries.toLocaleString()}</td>
                      <td className="py-2.5 text-right text-emerald-600 font-medium">{row.avgSavingsPct}%</td>
                      <td className="py-2.5 text-right text-emerald-600">${row.totalSaved.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Latency */}
          <div className="bg-white border border-border rounded-2xl p-6">
            <h2 className="font-semibold text-foreground mb-2">Response Latency</h2>
            <p className="text-muted-foreground text-sm">
              Average: <span className="text-foreground font-medium">{(stats!.avgLatencyMs / 1000).toFixed(1)}s</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, green, muted }: {
  label: string; value: string; sub?: string; green?: boolean; muted?: boolean;
}) {
  return (
    <div className="bg-white border border-border rounded-2xl p-5">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <p className={`text-2xl font-bold ${green ? 'text-emerald-600' : muted ? 'text-muted-foreground' : 'text-foreground'}`}>
        {value}
      </p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

function TokenBar({ label, tokens, max, color }: {
  label: string; tokens: number; max: number; color: string;
}) {
  const pct = max > 0 ? Math.round((tokens / max) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span>{label}</span>
        <span>{Math.round(tokens).toLocaleString()} tokens</span>
      </div>
      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
