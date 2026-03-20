'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

interface Message {
  role: 'user' | 'ai';
  content: string;
  sourceChapters?: string[];
  costPruned?: number;
  savingsPct?: number;
  error?: boolean;
}

const SUGGESTED: Record<string, string[]> = {
  Science: [
    'What is photosynthesis?',
    'Explain the water cycle.',
    'What are the parts of a plant cell?',
  ],
  Mathematics: [
    'What is the Pythagorean theorem?',
    'How do you solve a linear equation?',
    'What is the area of a circle?',
  ],
  default: [
    'Explain the main topic of Chapter 1.',
    'What are the key definitions I should know?',
    'Give me a summary of the first chapter.',
  ],
};

function generateSessionKey(): string {
  return `session_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

function ChatInner() {
  const params = useSearchParams();
  const router = useRouter();
  const board = params.get('board') ?? '';
  const grade = params.get('grade') ?? '';
  const subject = params.get('subject') ?? '';
  const sessionKey = useRef<string>('');

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Init session key + restore history
  useEffect(() => {
    if (!board || !grade || !subject) { router.push('/'); return; }
    const storageKey = `chat_${board}_${grade}_${subject}`;
    sessionKey.current = localStorage.getItem(`${storageKey}_session`) ?? generateSessionKey();
    localStorage.setItem(`${storageKey}_session`, sessionKey.current);

    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try { setMessages(JSON.parse(saved).slice(-20)); } catch { /* ignore */ }
    }
  }, [board, grade, subject, router]);

  // Persist messages
  useEffect(() => {
    if (!board || !grade || !subject || messages.length === 0) return;
    const storageKey = `chat_${board}_${grade}_${subject}`;
    localStorage.setItem(storageKey, JSON.stringify(messages.slice(-20)));
  }, [messages, board, grade, subject]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    if (!text.trim() || loading) return;
    const question = text.trim().slice(0, 500);
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: question }]);
    setLoading(true);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          boardCode: board,
          grade: parseInt(grade),
          subject,
          sessionId: sessionKey.current,
        }),
      });

      if (res.status === 429) {
        setMessages(prev => [...prev, {
          role: 'ai', content: 'You\'ve reached the hourly limit (30 questions). Please wait before asking more.',
          error: true,
        }]);
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Unknown error');

      setMessages(prev => [...prev, {
        role: 'ai',
        content: data.answer,
        sourceChapters: data.sourceChapters,
        costPruned: data.costPruned,
        savingsPct: data.savingsPct,
      }]);
    } catch {
      setMessages(prev => [...prev, {
        role: 'ai', content: 'Something went wrong. Please try again.',
        error: true,
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  const suggested = SUGGESTED[subject] ?? SUGGESTED.default;
  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-[calc(100vh-56px)] max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-white">
        <div className="text-sm">
          <span className="font-semibold text-foreground">{board}</span>
          <span className="text-muted-foreground mx-1.5">·</span>
          <span className="text-muted-foreground">Grade {grade}</span>
          <span className="text-muted-foreground mx-1.5">·</span>
          <span className="text-muted-foreground">{subject}</span>
        </div>
        <a href="/" className="text-xs text-primary hover:underline">Change</a>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {/* Welcome bubble */}
        <AiBubble
          content={`Hello! I'm your ${subject} tutor for ${board} Grade ${grade}. Ask me anything from your textbook!`}
        />

        {/* Empty state: suggested questions */}
        {isEmpty && (
          <div className="py-2">
            <p className="text-xs text-muted-foreground mb-2 px-1">💡 Try asking:</p>
            <div className="space-y-2">
              {suggested.map(q => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  className="block w-full text-left text-sm bg-white border border-border
                             rounded-xl px-4 py-2.5 hover:border-primary/50 hover:bg-blue-50/50
                             transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) =>
          msg.role === 'user'
            ? <UserBubble key={i} content={msg.content} />
            : <AiBubble
                key={i}
                content={msg.content}
                sourceChapters={msg.sourceChapters}
                costPruned={msg.costPruned}
                savingsPct={msg.savingsPct}
                error={msg.error}
              />
        )}

        {loading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border bg-white px-4 py-3">
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder="Ask a question about your textbook…"
            rows={1}
            maxLength={500}
            className="flex-1 border border-input rounded-xl px-4 py-2.5 text-sm resize-none
                       focus:outline-none focus:ring-2 focus:ring-ring
                       disabled:opacity-50 min-h-[42px] max-h-[120px]"
            style={{ overflowY: input.split('\n').length > 3 ? 'auto' : 'hidden' }}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || loading}
            className="bg-primary text-white rounded-xl px-4 py-2.5 text-sm font-medium
                       disabled:opacity-40 hover:bg-primary/90 active:scale-95 transition-all
                       whitespace-nowrap"
          >
            Send ↑
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-1.5 text-right">{input.length}/500</p>
      </div>
    </div>
  );
}

function UserBubble({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <div className="bg-primary text-white rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[80%] text-sm leading-relaxed">
        {content}
      </div>
    </div>
  );
}

function AiBubble({
  content, sourceChapters, costPruned, savingsPct, error
}: {
  content: string;
  sourceChapters?: string[];
  costPruned?: number;
  savingsPct?: number;
  error?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <div className={`rounded-2xl rounded-tl-sm px-4 py-3 max-w-[88%] text-sm leading-relaxed
                       ${error ? 'bg-red-50 border border-red-200 text-red-800' : 'bg-white border border-border'}`}>
        <p className="whitespace-pre-wrap">{content}</p>
        {sourceChapters && sourceChapters.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground border-t border-border pt-2">
            📖 {sourceChapters.join(' · ')}
          </p>
        )}
        {costPruned !== undefined && savingsPct !== undefined && (
          <p className="mt-1 text-xs text-emerald-600 font-medium">
            💰 ${costPruned.toFixed(5)} · saved {savingsPct}% vs full-chapter
          </p>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-white border border-border rounded-2xl rounded-tl-sm px-4 py-3">
        <div className="flex gap-1.5 items-center h-4">
          {[0, 1, 2].map(i => (
            <span key={i} className="typing-dot w-2 h-2 bg-muted-foreground rounded-full inline-block" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-[calc(100vh-56px)] text-muted-foreground">Loading…</div>}>
      <ChatInner />
    </Suspense>
  );
}
