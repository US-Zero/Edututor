import { NextRequest, NextResponse } from 'next/server';
import { buildPrunedContext } from '@/lib/search';
import { callLLM, withRetry } from '@/lib/llm';
import { supabaseAdmin } from '@/lib/supabase';
import { estimateTokens } from '@/lib/utils';

export const runtime = 'nodejs';

// Simple in-memory rate limiter (per session, 30 req/hour)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(sessionId: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(sessionId);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(sessionId, { count: 1, resetAt: now + 3600_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count++;
  return true;
}

export async function POST(req: NextRequest) {
  const start = Date.now();

  let body: {
    question: string;
    boardCode: string;
    grade: number;
    subject: string;
    sessionId: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { question, boardCode, grade, subject, sessionId } = body;

  if (!question || !boardCode || !grade || !subject || !sessionId) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  if (question.length > 500) {
    return NextResponse.json({ error: 'Question too long (max 500 chars)' }, { status: 400 });
  }

  if (!checkRateLimit(sessionId)) {
    return NextResponse.json(
      { error: 'Rate limit reached. Please wait an hour before asking more questions.' },
      { status: 429 }
    );
  }

  try {
    // ── Step 1: Context Pruning ─────────────────────────────────────
    const ctx = await buildPrunedContext(question, boardCode, grade, subject);

    // ── Step 2: LLM Call ────────────────────────────────────────────
    const llmResult = await withRetry(() => callLLM(ctx.systemPrompt, ctx.userPrompt));

    const latencyMs = Date.now() - start;

    // ── Step 3: Cost Accounting ─────────────────────────────────────
    const queryTokens = estimateTokens(question);
    const contextTokens = ctx.contextTokens;
    const answerTokens = llmResult.outputTokens;

    // Get baseline avg tokens from textbooks table for this board/grade/subject
    const { data: textbookData } = await supabaseAdmin
      .from('textbooks')
      .select('full_chapter_avg_tokens')
      .eq('board_code', boardCode)
      .eq('grade', grade)
      .eq('subject', subject.toLowerCase())
      .eq('status', 'ready')
      .limit(1)
      .single();

    const baselineContextTokens = textbookData?.full_chapter_avg_tokens ?? contextTokens * 6;

    const costPruned =
      ((queryTokens + contextTokens) / 1000) * llmResult.costPer1kInput +
      (answerTokens / 1000) * llmResult.costPer1kOutput;

    const costBaseline =
      ((queryTokens + baselineContextTokens) / 1000) * llmResult.costPer1kInput +
      (answerTokens / 1000) * llmResult.costPer1kOutput;

    const savingsPct =
      costBaseline > 0 ? ((costBaseline - costPruned) / costBaseline) * 100 : 0;

    // ── Step 4: Upsert session + log query ──────────────────────────
    const { data: sessionRow } = await supabaseAdmin
      .from('sessions')
      .upsert({ session_key: sessionId, board_code: boardCode, grade, subject })
      .select('id')
      .single();

    const { data: textbookRow } = await supabaseAdmin
      .from('textbooks')
      .select('id')
      .eq('board_code', boardCode)
      .eq('grade', grade)
      .eq('subject', subject.toLowerCase())
      .eq('status', 'ready')
      .limit(1)
      .single();

    await supabaseAdmin.from('queries').insert({
      session_id: sessionRow?.id ?? null,
      textbook_id: textbookRow?.id ?? null,
      board_code: boardCode,
      grade,
      subject: subject.toLowerCase(),
      question,
      answer: llmResult.answer,
      source_chunks: ctx.chunks.map(c => c.id),
      query_tokens: queryTokens,
      context_tokens: contextTokens,
      answer_tokens: answerTokens,
      baseline_context_tokens: baselineContextTokens,
      model_used: llmResult.model,
      cost_per_1k_input: llmResult.costPer1kInput,
      cost_per_1k_output: llmResult.costPer1kOutput,
      cost_pruned: costPruned,
      cost_baseline: costBaseline,
      latency_ms: latencyMs,
    });

    return NextResponse.json({
      answer: llmResult.answer,
      sourceChapters: ctx.sourceChapters,
      costPruned,
      costBaseline,
      savingsPct: Math.round(savingsPct),
      latencyMs,
      model: llmResult.model,
    });
  } catch (err) {
    console.error('[/api/ask] Error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
