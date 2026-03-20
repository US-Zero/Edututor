'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const BOARDS = [
  { code: 'CBSE',    name: 'CBSE — Central Board' },
  { code: 'GSEB',    name: 'GSEB — Gujarat Board' },
  { code: 'MSBSHSE', name: 'MSBSHSE — Maharashtra Board' },
  { code: 'RBSE',    name: 'RBSE — Rajasthan Board' },
  { code: 'MPBSE',   name: 'MPBSE — Madhya Pradesh Board' },
];

const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);
const SUBJECTS = ['Science', 'Mathematics', 'Social Science', 'History', 'Geography', 'English', 'Hindi'];

interface Stats {
  totalQueries: number;
  totalSaved: number;
  avgSavingsPct: number;
}

export default function HomePage() {
  const router = useRouter();
  const [board, setBoard] = useState('');
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);

  // Restore last selection
  useEffect(() => {
    const saved = localStorage.getItem('edututor_selection');
    if (saved) {
      const { board: b, grade: g, subject: s } = JSON.parse(saved);
      if (b) setBoard(b);
      if (g) setGrade(g);
      if (s) setSubject(s);
    }
    fetch('/api/cost-stats')
      .then(r => r.json())
      .then(setStats)
      .catch(() => null);
  }, []);

  function handleStart() {
    if (!board || !grade || !subject) return;
    localStorage.setItem('edututor_selection', JSON.stringify({ board, grade, subject }));
    router.push(`/chat?board=${board}&grade=${grade}&subject=${encodeURIComponent(subject)}`);
  }

  const ready = board && grade && subject;

  return (
    <div className="min-h-[calc(100vh-56px)] bg-gradient-to-br from-blue-50 via-white to-emerald-50">
      <div className="max-w-5xl mx-auto px-4 py-16">

        {/* Hero */}
        <div className="text-center mb-14">
          <p className="text-sm font-medium text-primary bg-primary/10 inline-block px-3 py-1 rounded-full mb-4">
            Curriculum-aligned · Free to use · No login required
          </p>
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4 leading-tight"
              style={{ fontFamily: 'var(--font-serif)' }}>
            Your personal tutor,<br />
            <span className="text-primary">straight from your textbook.</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            Ask any question about your CBSE, GSEB, or state board textbook.
            Get clear, curriculum-aligned answers — instantly.
          </p>
        </div>

        {/* Selector card */}
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-border shadow-sm p-8">
          <h2 className="text-lg font-semibold mb-6 text-foreground">Select your class</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1.5">Board</label>
              <select
                value={board}
                onChange={e => setBoard(e.target.value)}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Select board…</option>
                {BOARDS.map(b => (
                  <option key={b.code} value={b.code}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1.5">Grade</label>
              <select
                value={grade}
                onChange={e => setGrade(e.target.value)}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Select grade…</option>
                {GRADES.map(g => (
                  <option key={g} value={g}>Grade {g}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1.5">Subject</label>
              <select
                value={subject}
                onChange={e => setSubject(e.target.value)}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Select subject…</option>
                {SUBJECTS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <button
              onClick={handleStart}
              disabled={!ready}
              className="w-full bg-primary text-white font-semibold py-3 rounded-lg mt-2
                         disabled:opacity-40 disabled:cursor-not-allowed
                         hover:bg-primary/90 active:scale-[0.98] transition-all"
            >
              Start Learning →
            </button>
          </div>
        </div>

        {/* Stats strip */}
        {stats && stats.totalQueries > 0 && (
          <div className="max-w-md mx-auto mt-6 bg-emerald-50 border border-emerald-200 rounded-xl px-6 py-4
                          flex items-center justify-between text-sm">
            <span className="text-emerald-800 font-medium">
              💰 ${stats.totalSaved.toFixed(2)} saved vs full-context AI
            </span>
            <a href="/dashboard" className="text-emerald-700 underline underline-offset-2">
              See dashboard →
            </a>
          </div>
        )}

        {/* Feature cards */}
        <div className="grid md:grid-cols-3 gap-5 mt-16 max-w-3xl mx-auto">
          {[
            { icon: '📚', title: 'Your textbook, only', desc: 'Answers come from your actual board textbook — not generic internet content.' },
            { icon: '⚡', title: 'Fast on slow connections', desc: 'Optimised for 2G/3G. Typical response under 3 seconds.' },
            { icon: '💸', title: '~80% cheaper AI', desc: 'Context Pruning sends only relevant paragraphs to the AI, slashing cost.' },
          ].map(f => (
            <div key={f.title} className="bg-white rounded-xl border border-border p-5">
              <div className="text-3xl mb-3">{f.icon}</div>
              <h3 className="font-semibold text-foreground mb-1">{f.title}</h3>
              <p className="text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
