-- 004_chunks.sql
CREATE TABLE chunks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  textbook_id   UUID NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  board_code    TEXT NOT NULL,
  grade         SMALLINT NOT NULL,
  subject       TEXT NOT NULL,
  chapter_num   SMALLINT,
  chapter_title TEXT,
  chunk_index   INT NOT NULL,
  content       TEXT NOT NULL,
  token_count   INT,
  embedding     vector(384),    -- HuggingFace all-MiniLM-L6-v2 (free)
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- HNSW index for fast approximate nearest-neighbour search
CREATE INDEX idx_chunks_embedding
  ON chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Filter index for board/grade/subject scoping
CREATE INDEX idx_chunks_scope ON chunks(board_code, grade, subject);
