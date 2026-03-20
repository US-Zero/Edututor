-- 010_match_chunks_rpc.sql
CREATE OR REPLACE FUNCTION match_chunks(
  query_embedding  vector(384),
  board_code       text,
  grade_num        smallint,
  subject_name     text,
  match_count      int DEFAULT 5
)
RETURNS TABLE (
  id            uuid,
  content       text,
  chapter_title text,
  chunk_index   int,
  token_count   int,
  similarity    float
)
LANGUAGE sql STABLE AS $$
  SELECT
    id,
    content,
    chapter_title,
    chunk_index,
    token_count,
    1 - (embedding <=> query_embedding) AS similarity
  FROM chunks
  WHERE board_code  = match_chunks.board_code
    AND grade       = match_chunks.grade_num
    AND subject     = match_chunks.subject_name
  ORDER BY embedding <=> query_embedding
  LIMIT match_count;
$$;
