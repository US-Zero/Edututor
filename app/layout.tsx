import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EduTutor India — AI Tutor for Indian State Boards',
  description: 'Curriculum-aligned AI tutoring for CBSE, GSEB, and more. Get answers from your actual textbook.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-border bg-white/80 backdrop-blur-sm sticky top-0 z-40">
          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 font-semibold text-primary text-lg">
              <span className="text-2xl">🎓</span>
              <span style={{ fontFamily: 'var(--font-serif)' }}>EduTutor India</span>
            </a>
            <nav className="flex items-center gap-5 text-sm text-muted-foreground">
              <a href="/" className="hover:text-foreground transition-colors">Home</a>
              <a href="/dashboard" className="hover:text-foreground transition-colors">Dashboard</a>
              <a href="/admin/upload" className="hover:text-foreground transition-colors">Admin</a>
            </nav>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
