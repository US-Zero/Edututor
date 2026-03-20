// Rough token estimator (1 token ≈ 4 chars for English)
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface TextChunk {
  content: string;
  chapterNum: number | null;
  chapterTitle: string;
  chunkIndex: number;
  tokenCount: number;
}

// Patterns that indicate exercise/question content to de-prioritize
const EXERCISE_PATTERNS = [
  /^exercise\s+\d+/i,
  /^try\s+these/i,
  /^think,\s*discuss/i,
  /^do\s+this/i,
  /^\d+\.\s+find\s+the/i,
  /^\d+\.\s+solve/i,
  /^\d+\.\s+calculate/i,
  /^fill\s+in\s+the\s+blanks/i,
  /^true\s+or\s+false/i,
];

const CHAPTER_PATTERNS = [
  /^chapter\s+\d+[\s:\-–—]+(.{0,80})/i,
  /^unit\s+\d+[\s:\-–—]+(.{0,80})/i,
  /^\d+\.\s+[A-Z][a-zA-Z\s]{3,60}$/m,
  /^CHAPTER\s+[IVXLCDM\d]+[\s:\-–—]+(.{0,80})/i,
];

// Patterns that indicate this is theory/explanation content
const THEORY_PATTERNS = [
  /we know that/i,
  /is defined as/i,
  /is called/i,
  /for example/i,
  /let us/i,
  /recall that/i,
  /note that/i,
  /therefore/i,
  /thus/i,
  /hence/i,
  /property/i,
  /definition/i,
];

function isExerciseContent(text: string): boolean {
  const firstLine = text.split('\n')[0].trim();
  return EXERCISE_PATTERNS.some(p => p.test(firstLine));
}

function isTheoryContent(text: string): boolean {
  return THEORY_PATTERNS.some(p => p.test(text));
}

function detectChapterHeading(line: string): string | null {
  const trimmed = line.trim();
  for (const pattern of CHAPTER_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match) return trimmed.slice(0, 80);
  }
  return null;
}

export function chunkText(
  text: string,
  maxTokens: number = 400
): Omit<TextChunk, 'chunkIndex'>[] {
  const lines = text.split('\n');
  const chapters: { title: string; num: number | null; content: string }[] = [];
  let currentChapter = { title: 'Introduction', num: null as number | null, content: '' };
  let chapterCount = 0;

  for (const line of lines) {
    const heading = detectChapterHeading(line);
    if (heading) {
      if (currentChapter.content.trim().length > 50) {
        chapters.push({ ...currentChapter });
      }
      chapterCount++;
      currentChapter = { title: heading, num: chapterCount, content: '' };
    } else {
      currentChapter.content += line + '\n';
    }
  }
  if (currentChapter.content.trim().length > 50) {
    chapters.push(currentChapter);
  }

  if (chapters.length === 0) {
    chapters.push({ title: 'Full Text', num: 1, content: text });
  }

  const chunks: Omit<TextChunk, 'chunkIndex'>[] = [];

  for (const chapter of chapters) {
    const paragraphs = chapter.content
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(p => p.length > 40);

    const theoryParas = paragraphs.filter(p => !isExerciseContent(p));
    const exerciseParas = paragraphs.filter(p => isExerciseContent(p));

    const allParas = [
      ...theoryParas,
      ...exerciseParas,
    ];

    let currentChunk = '';

    for (const para of allParas) {
      const combined = currentChunk ? currentChunk + '\n\n' + para : para;

      if (estimateTokens(combined) <= maxTokens) {
        currentChunk = combined;
      } else {
        if (currentChunk) {
          chunks.push({
            content: currentChunk,
            chapterNum: chapter.num,
            chapterTitle: chapter.title,
            tokenCount: estimateTokens(currentChunk),
          });
        }

        if (estimateTokens(para) > maxTokens) {
          const sentences = para.match(/[^.!?]+[.!?]+/g) ?? [para];
          let sentChunk = '';
          for (const sentence of sentences) {
            const combined = sentChunk ? sentChunk + ' ' + sentence : sentence;
            if (estimateTokens(combined) <= maxTokens) {
              sentChunk = combined;
            } else {
              if (sentChunk) {
                chunks.push({
                  content: sentChunk,
                  chapterNum: chapter.num,
                  chapterTitle: chapter.title,
                  tokenCount: estimateTokens(sentChunk),
                });
              }
              sentChunk = sentence;
            }
          }
          currentChunk = sentChunk;
        } else {
          currentChunk = para;
        }
      }
    }

    if (currentChunk) {
      chunks.push({
        content: currentChunk,
        chapterNum: chapter.num,
        chapterTitle: chapter.title,
        tokenCount: estimateTokens(currentChunk),
      });
    }
  }

  return chunks;
}

export function estimateFullChapterAvgTokens(chunks: Omit<TextChunk, 'chunkIndex'>[]): number {
  if (chunks.length === 0) return 0;
  const chapterMap = new Map<string, number>();
  for (const c of chunks) {
    const key = c.chapterTitle;
    chapterMap.set(key, (chapterMap.get(key) ?? 0) + c.tokenCount);
  }
  const totals = Array.from(chapterMap.values());
  return Math.round(totals.reduce((a, b) => a + b, 0) / totals.length);
}