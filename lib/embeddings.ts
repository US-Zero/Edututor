export async function embed(text: string): Promise<number[]> {
  const provider = process.env.EMBEDDING_PROVIDER ?? 'huggingface';

  if (provider === 'openai') {
    return embedOpenAI(text);
  }
  return embedHuggingFace(text);
}

async function embedHuggingFace(text: string): Promise<number[]> {
  const response = await fetch(
   'https://router.huggingface.co/hf-inference/models/sentence-transformers/all-MiniLM-L6-v2/pipeline/feature-extraction',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.HF_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: text }),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`HuggingFace embedding failed: ${err}`);
  }

  const result = await response.json();

  // HuggingFace returns either a flat array or nested array depending on input
  if (Array.isArray(result[0])) {
    return result[0]; // nested: [[0.1, 0.2, ...]]
  }
  return result; // flat: [0.1, 0.2, ...]
}

async function embedOpenAI(text: string): Promise<number[]> {
  const { default: OpenAI } = await import('openai');
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text.slice(0, 8192),
  });
  return response.data[0].embedding;
}
