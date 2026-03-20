import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function GET() {
  try {
    // Aggregate totals from queries table (always fresh)
    const { data: totals } = await supabaseAdmin
      .from('queries')
      .select('cost_pruned, cost_baseline, total_pruned_tokens, total_baseline_tokens, latency_ms, board_code')
      .not('answer', 'is', null);

    if (!totals || totals.length === 0) {
      return NextResponse.json({
        totalQueries: 0,
        totalCostPruned: 0,
        totalCostBaseline: 0,
        totalSaved: 0,
        avgSavingsPct: 0,
        avgLatencyMs: 0,
        avgPrunedTokens: 0,
        avgBaselineTokens: 0,
        byBoard: [],
      });
    }

    const totalQueries = totals.length;
    const totalCostPruned = totals.reduce((s, r) => s + Number(r.cost_pruned ?? 0), 0);
    const totalCostBaseline = totals.reduce((s, r) => s + Number(r.cost_baseline ?? 0), 0);
    const totalSaved = totalCostBaseline - totalCostPruned;
    const avgSavingsPct = totalCostBaseline > 0 ? (totalSaved / totalCostBaseline) * 100 : 0;
    const avgLatencyMs = totals.reduce((s, r) => s + (r.latency_ms ?? 0), 0) / totalQueries;
    const avgPrunedTokens = totals.reduce((s, r) => s + (r.total_pruned_tokens ?? 0), 0) / totalQueries;
    const avgBaselineTokens = totals.reduce((s, r) => s + (r.total_baseline_tokens ?? 0), 0) / totalQueries;

    // Per-board breakdown
    const boardMap = new Map<string, { queries: number; costPruned: number; costBaseline: number }>();
    for (const row of totals) {
      const b = row.board_code;
      const existing = boardMap.get(b) ?? { queries: 0, costPruned: 0, costBaseline: 0 };
      boardMap.set(b, {
        queries: existing.queries + 1,
        costPruned: existing.costPruned + Number(row.cost_pruned ?? 0),
        costBaseline: existing.costBaseline + Number(row.cost_baseline ?? 0),
      });
    }

    const byBoard = Array.from(boardMap.entries()).map(([board, stats]) => ({
      board,
      queries: stats.queries,
      avgSavingsPct:
        stats.costBaseline > 0
          ? Math.round(((stats.costBaseline - stats.costPruned) / stats.costBaseline) * 100)
          : 0,
      totalSaved: stats.costBaseline - stats.costPruned,
    }));

    return NextResponse.json({
      totalQueries,
      totalCostPruned,
      totalCostBaseline,
      totalSaved,
      avgSavingsPct: Math.round(avgSavingsPct),
      avgLatencyMs: Math.round(avgLatencyMs),
      avgPrunedTokens: Math.round(avgPrunedTokens),
      avgBaselineTokens: Math.round(avgBaselineTokens),
      byBoard,
    });
  } catch (err) {
    console.error('[/api/cost-stats] Error:', err);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
