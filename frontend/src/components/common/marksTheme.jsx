import { useEffect } from 'react';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';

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
  --mm-accent-text: #c2410c; --mm-nav: #52525b;
  --mm-ok: #059669; --mm-warn: #b45309; --mm-bad: #dc2626;
  --mm-card-shadow: 0 18px 36px -26px rgba(15,23,42,0.28);
}
.dark .mm-root {
  --mm-ink: #f4f4f5;  --mm-muted: #8e8e96;  --mm-line: rgba(255,255,255,0.07);
  --mm-page: #0c0c0d; --mm-card-a: #1c1c1e; --mm-card-b: #141415;
  --mm-soft: rgba(255,255,255,0.03); --mm-soft2: rgba(255,255,255,0.07);
  --mm-track: #09090a; --mm-pop: #26262a; --mm-modal: #121213; --mm-dot: #1c1c1e;
  --mm-accent-text: #fb923c; --mm-nav: #c9c9cf;
  --mm-ok: #34d399; --mm-warn: #fbbf24; --mm-bad: #f87171;
  --mm-card-shadow: inset 0 1px 0 rgba(255,255,255,0.04), 0 24px 40px -28px #000;
}
.mm-root select { color-scheme: light; }
.dark .mm-root select { color-scheme: dark; }
.mm-root select option { background: var(--mm-modal); color: var(--mm-ink); }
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

/* ───────────────────────── shared building blocks ───────────────────────── */

export const whole = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));
export const shortText = (s, n = 12) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '');
export const tint = (pct = 14) => `color-mix(in srgb, currentColor ${pct}%, transparent)`;

/* Pop-up sheet in the My Marks look (rounded card on the page background, big
   title, round close button). `footer` stays pinned at the bottom so the main
   action (e.g. Start) is always visible. `hidden` keeps it mounted but invisible. */
export function MMSheet({ title, subtitle, onClose, children, footer, maxWidth = 'max-w-4xl', hidden = false }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return (
    <div
      className="mm-root fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', ...(hidden ? { display: 'none' } : {}) }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <style>{MM_THEME_CSS}</style>
      <div className={`mm-rise w-full ${maxWidth} max-h-[94vh] flex flex-col rounded-[2rem] overflow-hidden`}
        style={{ background: 'var(--mm-page)', color: INK, border: `1px solid ${LINE}`, boxShadow: '0 40px 80px -24px rgba(0,0,0,0.6)' }}>
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 flex-shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight break-words">{title}</h2>
            {subtitle && <p className="text-sm mt-1" style={{ color: MUTED }}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--mm-soft2)', border: `1px solid ${LINE}`, color: INK }}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-5">{children}</div>
        {footer && <div className="flex-shrink-0 px-5 sm:px-6 py-3.5" style={{ borderTop: `1px solid ${LINE}`, background: 'var(--mm-page)' }}>{footer}</div>}
      </div>
    </div>
  );
}

export function MMDecision({ decision }) {
  if (!decision) return null;
  const ok = decision === 'C';
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap"
      style={ok ? { background: 'rgba(16,185,129,0.14)', color: 'var(--mm-ok)' } : { background: 'rgba(239,68,68,0.14)', color: 'var(--mm-bad)' }}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      {ok ? 'Competent' : 'Not yet competent'}
    </span>
  );
}

/* The same smooth line + area chart as My Marks.
   rows: [{ id, title, pct, marks, max_marks }] */
export function MMChart({ rows, line, activeId, onActive, label = 'Your marks' }) {
  const W = 640, H = 300, L = 40, R = 26, T = 70, B = 42;
  const n = rows.length;
  const pts = rows.map((r, i) => ({
    r,
    x: n === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (n - 1),
    y: T + (1 - Math.min(100, Math.max(0, r.pct)) / 100) * (H - T - B),
  }));
  const clampY = (y) => Math.min(H - B, Math.max(T, y));
  let d = '';
  if (n > 0) {
    d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ` C${p1.x + (p2.x - p0.x) / 6},${clampY(p1.y + (p2.y - p0.y) / 6)} ${p2.x - (p3.x - p1.x) / 6},${clampY(p2.y - (p3.y - p1.y) / 6)} ${p2.x},${p2.y}`;
    }
  }
  const area = n > 1 ? `${d} L${pts[n - 1].x},${H - B} L${pts[0].x},${H - B} Z` : '';
  const passY = T + (1 - line / 100) * (H - T - B);
  const step = n > 1 ? (W - L - R) / (n - 1) : W - L - R;
  const active = pts.find(p => p.r.id === activeId) || pts[n - 1];
  const every = n > 8 ? 2 : 1;
  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={label}>
        <defs>
          <linearGradient id="mmx-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity="0.45" />
            <stop offset="100%" stopColor={ACCENT} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mmx-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c2410c" />
            <stop offset="100%" stopColor={ACCENT_SOFT} />
          </linearGradient>
        </defs>
        {[0, 50, 100].map(v => {
          const y = T + (1 - v / 100) * (H - T - B);
          return (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y} y2={y} style={{ stroke: 'var(--mm-line)' }} />
              <text x={L - 8} y={y + 4} textAnchor="end" fontSize="12" style={{ fill: 'var(--mm-muted)' }}>{v}%</text>
            </g>
          );
        })}
        {pts.map(p => <line key={p.r.id} x1={p.x} x2={p.x} y1={T - 6} y2={H - B} style={{ stroke: 'var(--mm-line)' }} strokeDasharray="3 5" />)}
        <line x1={L} x2={W - R} y1={passY} y2={passY} stroke={ACCENT_SOFT} strokeOpacity="0.6" strokeDasharray="6 6" />
        <text x={L + 6} y={passY - 7} textAnchor="start" fontSize="12" style={{ fill: 'var(--mm-accent-text)' }}>Pass {line}%</text>
        {area && <path d={area} fill="url(#mmx-area)" />}
        {n > 1 && <path d={d} fill="none" stroke="url(#mmx-line)" strokeWidth="3.5" strokeLinecap="round" />}
        {active && <line x1={active.x} x2={active.x} y1={active.y} y2={H - B} stroke={ACCENT_SOFT} strokeDasharray="4 4" />}
        {pts.map(p => {
          const on = active && p.r.id === active.r.id;
          return <circle key={p.r.id} cx={p.x} cy={p.y} r={on ? 7 : 4.5} style={{ fill: on ? '#fff' : 'var(--mm-dot)' }} stroke={ACCENT} strokeWidth={on ? 4 : 2.5} />;
        })}
        {pts.map((p, i) => i % every === 0 && (
          <text key={p.r.id} x={p.x} y={H - 14} textAnchor="middle" fontSize="12" style={{ fill: 'var(--mm-muted)' }}>{shortText(p.r.title)}</text>
        ))}
        {pts.map(p => (
          <rect key={p.r.id} x={p.x - step / 2} y={0} width={step} height={H} fill="transparent" style={{ cursor: 'pointer' }}
            onMouseEnter={() => onActive?.(p.r.id)} onClick={() => onActive?.(p.r.id)} />
        ))}
      </svg>
      {active && (
        <div className="absolute pointer-events-none px-3 py-2 rounded-xl text-center"
          style={{
            left: `${Math.min(80, Math.max(20, (active.x / W) * 100))}%`,
            top: `${(active.y / H) * 100}%`,
            transform: 'translate(-50%, -125%)',
            background: 'var(--mm-pop)', border: `1px solid ${LINE}`, boxShadow: '0 12px 28px -10px rgba(0,0,0,0.45)',
          }}>
          <p className="text-[10px] max-w-[10rem] truncate" style={{ color: MUTED }}>{active.r.title}</p>
          <p className="text-sm font-extrabold whitespace-nowrap" style={{ color: INK }}>{whole(active.r.marks)} / {active.r.max_marks} · {active.r.pct}%</p>
        </div>
      )}
    </div>
  );
}

/* Result card: label, big %, decision, bar with pass marker, detail rows. */
export function MMResultCard({ label, pct, line, decision, waiting = 'Waiting for marks', rows = [], note, children }) {
  return (
    <section className="rounded-3xl p-5 flex flex-col" style={mmCardStyle}>
      <p className="text-sm font-bold" style={{ color: MUTED }}>{label}</p>
      <p className="font-display font-extrabold text-5xl leading-none mt-2" style={{ color: pct == null ? MUTED : mmStatusColor(pct, line) }}>
        {pct == null ? '—' : `${pct}%`}
      </p>
      <div className="mt-3 min-h-[1.75rem]">
        {decision ? <MMDecision decision={decision} /> : <span className="text-xs" style={{ color: MUTED }}>{waiting}</span>}
      </div>
      <div className="mt-4">
        <div className="relative h-3 rounded-full" style={{ background: 'var(--mm-track)' }}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct || 0)}%`, background: `linear-gradient(90deg, #c2410c, ${ACCENT_SOFT})` }} />
          <span aria-hidden className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.7 }} />
        </div>
        <div className="flex justify-between text-[11px] mt-1.5" style={{ color: MUTED }}>
          <span>0%</span><span>Pass {line}%</span>
        </div>
      </div>
      <dl className="mt-4">
        {rows.map(r => (
          <div key={r.label} className="flex items-center justify-between gap-3 py-2.5 text-sm" style={{ borderTop: `1px solid ${LINE}` }}>
            <dt style={{ color: MUTED }}>{r.label}</dt>
            <dd className="font-extrabold text-right">{r.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="text-xs mt-1 leading-relaxed" style={{ color: MUTED }}>{note}</p>}
      {children}
    </section>
  );
}
