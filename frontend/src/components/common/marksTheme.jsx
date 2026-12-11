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

/* ── Theme layer: re-colours the app's older shared classes (.card, .btn-*,
   .input-field, qm-* modal fields, tables) so legacy content inside an
   .mm-root looks like My Marks without rewriting it. ── */
.mm-root {
  --page-bg: var(--mm-page); --card-bg: var(--mm-card-a); --card-border: var(--mm-line);
  --text-primary: var(--mm-ink); --text-secondary: var(--mm-muted);
  --surface-50: var(--mm-soft); --surface-100: var(--mm-soft2);
  --input-bg: var(--mm-soft); --input-border: var(--mm-line); --table-header: var(--mm-soft);
  --qm-accent: #ea580c;
}
.mm-root .card { border-radius: 24px; background: linear-gradient(145deg, var(--mm-card-a), var(--mm-card-b)); border: 1px solid var(--mm-line); box-shadow: var(--mm-card-shadow); }
.mm-root .btn-primary, .mm-root .btn-secondary, .mm-root .btn-danger { border-radius: 9999px; font-weight: 800; padding-left: 1.1rem; padding-right: 1.1rem; }
.mm-root .btn-primary { background: linear-gradient(135deg, #ea580c, #c2410c); box-shadow: 0 12px 24px -14px #ea580c; }
.mm-root .btn-primary:hover:not(:disabled) { background: linear-gradient(135deg, #f97316, #ea580c); box-shadow: 0 14px 28px -14px #ea580c; }
.mm-root .btn-secondary { background: var(--mm-soft2); border: 1px solid var(--mm-line); color: var(--mm-ink); }
.mm-root .btn-secondary:hover:not(:disabled) { background: var(--mm-soft2); border-color: rgba(234,88,12,0.55); }
.mm-root .input-field, .mm-root .chat-form-field {
  border-radius: 16px; background: var(--mm-soft); border: 1px solid var(--mm-line); color: var(--mm-ink);
}
.mm-root .input-field:focus, .mm-root .chat-form-field:focus, .mm-root .qm-field:focus {
  border-color: rgba(234,88,12,0.7) !important; box-shadow: 0 0 0 3px rgba(234,88,12,0.18) !important; transform: none;
}
.mm-root .qm2-stepper { height: 46px; border-radius: 16px; background: var(--mm-soft); border: 1px solid var(--mm-line); }
.mm-root .qm-field-icon-wrap { border-radius: 12px; }
.mm-root .label { letter-spacing: 0.03em; }
.mm-root .badge { border-radius: 9999px; }
.mm-root .filter-pill { border-radius: 9999px; padding: 0.5rem 0.95rem; font-weight: 700; border: 1px solid var(--mm-line); }
.mm-root .filter-pill.active { background: #ea580c; border-color: transparent; box-shadow: 0 12px 24px -12px #ea580c; }
.mm-root .filter-pill:not(.active) { background: var(--mm-soft); color: var(--mm-nav); }
.mm-root .results-row { animation: none; }
.mm-root .results-row::before { display: none; }
.mm-root .assessment-cta::after { display: none; }
.mm-root .qm2-cta-ready { animation: none; }
.mm-root table { border-collapse: separate; border-spacing: 0; }
.mm-root thead th { color: var(--mm-muted); background: var(--mm-soft); }
.mm-root input[type="date"], .mm-root input[type="datetime-local"] { color-scheme: light; }
.dark .mm-root input[type="date"], .dark .mm-root input[type="datetime-local"] { color-scheme: dark; }

/* ── Skeleton loaders (quiet shimmer, no spinners-on-blank-page) ── */
.mm-skel {
  display: block; border-radius: 12px;
  background: var(--mm-soft2);
}
@keyframes mmSpin { to { transform: rotate(360deg); } }
.mm-spin { animation: mmSpin .8s linear infinite; }
.mm-noscroll { scrollbar-width: none; -ms-overflow-style: none; }
.mm-noscroll::-webkit-scrollbar { display: none; }

/* ── EDUPLA-orange interactive states (chips, icon buttons, big CTAs, cards) ── */
.mm-chip-btn {
  display: inline-flex; align-items: center; gap: .4rem; padding: .5rem .95rem; border-radius: 9999px;
  font-size: 12px; font-weight: 700; cursor: pointer; color: var(--mm-ink);
  background: var(--mm-soft); border: 1px solid var(--mm-line);
  transition: transform .18s ease, background .18s ease, border-color .18s ease, color .18s ease, box-shadow .18s ease;
}
.mm-chip-btn:hover { transform: translateY(-2px); background: rgba(234,88,12,0.12); border-color: rgba(234,88,12,0.55); color: var(--mm-accent-text); box-shadow: 0 12px 22px -16px #ea580c; }
.mm-chip-btn:active { transform: scale(0.97); }
.mm-chip-btn.primary { background: rgba(234,88,12,0.12); border-color: rgba(234,88,12,0.5); color: var(--mm-accent-text); }
.mm-chip-btn.primary:hover { background: linear-gradient(135deg, #ea580c, #c2410c); border-color: transparent; color: #fff; }
.mm-chip-btn.danger:hover { background: rgba(239,68,68,0.12); border-color: rgba(239,68,68,0.5); color: var(--mm-bad); box-shadow: 0 12px 22px -16px #ef4444; }
.mm-chip-btn:disabled { opacity: .55; cursor: not-allowed; transform: none !important; box-shadow: none !important; background: var(--mm-soft) !important; border-color: var(--mm-line) !important; color: var(--mm-muted) !important; }
.mm-chip-btn:focus-visible, .mm-icon-btn:focus-visible, .mm-cta:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; }
.mm-icon-btn {
  width: 36px; height: 36px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
  background: var(--mm-soft); border: 1px solid var(--mm-line); color: var(--mm-muted);
  transition: background .18s ease, border-color .18s ease, color .18s ease, transform .18s ease;
}
.mm-icon-btn:hover { background: rgba(234,88,12,0.12); border-color: rgba(234,88,12,0.55); color: var(--mm-accent-text); transform: translateY(-1px); }
.mm-icon-btn.danger:hover { background: rgba(239,68,68,0.12); border-color: rgba(239,68,68,0.5); color: var(--mm-bad); }
.mm-cta {
  display: inline-flex; align-items: center; justify-content: center; gap: .5rem; height: 46px; padding: 0 1.4rem; border-radius: 9999px;
  font-size: 14px; font-weight: 800; color: #fff; cursor: pointer; border: none;
  background: linear-gradient(135deg, #ea580c, #c2410c); box-shadow: 0 14px 28px -14px #ea580c;
  transition: transform .18s ease, box-shadow .18s ease, filter .18s ease;
}
.mm-cta:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.08); box-shadow: 0 20px 34px -14px #ea580c; }
.mm-cta:active:not(:disabled) { transform: scale(0.98); }
.mm-cta:disabled { opacity: .6; cursor: not-allowed; }
.mm-ann-card { transition: transform .22s ease, border-color .22s ease, box-shadow .22s ease; }
.mm-ann-card:hover { transform: translateY(-2px); border-color: rgba(234,88,12,0.4) !important; }
@media (prefers-reduced-motion: reduce) { .mm-chip-btn:hover, .mm-icon-btn:hover, .mm-cta:hover:not(:disabled), .mm-ann-card:hover { transform: none; } }
.mm-lift { transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
.mm-lift:hover { transform: translateY(-3px); border-color: rgba(234,88,12,0.45) !important; }
@media (prefers-reduced-motion: reduce) { .mm-spin { animation: none; } .mm-lift:hover { transform: none; } }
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
export function MMSheet({ title, subtitle, onClose, children, footer, maxWidth = 'max-w-4xl', hidden = false, icon: Icon }) {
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
    >
      <style>{MM_THEME_CSS}</style>
      <div className={`mm-rise w-full ${maxWidth} max-h-[94vh] flex flex-col rounded-[2rem] overflow-hidden`}
        style={{ background: 'var(--mm-page)', color: INK, border: `1px solid ${LINE}`, boxShadow: '0 40px 80px -24px rgba(0,0,0,0.6)' }}>
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 flex-shrink-0">
          <div className="min-w-0 flex items-start gap-3">
            {Icon && <span className="w-10 h-10 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}><Icon className="w-5 h-5" /></span>}
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight break-words">{title}</h2>
              {subtitle && <p className="text-sm mt-1" style={{ color: MUTED }}>{subtitle}</p>}
            </div>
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
  const passY = line == null ? null : T + (1 - line / 100) * (H - T - B);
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
        {passY != null && <line x1={L} x2={W - R} y1={passY} y2={passY} stroke={ACCENT_SOFT} strokeOpacity="0.6" strokeDasharray="6 6" />}
        {passY != null && <text x={L + 6} y={passY - 7} textAnchor="start" fontSize="12" style={{ fill: 'var(--mm-accent-text)' }}>Pass {line}%</text>}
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
      <p className="font-display font-extrabold text-5xl leading-none mt-2" style={{ color: pct == null ? MUTED : line == null ? ACCENT : mmStatusColor(pct, line) }}>
        {pct == null ? '—' : `${pct}%`}
      </p>
      <div className="mt-3 min-h-[1.75rem]">
        {decision ? <MMDecision decision={decision} /> : <span className="text-xs" style={{ color: MUTED }}>{waiting}</span>}
      </div>
      <div className="mt-4">
        <div className="relative h-3 rounded-full" style={{ background: 'var(--mm-track)' }}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct || 0)}%`, background: `linear-gradient(90deg, #c2410c, ${ACCENT_SOFT})` }} />
          {line != null && <span aria-hidden className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.7 }} />}
        </div>
        <div className="flex justify-between text-[11px] mt-1.5" style={{ color: MUTED }}>
          <span>0%</span><span>{line != null ? `Pass ${line}%` : '100%'}</span>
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


/* ───────────────────────── loading states ───────────────────────── */
export function MMSkel({ className = '', style }) {
  return <span aria-hidden className={`mm-skel ${className}`} style={style} />;
}

/* Button with a built-in busy state: shows a spinner, disables itself, and
   keeps its width so the layout doesn't jump. variant: primary | soft | danger */
export function MMBtn({ busy = false, busyText, variant = 'primary', icon: Icon, children, className = '', style, disabled, ...rest }) {
  const look = variant === 'primary'
    ? { background: ACCENT_GRAD, color: '#fff', boxShadow: '0 12px 24px -14px #ea580c', border: 'none' }
    : variant === 'danger'
      ? { background: 'rgba(239,68,68,0.12)', color: 'var(--mm-bad)', border: '1px solid rgba(239,68,68,0.3)' }
      : { background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` };
  return (
    <button type="button" disabled={disabled || busy} aria-busy={busy}
      className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full text-xs font-extrabold transition hover:brightness-110 disabled:opacity-55 disabled:cursor-not-allowed ${className}`}
      style={{ ...look, ...style }} {...rest}>
      {busy ? <span className="w-3.5 h-3.5 rounded-full border-2 mm-spin" style={{ borderColor: 'currentColor', borderTopColor: 'transparent' }} /> : (Icon ? <Icon className="w-3.5 h-3.5" /> : null)}
      {busy && busyText ? busyText : children}
    </button>
  );
}

/* Page-level skeletons */
export function MMTilesSkeleton({ count = 6 }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-3xl p-5" style={mmCardStyle}>
          <MMSkel className="w-10 h-10 mb-4" style={{ borderRadius: 14 }} />
          <MMSkel className="h-4 w-3/4 mb-2" />
          <MMSkel className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function MMOverviewSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]" aria-busy="true" aria-label="Loading">
      <div className="rounded-3xl p-5" style={mmCardStyle}>
        <MMSkel className="h-3 w-24 mb-4" /><MMSkel className="h-12 w-32 mb-4" style={{ borderRadius: 16 }} />
        <MMSkel className="h-3 w-full mb-6" style={{ borderRadius: 99 }} />
        {[0, 1, 2, 3].map(i => <MMSkel key={i} className="h-4 w-full mb-3.5" />)}
      </div>
      <div className="rounded-3xl p-5" style={mmCardStyle}>
        <MMSkel className="h-5 w-40 mb-5" /><MMSkel className="h-52 w-full" style={{ borderRadius: 18 }} />
      </div>
    </div>
  );
}

export function MMRowsSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-3xl p-4 flex flex-col gap-3" style={mmCardStyle}>
          <div className="flex items-center gap-3">
            <MMSkel className="w-11 h-11" style={{ borderRadius: 16 }} />
            <div className="flex-1"><MMSkel className="h-4 w-1/2 mb-2" /><MMSkel className="h-3 w-1/3" /></div>
          </div>
          <div className="flex gap-2 flex-wrap">
            {[0, 1, 2, 3].map(k => <MMSkel key={k} className="h-9 w-24" style={{ borderRadius: 99 }} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

/* Generic content skeleton for modal bodies: stat tiles + table-ish rows */
export function MMModalSkeleton({ tiles = 4, rows = 5 }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Array.from({ length: tiles }).map((_, i) => (
          <div key={i} className="rounded-2xl p-4 flex items-center gap-3" style={mmCardStyle}>
            <MMSkel className="w-10 h-10" style={{ borderRadius: 14 }} />
            <div className="flex-1"><MMSkel className="h-5 w-12 mb-2" /><MMSkel className="h-3 w-20" /></div>
          </div>
        ))}
      </div>
      <div className="rounded-3xl p-4 space-y-3" style={mmCardStyle}>
        {Array.from({ length: rows }).map((_, i) => <MMSkel key={i} className="h-10 w-full" style={{ borderRadius: 14 }} />)}
      </div>
    </div>
  );
}

/* Small stat tile used in overview rows */
export function MMStat({ icon: Icon, label, value, color = ACCENT }) {
  return (
    <div className="rounded-3xl p-4 flex items-center gap-3 min-w-0" style={mmCardStyle}>
      <span className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: tint(14), color }}><Icon className="w-5 h-5" /></span>
      <span className="min-w-0">
        <span className="block font-display font-extrabold text-xl leading-none tabular-nums" style={{ color: INK }}>{value}</span>
        <span className="block text-xs mt-1 truncate" style={{ color: MUTED }}>{label}</span>
      </span>
    </div>
  );
}


/* Simple vertical bar chart (e.g. score distribution).
   data: [{ label, value, color? }] */
export function MMBars({ data, height = 190, unit = '' }) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <div className="flex items-end gap-2 sm:gap-3 w-full" style={{ height }} role="img" aria-label="Bar chart">
      {data.map(d => (
        <div key={d.label} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1.5">
          <span className="text-xs font-extrabold tabular-nums" style={{ color: d.value ? INK : MUTED }}>{d.value}{unit}</span>
          <div className="w-full rounded-t-xl" title={`${d.label}: ${d.value}`}
            style={{ height: `${Math.max(d.value ? 6 : 2, (d.value / max) * 100)}%`, background: d.value ? (d.color || ACCENT_GRAD) : 'var(--mm-soft2)', transition: 'height .6s cubic-bezier(0.16,1,0.3,1)' }} />
          <span className="text-[10px] sm:text-[11px] font-semibold text-center leading-tight" style={{ color: MUTED }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}


/* Buckets a list of percentages into the 7 standard score ranges for MMBars. */
export function scoreDistribution(percentages) {
  const buckets = [
    { label: '0–39', min: 0, max: 39.999, color: 'var(--mm-bad)' },
    { label: '40–49', min: 40, max: 49.999, color: 'var(--mm-bad)' },
    { label: '50–59', min: 50, max: 59.999, color: 'var(--mm-warn)' },
    { label: '60–69', min: 60, max: 69.999, color: 'var(--mm-warn)' },
    { label: '70–79', min: 70, max: 79.999, color: 'var(--mm-ok)' },
    { label: '80–89', min: 80, max: 89.999, color: 'var(--mm-ok)' },
    { label: '90–100', min: 90, max: 1000, color: 'var(--mm-ok)' },
  ].map(b => ({ ...b, value: 0 }));
  percentages.forEach(p => { if (p == null) return; const b = buckets.find(x => p >= x.min && p <= x.max); if (b) b.value += 1; });
  return buckets;
}
