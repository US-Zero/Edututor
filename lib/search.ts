import { embed } from './embeddings';
import { supabaseAdmin } from './supabase';

export interface Chunk {
  id: string;
  content: string;
  chapter_title: string;
  chunk_index: number;
  token_count: number;
  similarity: number;
}

export interface PrunedContext {
  chunks: Chunk[];
  systemPrompt: string;
  userPrompt: string;
  contextTokens: number;
  sourceChapters: string[];
}

export async function buildPrunedContext(
  question: string,
  boardCode: string,
  grade: number,
  subject: string,
  topK = 5
): Promise<PrunedContext> {
  // Step 1: Embed the question
  const queryEmbedding = await embed(question);

  // Step 2: Vector similarity search — top-K relevant chunks only
  const { data: chunks, error } = await supabaseAdmin.rpc('match_chunks', {
    query_embedding: queryEmbedding,
    board_code: boardCode,
    grade_num: grade,
    subject_name: subject.toLowerCase(),
    match_count: topK,
  });

  if (error) throw new Error(`Vector search failed: ${error.message}`);
  if (!chunks || chunks.length === 0) return buildEmptyContext(question, boardCode, grade, subject);

  // Step 3: Assemble compact prompt
  const contextText = (chunks as Chunk[])
    .map((c, i) => `[Excerpt ${i + 1} — ${c.chapter_title}]\n${c.content}`)
    .join('\n\n---\n\n');

  const contextTokens = (chunks as Chunk[]).reduce((sum, c) => sum + (c.token_count ?? 0), 0);
 const sourceChapters = Array.from(new Set((chunks as Chunk[]).map(c => c.chapter_title).filter(Boolean)));

  const systemPrompt = `You are a curriculum-aligned tutor for ${boardCode} Grade ${grade} ${subject}.
Answer ONLY using the provided textbook excerpts below.
Give clear, grade-appropriate explanations. Use bullet points or numbered steps when helpful.
If the answer cannot be found in the excerpts, say exactly: "I couldn't find this topic in your textbook. Try asking your teacher."
Do not use any knowledge outside these excerpts.

TEXTBOOK EXCERPTS:
${contextText}`;

  const userPrompt = question;

  return { chunks: chunks as Chunk[], systemPrompt, userPrompt, contextTokens, sourceChapters };
}

function buildEmptyContext(question: string, boardCode: string, grade: number, subject: string): PrunedContext {
  const systemPrompt = `You are a curriculum-aligned tutor for ${boardCode} Grade ${grade} ${subject}.
No relevant textbook content was found for this question.
Respond with: "I couldn't find this topic in your textbook. Try rephrasing your question or asking your teacher."`;

  return {
    chunks: [],
    systemPrompt,
    userPrompt: question,
    contextTokens: 0,
    sourceChapters: [],
  };
}
