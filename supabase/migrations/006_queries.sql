-- 006_queries.sql
CREATE TABLE queries (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id              UUID REFERENCES sessions(id),
  textbook_id             UUID REFERENCES textbooks(id),
  board_code              TEXT NOT NULL,
  grade                   SMALLINT NOT NULL,
  subject                 TEXT NOT NULL,

  question                TEXT NOT NULL,
  answer                  TEXT,
  source_chunks           UUID[],

  query_tokens            INT,
  context_tokens          INT,
  answer_tokens           INT,
  total_pruned_tokens     INT GENERATED ALWAYS AS
                            (COALESCE(query_tokens,0) + COALESCE(context_tokens,0) + COALESCE(answer_tokens,0)) STORED,

  baseline_context_tokens INT,
  total_baseline_tokens   INT GENERATED ALWAYS AS
                            (COALESCE(query_tokens,0) + COALESCE(baseline_context_tokens,0) + COALESCE(answer_tokens,0)) STORED,

  model_used              TEXT,
  cost_per_1k_input       NUMERIC(10,8),
  cost_per_1k_output      NUMERIC(10,8),
  cost_pruned             NUMERIC(10,8),
  cost_baseline           NUMERIC(10,8),
  cost_savings_pct        NUMERIC(5,2) GENERATED ALWAYS AS (
    CASE WHEN cost_baseline > 0
      THEN ROUND(((cost_baseline - cost_pruned) / cost_baseline * 100)::NUMERIC, 2)
    ELSE 0 END
  ) STORED,

  latency_ms              INT,
  created_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_queries_session ON queries(session_id);
CREATE INDEX idx_queries_created ON queries(created_at DESC);
CREATE INDEX idx_queries_board   ON queries(board_code);
