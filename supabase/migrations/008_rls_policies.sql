-- 008_rls_policies.sql

-- Textbooks: public read (ready only), service-role write
ALTER TABLE textbooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read textbooks"
  ON textbooks FOR SELECT USING (status = 'ready');

-- Chunks: public read
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read chunks"
  ON chunks FOR SELECT USING (true);

-- Sessions: owner only (matched by session_key app setting)
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "session owner"
  ON sessions FOR ALL
  USING (session_key = current_setting('app.session_key', true));

-- Queries: service role only (no direct client access)
ALTER TABLE queries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service role only queries"
  ON queries FOR ALL
  USING (auth.role() = 'service_role');

-- Boards: public read
ALTER TABLE boards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read boards"
  ON boards FOR SELECT USING (true);
