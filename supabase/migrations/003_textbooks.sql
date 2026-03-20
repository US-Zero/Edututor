-- 003_textbooks.sql
CREATE TABLE textbooks (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_code              TEXT NOT NULL REFERENCES boards(code),
  grade                   SMALLINT NOT NULL CHECK (grade BETWEEN 1 AND 12),
  subject                 TEXT NOT NULL,
  title                   TEXT NOT NULL,
  language                TEXT NOT NULL DEFAULT 'en',
  file_path               TEXT,
  total_pages             INT,
  total_chunks            INT,
  full_chapter_avg_tokens INT,
  status                  TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'processing', 'ready', 'error')),
  error_msg               TEXT,
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  updated_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_textbooks_board_grade_subject
  ON textbooks(board_code, grade, subject);
