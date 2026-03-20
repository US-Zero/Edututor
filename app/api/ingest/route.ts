import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { embed } from '@/lib/embeddings';
import { chunkText, estimateFullChapterAvgTokens } from '@/lib/chunker';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes (requires Vercel Pro; free tier = 60s)

function send(controller: ReadableStreamDefaultController, event: string, data: object) {
  const encoder = new TextEncoder();
  controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
}

export async function POST(req: NextRequest) {
  // Validate admin secret
  const adminSecret = req.headers.get('x-admin-secret');
  if (adminSecret !== process.env.ADMIN_SECRET) {
    return new Response('Unauthorized', { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  const boardCode = formData.get('boardCode') as string;
  const grade = parseInt(formData.get('grade') as string, 10);
  const subject = (formData.get('subject') as string)?.toLowerCase();
  const title = formData.get('title') as string;

  if (!file || !boardCode || !grade || !subject || !title) {
    return new Response('Missing required fields', { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      let textbookId: string | null = null;

      try {
        // ── Step 1: Upload PDF to Supabase Storage ──────────────────
        send(controller, 'progress', { step: 'upload', status: 'running', message: 'Uploading PDF...' });

        const buffer = Buffer.from(await file.arrayBuffer());
        const filePath = `textbooks/${boardCode}/${grade}/${subject}/${Date.now()}_${file.name}`;

        const { error: uploadError } = await supabaseAdmin.storage
          .from('textbooks')
          .upload(filePath, buffer, { contentType: 'application/pdf' });

        if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

        // ── Step 2: Create textbook record ──────────────────────────
        const { data: textbook, error: tbError } = await supabaseAdmin
          .from('textbooks')
          .insert({ board_code: boardCode, grade, subject, title, file_path: filePath, status: 'processing' })
          .select('id')
          .single();

        if (tbError || !textbook) throw new Error(`DB insert failed: ${tbError?.message}`);
        textbookId = textbook.id;

        send(controller, 'progress', { step: 'upload', status: 'done', message: 'PDF uploaded.' });

        // ── Step 3: Parse PDF ───────────────────────────────────────
        send(controller, 'progress', { step: 'parse', status: 'running', message: 'Extracting text from PDF...' });

        // Dynamic import to avoid edge runtime issues
        const pdfParse = (await import('pdf-parse')).default;
        const pdfData = await pdfParse(buffer);
        const rawText = pdfData.text;
        const totalPages = pdfData.numpages;

        send(controller, 'progress', {
          step: 'parse', status: 'done',
          message: `Text extracted (${totalPages} pages).`,
        });

        // ── Step 4: Chunk ───────────────────────────────────────────
        send(controller, 'progress', { step: 'chunk', status: 'running', message: 'Splitting into chunks...' });

        const rawChunks = chunkText(rawText, 400);
        const fullChapterAvgTokens = estimateFullChapterAvgTokens(rawChunks);

        const chunks = rawChunks.map((c, i) => ({
          ...c,
          chunkIndex: i,
          textbookId,
          boardCode,
          grade,
          subject,
        }));

        send(controller, 'progress', {
          step: 'chunk', status: 'done',
          message: `Split into ${chunks.length} chunks.`,
          total: chunks.length,
        });

        // ── Step 5: Embed ───────────────────────────────────────────
        send(controller, 'progress', {
          step: 'embed', status: 'running',
          message: `Generating embeddings (0/${chunks.length})...`,
          current: 0, total: chunks.length,
        });

        const BATCH_SIZE = 20;
        const DELAY_MS = 500;
        const embeddedChunks: { embedding: number[]; content: string; chapterNum: number | null; chapterTitle: string; tokenCount: number; chunkIndex: number }[] = [];

        for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
          const batch = chunks.slice(i, i + BATCH_SIZE);
          const embeddings = await Promise.all(batch.map(c => embed(c.content)));

          batch.forEach((c, j) => {
            embeddedChunks.push({ ...c, embedding: embeddings[j] });
          });

          send(controller, 'progress', {
            step: 'embed', status: 'running',
            message: `Generating embeddings (${Math.min(i + BATCH_SIZE, chunks.length)}/${chunks.length})...`,
            current: Math.min(i + BATCH_SIZE, chunks.length),
            total: chunks.length,
          });

          if (i + BATCH_SIZE < chunks.length) {
            await new Promise(r => setTimeout(r, DELAY_MS));
          }
        }

        send(controller, 'progress', {
          step: 'embed', status: 'done',
          message: `${embeddedChunks.length} embeddings generated.`,
        });

        // ── Step 6: Store to DB ─────────────────────────────────────
        send(controller, 'progress', { step: 'store', status: 'running', message: 'Storing to database...' });

        const DB_BATCH = 100;
        for (let i = 0; i < embeddedChunks.length; i += DB_BATCH) {
          const batch = embeddedChunks.slice(i, i + DB_BATCH).map(c => ({
            textbook_id: textbookId,
            board_code: boardCode,
            grade,
            subject,
            chapter_num: c.chapterNum,
            chapter_title: c.chapterTitle,
            chunk_index: c.chunkIndex,
            content: c.content,
            token_count: c.tokenCount,
            embedding: c.embedding,
          }));

          const { error: insertError } = await supabaseAdmin.from('chunks').insert(batch);
          if (insertError) throw new Error(`Chunk insert failed: ${insertError.message}`);
        }

        // ── Step 7: Finalise textbook record ────────────────────────
        await supabaseAdmin
          .from('textbooks')
          .update({
            status: 'ready',
            total_pages: totalPages,
            total_chunks: embeddedChunks.length,
            full_chapter_avg_tokens: fullChapterAvgTokens,
            updated_at: new Date().toISOString(),
          })
          .eq('id', textbookId);

        send(controller, 'progress', { step: 'store', status: 'done', message: 'Stored to database.' });
        send(controller, 'done', {
          message: 'Textbook ready!',
          textbookId,
          totalChunks: embeddedChunks.length,
          totalPages,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[/api/ingest] Error:', err);

        if (textbookId) {
          await supabaseAdmin
            .from('textbooks')
            .update({ status: 'error', error_msg: message })
            .eq('id', textbookId);
        }

        send(controller, 'error', { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
