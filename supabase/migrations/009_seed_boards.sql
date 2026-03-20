-- 009_seed_boards.sql
INSERT INTO boards (code, name) VALUES
  ('CBSE',    'Central Board of Secondary Education'),
  ('GSEB',    'Gujarat Secondary and Higher Secondary Education Board'),
  ('MSBSHSE', 'Maharashtra State Board of Secondary & Higher Secondary Education'),
  ('RBSE',    'Rajasthan Board of Secondary Education'),
  ('MPBSE',   'Madhya Pradesh Board of Secondary Education')
ON CONFLICT (code) DO NOTHING;
