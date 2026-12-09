/* Shared visual language of the student "My Marks" page, so the online-assessment
   screens (instructions, attempt, result) look like the same product.
   Colours are CSS variables: light by default, dark under `.dark`. */
export const ACCENT = '#ea580c';
export const ACCENT_SOFT = '#fb923c';
export const ACCENT_GRAD = 'linear-gradient(135deg, #ea580c, #c2410c)';
export const INK = 'var(--mm-ink)';
export const MUTED = 'var(--mm-muted)';
export const LINE = 'var(--mm-line)';

export const MM_THEME_CSS = `
.mm-root {
  --mm-ink: #18181b;  --mm-muted: #667085;  --mm-line: rgba(15,23,42,0.10);
  --mm-page: #f3f4f6; --mm-card-a: #ffffff; --mm-card-b: #fafafa;
  --mm-soft: rgba(15,23,42,0.035); --mm-soft2: rgba(15,23,42,0.07);
  --mm-track: #e5e7eb; --mm-pop: #ffffff; --mm-modal: #ffffff; --mm-dot: #ffffff;
  --mm-accent-text: #c2410c;
  --mm-ok: #059669; --mm-warn: #b45309; --mm-bad: #dc2626;
  --mm-card-shadow: 0 18px 36px -26px rgba(15,23,42,0.28);
}
.dark .mm-root {
  --mm-ink: #f4f4f5;  --mm-muted: #8e8e96;  --mm-line: rgba(255,255,255,0.07);
  --mm-page: #0c0c0d; --mm-card-a: #1c1c1e; --mm-card-b: #141415;
  --mm-soft: rgba(255,255,255,0.03); --mm-soft2: rgba(255,255,255,0.07);
  --mm-track: #09090a; --mm-pop: #26262a; --mm-modal: #121213; --mm-dot: #1c1c1e;
  --mm-accent-text: #fb923c;
  --mm-ok: #34d399; --mm-warn: #fbbf24; --mm-bad: #f87171;
  --mm-card-shadow: inset 0 1px 0 rgba(255,255,255,0.04), 0 24px 40px -28px #000;
}
.mm-opt { transition: transform .18s ease, border-color .18s ease, background .18s ease, box-shadow .18s ease; }
.mm-opt:hover { transform: translateY(-2px); }
.mm-field:focus { outline: none; border-color: rgba(234,88,12,0.7) !important; box-shadow: 0 0 0 3px rgba(234,88,12,0.18); }
@keyframes mmRise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
.mm-rise { animation: mmRise .35s cubic-bezier(0.16,1,0.3,1) both; }
@keyframes mmPulse { 0%,100% { opacity: 1; } 50% { opacity: .55; } }
.mm-pulse { animation: mmPulse 1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .mm-rise, .mm-pulse { animation: none; } .mm-opt:hover { transform: none; } }
`;

export const mmCardStyle = {
  background: 'linear-gradient(145deg, var(--mm-card-a), var(--mm-card-b))',
  border: `1px solid ${LINE}`,
  boxShadow: 'var(--mm-card-shadow)',
};

/* green at/above the pass line, amber within 10 points, red below */
export const mmStatusColor = (p, line) =>
  (p == null ? MUTED : p >= line ? 'var(--mm-ok)' : p >= line - 10 ? 'var(--mm-warn)' : 'var(--mm-bad)');
