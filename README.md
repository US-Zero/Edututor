# EduTutor India

AI-powered, curriculum-aligned tutoring for Indian state board students. Answers come directly from uploaded textbooks using a **Context Pruning** pipeline that cuts API costs ~80% vs full-context RAG.

---

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works)
- An [Anthropic API key](https://console.anthropic.com) (Claude Haiku)
- An [OpenAI API key](https://platform.openai.com) (for embeddings)

---

## Local Setup

### 1. Clone and install

```bash
git clone <your-repo-url>
cd edututor-india
npm install
```

### 2. Configure environment variables

```bash
cp .env.local.example .env.local
```

Edit `.env.local` and fill in all values:

| Variable | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |
| `OPENAI_API_KEY` | platform.openai.com → API Keys |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service_role |
| `ADMIN_SECRET` | Make up any long random string |

### 3. Set up Supabase database

In your Supabase project, go to **SQL Editor** and run each migration file **in order**:

```
supabase/migrations/001_enable_extensions.sql
supabase/migrations/002_boards.sql
supabase/migrations/003_textbooks.sql
supabase/migrations/004_chunks.sql
supabase/migrations/005_sessions.sql
supabase/migrations/006_queries.sql
supabase/migrations/007_cost_stats_view.sql
supabase/migrations/008_rls_policies.sql
supabase/migrations/009_seed_boards.sql
supabase/migrations/010_match_chunks_rpc.sql
```

> **Important:** Run 001 first to enable the `vector` extension before creating the chunks table.

### 4. Create Supabase Storage bucket

In Supabase → Storage, create a bucket named `textbooks` (private).

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Uploading Your First Textbook

1. Go to `/admin/upload`
2. Enter your `ADMIN_SECRET`
3. Select board, grade, subject, enter a title
4. Upload a PDF textbook
5. Wait for all 5 steps to complete (embedding takes ~2–5 min for a 200-page book)
6. Go to `/` → select the same board/grade/subject → Start Learning

### Test with curl

```bash
curl -X POST http://localhost:3000/api/ingest \
  -H "x-admin-secret: your_admin_secret" \
  -F "file=@textbook.pdf" \
  -F "boardCode=CBSE" \
  -F "grade=7" \
  -F "subject=Science" \
  -F "title=NCERT Science Grade 7"
```

---

## Testing the Q&A Pipeline

```bash
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "question": "What is photosynthesis?",
    "boardCode": "CBSE",
    "grade": 7,
    "subject": "Science",
    "sessionId": "test-session-1"
  }'
```

---

## Deploying to Vercel

1. Push to GitHub:
   ```bash
   git init && git add . && git commit -m "Initial commit"
   git remote add origin <your-github-repo-url>
   git push -u origin main
   ```

2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import your repo

3. In Vercel project settings → **Environment Variables**, add all variables from `.env.local`

4. Deploy. Vercel auto-deploys on every push to `main`.

5. After deploy, verify `/api/ask` works end-to-end.

### Optional: Auto-refresh cost_stats view

In Supabase → SQL Editor:

```sql
SELECT cron.schedule(
  'refresh-cost-stats',
  '*/10 * * * *',
  'SELECT refresh_cost_stats();'
);
```

---

## Architecture Overview

```
Student Question
    ↓
/api/ask
    ↓
Embed question (OpenAI text-embedding-3-small)
    ↓
pgvector similarity search → top 5 chunks
    ↓
Assemble compact prompt (~1500 tokens)
    ↓
Claude Haiku → Answer
    ↓
Log cost metrics to queries table
    ↓
Return answer + source chapters + savings %
```

This is **Context Pruning**: instead of sending an entire chapter (~8000 tokens) to the LLM, we retrieve only the 5 most relevant paragraphs (~1500 tokens), cutting cost by ~80%.

---

## Pages

| Route | Description |
|---|---|
| `/` | Board / grade / subject selector |
| `/chat` | Main tutoring chat interface |
| `/dashboard` | Cost savings metrics |
| `/admin/upload` | Upload new textbooks (requires ADMIN_SECRET) |

---

## Switching LLM Provider

Change `LLM_PROVIDER` in your env vars — no code changes needed:

| Value | Model |
|---|---|
| `claude` | Claude Haiku (default, recommended) |
| `openai` | GPT-4o-mini |
| `groq` | Llama-3.1-70B (fastest, best for slow connections) |
