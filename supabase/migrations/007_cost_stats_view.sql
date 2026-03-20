-- 007_cost_stats_view.sql
CREATE MATERIALIZED VIEW cost_stats AS
SELECT
  DATE_TRUNC('day', created_at)  AS day,
  board_code,
  COUNT(*)                        AS total_queries,
  SUM(total_pruned_tokens)        AS total_pruned_tokens,
  SUM(total_baseline_tokens)      AS total_baseline_tokens,
  SUM(cost_pruned)                AS total_cost_pruned,
  SUM(cost_baseline)              AS total_cost_baseline,
  AVG(cost_savings_pct)           AS avg_savings_pct,
  AVG(latency_ms)                 AS avg_latency_ms,
  AVG(context_tokens)             AS avg_context_tokens,
  AVG(baseline_context_tokens)    AS avg_baseline_tokens
FROM queries
WHERE answer IS NOT NULL
GROUP BY 1, 2;

CREATE UNIQUE INDEX ON cost_stats(day, board_code);

-- Refresh function (called by cron every 10 min)
CREATE OR REPLACE FUNCTION refresh_cost_stats()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY cost_stats;
END;
$$;
