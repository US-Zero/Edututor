'use client';

import { useRef, useState } from 'react';

type StepStatus = 'idle' | 'running' | 'done' | 'error';

interface Step {
  id: string;
  label: string;
  status: StepStatus;
  message: string;
  current?: number;
  total?: number;
}

const INITIAL_STEPS: Step[] = [
  { id: 'upload', label: 'Upload PDF',          status: 'idle', message: '' },
  { id: 'parse',  label: 'Extract text',        status: 'idle', message: '' },
  { id: 'chunk',  label: 'Split into chunks',   status: 'idle', message: '' },
  { id: 'embed',  label: 'Generate embeddings', status: 'idle', message: '' },
  { id: 'store',  label: 'Store to database',   status: 'idle', message: '' },
];

const BOARDS = ['CBSE', 'GSEB', 'MSBSHSE', 'RBSE', 'MPBSE'];
const SUBJECTS = ['Science', 'Mathematics', 'Social Science', 'History', 'Geography', 'English', 'Hindi'];

export default function AdminUploadPage() {
  const [adminKey, setAdminKey]   = useState('');
  const [boardCode, setBoardCode] = useState('');
  const [grade, setGrade]         = useState('');
  const [subject, setSubject]     = useState('');
  const [title, setTitle]         = useState('');
  const [file, setFile]           = useState<File | null>(null);
  const [steps, setSteps]         = useState<Step[]>(INITIAL_STEPS);
  const [processing, setProcessing] = useState(false);
  const [done, setDone]           = useState(false);
  const [globalError, setGlobalError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function updateStep(id: string, patch: Partial<Step>) {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  }

  async function handleUpload() {
    if (!adminKey || !boardCode || !grade || !subject || !title || !file) return;
    setProcessing(true);
    setDone(false);
    setGlobalError('');
    setSteps(INITIAL_STEPS);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('boardCode', boardCode);
    formData.append('grade', grade);
    formData.append('subject', subject);
    formData.append('title', title);

    let res: Response;
    try {
      res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'x-admin-secret': adminKey },
        body: formData,
      });
    } catch (e) {
      setGlobalError('Network error — is the dev server running?');
      setProcessing(false);
      return;
    }

    if (res.status === 401) {
      setGlobalError('Invalid admin key. Check your ADMIN_SECRET in .env.local');
      setProcessing(false);
      return;
    }

    if (!res.ok || !res.body) {
      setGlobalError(`Server error: ${res.status}`);
      setProcessing(false);
      return;
    }

    // Parse SSE stream
    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done: streamDone, value } = await reader.read();
      if (streamDone) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE messages are separated by double newlines
      const messages = buffer.split('\n\n');
      buffer = messages.pop() ?? '';

      for (const message of messages) {
        if (!message.trim()) continue;

        const lines     = message.split('\n');
        let eventType   = 'progress';
        let dataStr     = '';

        for (const line of lines) {
          if (line.startsWith('event: ')) eventType = line.slice(7).trim();
          if (line.startsWith('data: '))  dataStr   = line.slice(6).trim();
        }

        if (!dataStr) continue;

        try {
          const payload = JSON.parse(dataStr);
          if (eventType === 'progress' && payload.step) {
            updateStep(payload.step, {
              status:  payload.status,
              message: payload.message,
              current: payload.current,
              total:   payload.total,
            });
          } else if (eventType === 'done') {
            setDone(true);
            setProcessing(false);
          } else if (eventType === 'error') {
            setGlobalError(payload.message ?? 'Unknown error');
            setProcessing(false);
          }
        } catch { /* skip malformed lines */ }
      }
    }

    setProcessing(false);
  }

  const formReady = adminKey && boardCode && grade && subject && title && file;

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-1" style={{ fontFamily: 'var(--font-serif)' }}>
          🔒 Admin — Upload Textbook
        </h1>
        <p className="text-sm text-muted-foreground">Protected route. Requires admin secret.</p>
      </div>

      <div className="bg-white border border-border rounded-2xl p-6 space-y-4">
        {/* Admin key */}
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1.5">Admin Key</label>
          <input
            type="password"
            value={adminKey}
            onChange={e => setAdminKey(e.target.value)}
            placeholder="Enter ADMIN_SECRET"
            className="w-full border border-input rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="border-t border-border pt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1.5">Board</label>
              <select value={boardCode} onChange={e => setBoardCode(e.target.value)}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Select…</option>
                {BOARDS.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1.5">Grade</label>
              <select value={grade} onChange={e => setGrade(e.target.value)}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Select…</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(g =>
                  <option key={g} value={g}>{g}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1.5">Subject</label>
            <select value={subject} onChange={e => setSubject(e.target.value)}
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="">Select…</option>
              {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1.5">Title</label>
            <input type="text" value={title} onChange={e => setTitle(e.target.value)}
              placeholder="e.g. NCERT Mathematics Grade 7"
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1.5">PDF File</label>
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-border rounded-xl px-4 py-6 text-center cursor-pointer hover:border-primary/50 hover:bg-blue-50/30 transition-colors"
            >
              {file
                ? <p className="text-sm font-medium text-foreground">{file.name}</p>
                : <p className="text-sm text-muted-foreground">Click to choose PDF (max 50MB)</p>
              }
              <input ref={fileRef} type="file" accept=".pdf" className="hidden"
                onChange={e => setFile(e.target.files?.[0] ?? null)} />
            </div>
          </div>
        </div>

        <button
          onClick={handleUpload}
          disabled={!formReady || processing}
          className="w-full bg-primary text-white font-semibold py-3 rounded-lg
                     disabled:opacity-40 disabled:cursor-not-allowed
                     hover:bg-primary/90 active:scale-[0.98] transition-all"
        >
          {processing ? 'Processing…' : 'Upload & Process'}
        </button>
      </div>

      {/* Progress steps */}
      {(processing || done || globalError) && (
        <div className="mt-6 bg-white border border-border rounded-2xl p-6">
          <h2 className="font-semibold text-foreground mb-4">Processing Status</h2>
          <div className="space-y-3">
            {steps.map(step => (
              <div key={step.id} className="flex items-start gap-3">
                <StepIcon status={step.status} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{step.label}</p>
                  {step.message && (
                    <p className="text-xs text-muted-foreground mt-0.5">{step.message}</p>
                  )}
                  {step.status === 'running' && step.total && step.current !== undefined && (
                    <div className="mt-1.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${Math.round((step.current / step.total) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {done && (
            <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 font-medium">
              ✅ Textbook is ready! Students can now ask questions.
            </div>
          )}
          {globalError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              ❌ {globalError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === 'done')    return <span className="text-emerald-500 text-lg mt-0.5">✅</span>;
  if (status === 'error')   return <span className="text-red-500 text-lg mt-0.5">❌</span>;
  if (status === 'running') return <span className="text-primary text-lg mt-0.5 animate-pulse">⏳</span>;
  return <span className="text-muted-foreground text-lg mt-0.5">○</span>;
}
