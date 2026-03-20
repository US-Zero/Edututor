import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

export interface LLMResponse {
  answer: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  costPer1kInput: number;
  costPer1kOutput: number;
}

export async function callLLM(
  systemPrompt: string,
  userPrompt: string
): Promise<LLMResponse> {
  const provider = process.env.LLM_PROVIDER ?? 'claude';
  switch (provider) {
    case 'claude':  return callClaude(systemPrompt, userPrompt);
    case 'openai':  return callOpenAI(systemPrompt, userPrompt);
    case 'groq':    return callGroq(systemPrompt, userPrompt);
    default:        throw new Error(`Unknown LLM provider: ${provider}`);
  }
}

async function callClaude(system: string, user: string): Promise<LLMResponse> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    system,
    messages: [{ role: 'user', content: user }],
  });
  return {
    answer: (response.content[0] as { text: string }).text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    model: response.model,
    costPer1kInput: 0.0008,
    costPer1kOutput: 0.004,
  };
}

async function callOpenAI(system: string, user: string): Promise<LLMResponse> {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: 1024,
  });
  return {
    answer: response.choices[0].message.content ?? '',
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
    model: response.model,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
  };
}

async function callGroq(system: string, user: string): Promise<LLMResponse> {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();

  if (!data.choices || !data.choices[0]) {
    throw new Error(`Groq returned unexpected response: ${JSON.stringify(data)}`);
  }

  return {
    answer: data.choices[0].message.content,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
    model: data.model ?? 'llama-3.1-70b-versatile',
    costPer1kInput: 0.00059,
    costPer1kOutput: 0.00079,
  };
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
  throw new Error('Max retries exceeded');
}
