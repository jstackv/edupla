import { useState, useEffect, useMemo } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  Award, BookOpen, CheckCircle2, AlertCircle, ListChecks, FileBarChart, FileText, X,
  ChevronLeft, ChevronRight, ClipboardList, Layers, Trophy, Info,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MY MARKS (student) — dark dashboard, simplified
   ┌ modules ┬ module title + term arrows ───────────────┐
   │ (pick   │ view tabs                                  │
   │  first) │ Result card │ Marks chart                  │
   │         │ Your assessments                           │
   └─────────┴────────────────────────────────────────────┘
   • "View full report" opens a modal with the whole term report as a table
     (every assessment of every module for the chosen term).
   • Only approved marks are shown. No formulas are displayed.
══════════════════════════════════════════════════════════════════════ */

const ACCENT = '#ea580c';          // dark orange
const ACCENT_SOFT = '#fb923c';
const ACCENT_GRAD = 'linear-gradient(135deg, #ea580c, #c2410c)';

/* Colours follow the app's light / dark switch: they are CSS variables defined
   below (light by default, dark under `.dark`), not fixed dark values. */
const INK = 'var(--mm-ink)';
const MUTED = 'var(--mm-muted)';
const LINE = 'var(--mm-line)';

const THEME_CSS = `
.mm-root {
  --mm-ink: #18181b;  --mm-muted: #667085;  --mm-line: rgba(15,23,42,0.10);
  --mm-page: #f3f4f6; --mm-card-a: #ffffff; --mm-card-b: #fafafa;
  --mm-soft: rgba(15,23,42,0.035); --mm-soft2: rgba(15,23,42,0.07);
  --mm-track: #e5e7eb; --mm-pop: #ffffff; --mm-modal: #ffffff; --mm-dot: #ffffff;
  --mm-grid: rgba(15,23,42,0.08); --mm-grid2: rgba(15,23,42,0.12);
  --mm-nav: #52525b; --mm-accent-text: #c2410c;
  --mm-ok: #059669; --mm-warn: #b45309; --mm-bad: #dc2626;
  --mm-fa: #2563eb; --mm-ia: #7c3aed; --mm-ca: #ea580c;
  --mm-card-shadow: 0 18px 36px -26px rgba(15,23,42,0.28);
  --mm-pop-shadow: 0 12px 28px -10px rgba(15,23,42,0.28);
  --mm-modal-shadow: 0 40px 80px -24px rgba(15,23,42,0.45);
}
.dark .mm-root {
  --mm-ink: #f4f4f5;  --mm-muted: #8e8e96;  --mm-line: rgba(255,255,255,0.07);
  --mm-page: #0c0c0d; --mm-card-a: #1c1c1e; --mm-card-b: #141415;
  --mm-soft: rgba(255,255,255,0.03); --mm-soft2: rgba(255,255,255,0.07);
  --mm-track: #09090a; --mm-pop: #26262a; --mm-modal: #121213; --mm-dot: #1c1c1e;
  --mm-grid: rgba(255,255,255,0.05); --mm-grid2: rgba(255,255,255,0.07);
  --mm-nav: #c9c9cf; --mm-accent-text: #fb923c;
  --mm-ok: #34d399; --mm-warn: #fbbf24; --mm-bad: #f87171;
  --mm-fa: #60a5fa; --mm-ia: #a78bfa; --mm-ca: #fb923c;
  --mm-card-shadow: inset 0 1px 0 rgba(255,255,255,0.04), 0 24px 40px -28px #000;
  --mm-pop-shadow: 0 12px 28px -8px #000;
  --mm-modal-shadow: 0 40px 80px -20px #000;
}
`;

const cardStyle = {
  background: 'linear-gradient(145deg, var(--mm-card-a), var(--mm-card-b))',
  border: `1px solid ${LINE}`,
  boxShadow: 'var(--mm-card-shadow)',
};

const TYPE_META = {
  FA: { label: 'Formative',     color: 'var(--mm-fa)', Icon: ClipboardList },
  IA: { label: 'Integrated',    color: 'var(--mm-ia)', Icon: Layers },
  CA: { label: 'Comprehensive', color: 'var(--mm-ca)', Icon: Trophy },
};
const TYPE_ORDER = { FA: 0, IA: 1, CA: 2 };

const whole = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));
const statusColor = (p, line) => (p == null ? MUTED : p >= line ? 'var(--mm-ok)' : p >= line - 10 ? 'var(--mm-warn)' : 'var(--mm-bad)');
const short = (s, n = 12) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '');
const sortRows = (rows) => [...rows].sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9));
/* Modules ordered by performance, best first: highest % at the top, modules with no
   result yet at the bottom (A–Z among equals). `pick` chooses which % to rank by
   (the page always ranks by formative %). */
const rankModules = (list, term, pick) => [...list].sort((a, b) => {
  const pa = pick(a.terms?.[term]?.summary || {});
  const pb = pick(b.terms?.[term]?.summary || {});
  if (pa == null && pb == null) return (a.name || '').localeCompare(b.name || '');
  if (pa == null) return 1;
  if (pb == null) return -1;
  if (pb !== pa) return pb - pa;
  return (a.name || '').localeCompare(b.name || '');
});
const partPct = (v, mw) => (v == null || !mw ? null : Math.round((Number(v) / mw) * 1000) / 10);

function DecisionBadge({ decision }) {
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

/* ── Smooth line + area chart, popup sits inside the card ────────────── */
function MarksChart({ rows, line, activeId, onActive }) {
  const W = 640, H = 300, L = 40, R = 26, T = 70, B = 42;   // T leaves room for the popup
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
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Your marks across assessments">
        <defs>
          <linearGradient id="mm-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity="0.45" />
            <stop offset="100%" stopColor={ACCENT} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mm-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c2410c" />
            <stop offset="100%" stopColor={ACCENT_SOFT} />
          </linearGradient>
        </defs>

        {[0, 50, 100].map(v => {
          const y = T + (1 - v / 100) * (H - T - B);
          return (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y} y2={y} style={{ stroke: 'var(--mm-grid)' }} />
              <text x={L - 8} y={y + 4} textAnchor="end" fontSize="12" style={{ fill: 'var(--mm-muted)' }}>{v}%</text>
            </g>
          );
        })}
        {pts.map(p => <line key={p.r.id} x1={p.x} x2={p.x} y1={T - 6} y2={H - B} style={{ stroke: 'var(--mm-grid2)' }} strokeDasharray="3 5" />)}

        <line x1={L} x2={W - R} y1={passY} y2={passY} stroke={ACCENT_SOFT} strokeOpacity="0.6" strokeDasharray="6 6" />
        <text x={L + 6} y={passY - 7} textAnchor="start" fontSize="12" style={{ fill: 'var(--mm-accent-text)' }}>Pass {line}%</text>

        {area && <path d={area} fill="url(#mm-area)" />}
        {n > 1 && <path d={d} fill="none" stroke="url(#mm-line)" strokeWidth="3.5" strokeLinecap="round" />}

        {active && <line x1={active.x} x2={active.x} y1={active.y} y2={H - B} stroke={ACCENT_SOFT} strokeDasharray="4 4" />}
        {pts.map(p => {
          const on = active && p.r.id === active.r.id;
          return <circle key={p.r.id} cx={p.x} cy={p.y} r={on ? 7 : 4.5} style={{ fill: on ? '#fff' : 'var(--mm-dot)' }} stroke={ACCENT} strokeWidth={on ? 4 : 2.5} />;
        })}

        {pts.map((p, i) => i % every === 0 && (
          <text key={p.r.id} x={p.x} y={H - 14} textAnchor="middle" fontSize="12" style={{ fill: 'var(--mm-muted)' }}>{short(p.r.title)}</text>
        ))}

        {pts.map(p => (
          <rect key={p.r.id} x={p.x - step / 2} y={0} width={step} height={H} fill="transparent" style={{ cursor: 'pointer' }}
            onMouseEnter={() => onActive(p.r.id)} onClick={() => onActive(p.r.id)} />
        ))}
      </svg>

      {active && (
        <div className="absolute pointer-events-none px-3 py-2 rounded-xl text-center"
          style={{
            left: `${Math.min(80, Math.max(20, (active.x / W) * 100))}%`,
            top: `${(active.y / H) * 100}%`,
            transform: 'translate(-50%, -125%)',
            background: 'var(--mm-pop)', border: `1px solid ${LINE}`, boxShadow: 'var(--mm-pop-shadow)',
          }}>
          <p className="text-[10px] max-w-[10rem] truncate" style={{ color: MUTED }}>{active.r.title}</p>
          <p className="text-sm font-extrabold whitespace-nowrap" style={{ color: INK }}>{whole(active.r.marks)} / {active.r.max_marks} · {active.r.pct}%</p>
        </div>
      )}
    </div>
  );
}

/* ── One assessment in the list ──────────────────────────────────────── */
const verdictOf = (p, line) => {
  if (p == null) return { label: 'Not marked', color: MUTED, Icon: Info };
  if (p >= line) return { label: `Above ${line}%`, color: 'var(--mm-ok)', Icon: CheckCircle2 };
  if (p >= line - 10) return { label: `Near ${line}%`, color: 'var(--mm-warn)', Icon: AlertCircle };
  return { label: `Below ${line}%`, color: 'var(--mm-bad)', Icon: AlertCircle };
};
const tint = (pct = 14) => `color-mix(in srgb, currentColor ${pct}%, transparent)`;

/* One assessment: its number and name, the mark you got out of the maximum, a bar with the
   pass line marked on it, and a plain verdict. Click a row to see it on the chart. */
function AssessmentRow({ row, index, line, selected, onSelect, showType }) {
  const meta = TYPE_META[row.type] || TYPE_META.FA;
  const v = verdictOf(row.pct, line);
  const missing = row.marks == null;
  return (
    <li>
      <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected}
        className="w-full grid items-center gap-x-4 gap-y-2.5 p-3.5 rounded-2xl text-left transition-colors grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.5fr)_88px_minmax(0,1.3fr)_112px]"
        style={{ background: selected ? 'rgba(234,88,12,0.10)' : 'var(--mm-soft)', border: `1px solid ${selected ? 'rgba(234,88,12,0.55)' : LINE}` }}>
        {/* name */}
        <span className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 font-display font-extrabold text-sm"
            style={{ color: meta.color, background: tint(14), border: `1px solid ${LINE}` }}>
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="min-w-0">
            <span className="block font-bold text-sm leading-snug break-words" style={{ color: INK }}>{row.title}</span>
            <span className="flex items-center gap-1.5 text-[11px] mt-0.5" style={{ color: MUTED }}>
              <meta.Icon className="w-3 h-3" style={{ color: meta.color }} />
              {showType ? meta.label : 'Formative'}
              {row.remarks && <span className="italic truncate">· “{row.remarks}”</span>}
            </span>
          </span>
        </span>

        {/* score */}
        <span className="text-right md:text-left whitespace-nowrap">
          <span className="font-display font-extrabold text-2xl leading-none" style={{ color: missing ? MUTED : v.color }}>{whole(row.marks)}</span>
          <span className="text-xs font-bold" style={{ color: MUTED }}> / {row.max_marks}</span>
        </span>

        {/* performance bar with the pass line */}
        <span className="col-span-2 md:col-span-1 flex items-center gap-3">
          <span className="relative flex-1 h-2.5 rounded-full" style={{ background: 'var(--mm-track)' }}>
            <span className="absolute left-0 top-0 bottom-0 rounded-full" style={{ width: `${Math.min(row.pct || 0, 100)}%`, background: v.color }} />
            <span className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.55 }} title={`Pass line ${line}%`} />
          </span>
          <span className="text-sm font-extrabold w-12 text-right" style={{ color: v.color }}>{row.pct == null ? '—' : `${row.pct}%`}</span>
        </span>

        {/* verdict */}
        <span className="hidden md:inline-flex justify-self-start items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1.5 rounded-full whitespace-nowrap"
          style={{ color: v.color, background: tint(14) }}>
          <v.Icon className="w-3.5 h-3.5" /> {v.label}
        </span>
      </button>
    </li>
  );
}

/* "Your assessments": grouped by type, with a header row and a short summary. */
function AssessmentsPanel({ rows, line, formativeView, activeId, setActiveId, fallbackId }) {
  const groups = ['FA', 'IA', 'CA'].map(type => ({ type, list: rows.filter(r => r.type === type) })).filter(g => g.list.length);
  const marked = rows.filter(r => r.marks != null);
  const above = marked.filter(r => r.pct >= line).length;
  const current = activeId || fallbackId;

  return (
    <section className="rounded-3xl p-4 sm:p-5" style={cardStyle}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-extrabold text-lg leading-tight">Your assessments</h2>
          <p className="text-xs mt-1" style={{ color: MUTED }}>Select an assessment to see it on the chart. The tick on each bar is the {line}% pass line.</p>
        </div>
        {rows.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <span className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: 'var(--mm-soft2)', color: INK }}>
              {marked.length} of {rows.length} marked
            </span>
            {marked.length > 0 && (
              <span className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ color: above === marked.length ? 'var(--mm-ok)' : 'var(--mm-warn)', background: tint(14) }}>
                {above} above the pass line
              </span>
            )}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm py-6 text-center" style={{ color: MUTED }}>Marks will appear here once your teacher publishes them.</p>
      ) : (
        <>
          {/* column captions (wide screens) */}
          <div className="hidden md:grid grid-cols-[minmax(0,1.5fr)_88px_minmax(0,1.3fr)_112px] gap-x-4 px-3.5 pb-2 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: MUTED }}>
            <span>Assessment</span><span>Mark</span><span>Performance</span><span>Result</span>
          </div>
          <div className="space-y-5">
            {groups.map(g => {
              const meta = TYPE_META[g.type];
              return (
                <div key={g.type}>
                  {!formativeView && (
                    <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider mb-2 px-1" style={{ color: meta.color }}>
                      <meta.Icon className="w-3.5 h-3.5" /> {meta.label} {g.list.length > 1 ? `assessments · ${g.list.length}` : 'assessment'}
                    </p>
                  )}
                  <ul className="space-y-2">
                    {g.list.map((r, i) => (
                      <AssessmentRow key={r.id} row={r} index={i} line={line} showType={!formativeView}
                        selected={current === r.id} onSelect={setActiveId} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="flex items-start gap-2 text-xs mt-4" style={{ color: MUTED }}>
        <Info className="w-4 h-4 flex-shrink-0 mt-px" />
        <span>Only marks your teacher has approved are shown.</span>
      </p>
    </section>
  );
}

/* ── Full term report (modal): Formative + Comprehensive + Term result ── */
function ReportModal({ modules, term, year, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const th = 'px-4 py-3 text-xs font-extrabold whitespace-nowrap';
  const td = 'px-4 py-3.5 text-sm';

  // Marks over the total of the assessments of that type (e.g. 90 / 120)
  const totalsOf = (parts, type, list) => {
    const p = parts?.[type];
    if (p && p.max != null) return { got: p.got, max: p.max };
    const marked = list.filter(r => r.marks != null);
    if (!marked.length) return null;
    return { got: marked.reduce((n, r) => n + Number(r.marks), 0), max: marked.reduce((n, r) => n + Number(r.max_marks), 0) };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={`${term} report`}
        className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-3xl overflow-hidden"
        style={{ background: 'var(--mm-modal)', border: `1px solid ${LINE}`, boxShadow: 'var(--mm-modal-shadow)', color: INK }}>
        <div className="flex items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: `1px solid ${LINE}` }}>
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-xl">{term} Report</h2>
            <p className="text-xs mt-0.5" style={{ color: MUTED }}>{[modules.length === 1 ? modules[0].name : null, year ? `Academic year ${year}` : null].filter(Boolean).join(' · ') || 'Your term result per module'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--mm-soft2)', border: `1px solid ${LINE}` }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-7">
          {modules.map(m => {
            const t = m.terms?.[term] || { assessments: [], summary: {} };
            const s = t.summary || {};
            const all = t.assessments || [];
            const fa = all.filter(r => r.type === 'FA');
            const ca = all.filter(r => r.type === 'CA');
            const mw = m.total_marks, line = m.passing_line;

            const lines = [
              { key: 'FA', label: 'Formative assessment', list: fa, value: s.fa_avg,
                note: fa.length > 1 ? `Average of ${fa.length} assessments` : null },
              { key: 'CA', label: 'Comprehensive assessment', list: ca, value: s.ca, note: null },
            ].map(l => ({ ...l, tot: totalsOf(s.parts, l.key, l.list), pct: l.list.length ? partPct(l.value, mw) : null, has: l.list.length > 0 }));

            return (
              <section key={m.id}>
                <div className="mb-3 min-w-0">
                  <h3 className="font-extrabold text-base break-words">{m.name}</h3>
                  <p className="text-xs" style={{ color: MUTED }}>{[m.code, m.teacher_name].filter(Boolean).join(' · ')}</p>
                </div>

                {all.length === 0 ? (
                  <p className="text-sm px-4 py-5 rounded-2xl text-center" style={{ border: `1px dashed ${LINE}`, color: MUTED }}>No marks published for {term} yet.</p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl" style={{ border: `1px solid ${LINE}` }}>
                    <table className="w-full text-left border-collapse min-w-[500px]">
                      <thead>
                        <tr style={{ background: 'var(--mm-soft2)', color: MUTED }}>
                          <th className={th}>Assessment</th>
                          <th className={`${th} text-right`}>Marks / total</th>
                          <th className={`${th} text-right`}>Marks / module weight</th>
                          <th className={`${th} text-right`}>%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map(l => (
                          <tr key={l.key} style={{ borderTop: `1px solid ${LINE}` }}>
                            <td className={td}>
                              <span className="inline-flex items-center gap-2 font-bold">
                                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: TYPE_META[l.key].color }} />
                                {l.label}
                              </span>
                              {(l.note || !l.has) && <span className="block text-[11px] mt-0.5 pl-[1.15rem]" style={{ color: MUTED }}>{l.has ? l.note : 'Not marked yet'}</span>}
                            </td>
                            <td className={`${td} text-right font-bold whitespace-nowrap`}>{l.has && l.tot ? `${whole(l.tot.got)} / ${l.tot.max}` : '—'}</td>
                            <td className={`${td} text-right font-bold whitespace-nowrap`}>{l.has && l.value != null ? `${whole(l.value)} / ${mw}` : '—'}</td>
                            <td className={`${td} text-right font-extrabold`} style={{ color: statusColor(l.pct, line) }}>{l.pct == null ? '—' : `${l.pct}%`}</td>
                          </tr>
                        ))}
                        <tr style={{ borderTop: `2px solid ${ACCENT}`, background: 'rgba(234,88,12,0.14)' }}>
                          <td className={td} colSpan={3}>
                            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              <span className="font-extrabold">Term result (%)</span>
                              <DecisionBadge decision={s.decision} />
                              <span className="text-xs" style={{ color: MUTED }}>Passing line {line}%</span>
                            </span>
                          </td>
                          <td className={`${td} text-right font-display font-extrabold text-lg`} style={{ color: statusColor(s.result_pct, line) }}>
                            {s.result_pct == null ? '—' : `${s.result_pct}%`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="px-5 py-3 flex items-center justify-between gap-3" style={{ borderTop: `1px solid ${LINE}` }}>
          <p className="flex items-center gap-2 text-xs" style={{ color: MUTED }}>
            <Info className="w-4 h-4 flex-shrink-0" /> Only marks your teacher has approved are shown.
          </p>
          <button type="button" onClick={onClose} className="px-5 h-10 rounded-full text-sm font-extrabold text-white" style={{ background: ACCENT }}>Close</button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════ */
export default function MyMarks() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(null);        // null = the server's default (active) year
  const [term, setTerm] = useState(null);
  const [view, setView] = useState('formative'); // 'formative' | 'term'
  const [moduleId, setModuleId] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    let off = false;
    setLoading(true);
    api.get('/assessment/student/marks', { params: year ? { academic_year: year } : {} })
      .then(({ data }) => {
        if (off) return;
        setData(data);
        setTerm(prev => prev || [...(data.terms || [])].reverse().find(t => data.modules.some(m => m.terms?.[t]?.assessments?.length)) || 'Term 1');
      })
      .catch(err => { if (!off) toast.error(err?.response?.data?.message || 'Failed to load your marks'); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [year]);

  const modules = data?.modules || [];
  const terms = data?.terms || [];
  const activeTerm = term || 'Term 1';
  const formativeView = view === 'formative';
  const multi = modules.length > 1;
  const termIdx = terms.indexOf(activeTerm);

  // Modules are ranked by FORMATIVE performance (best first) and stay in that order when
  // switching between "All Formative Assessments" and the term report. Until the student
  // picks one, the top module is the one that is open.
  const rankedModules = useMemo(
    () => rankModules(modules, activeTerm, sm => sm.fa_pct),
    [modules, activeTerm],
  );
  const selected = modules.find(m => m.id === moduleId) || rankedModules[0];
  const t = selected?.terms?.[activeTerm] || { assessments: [], summary: {} };
  const sum = t.summary || {};
  const mw = selected?.total_marks;
  const line = selected?.passing_line ?? 50;

  const rows = useMemo(() => sortRows((t.assessments || []).filter(r => !formativeView || r.type === 'FA')), [t, formativeView]);
  const chartRows = rows.filter(r => r.pct != null);
  const hasIA = rows.some(r => r.type === 'IA');

  const headPct = formativeView ? sum.fa_pct : sum.result_pct;
  const headDecision = formativeView ? sum.fa_decision : sum.decision;
  const headLabel = formativeView ? 'Formative result' : `${activeTerm} result`;
  const marked = rows.filter(r => r.marks != null).length;

  const tabs = [
    { key: 'formative', title: 'All Formative Assessments', Icon: ListChecks },
    { key: 'term', title: `${activeTerm} Report`, Icon: FileBarChart },
  ];

  const detailRows = [
    { label: 'Assessments marked', value: `${marked} / ${rows.length}` },
    { label: 'Passing line', value: `${line}%` },
    ...(formativeView ? [] : [
      { label: 'Formative', value: `${whole(sum.fa_avg)} / ${mw}` },
      ...(hasIA ? [{ label: 'Integrated', value: `${whole(sum.ia_avg)} / ${mw}` }] : []),
      { label: 'Comprehensive', value: `${whole(sum.ca)} / ${mw}` },
    ]),
  ];

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{THEME_CSS}</style>
      {loading ? (
        <div className="flex items-center justify-center py-32">
          <span className="w-9 h-9 rounded-full border-4 animate-spin" style={{ borderColor: 'var(--mm-line)', borderTopColor: ACCENT }} />
        </div>
      ) : modules.length === 0 ? (
        <div className="py-24 text-center">
          <BookOpen className="w-10 h-10 mx-auto mb-3" style={{ color: ACCENT_SOFT }} />
          <p className="font-extrabold text-lg">No modules yet</p>
          <p className="text-sm mt-1" style={{ color: MUTED }}>Your modules and marks will appear here once your class has been set up.</p>
        </div>
      ) : (
        <div className={`grid gap-4 ${multi ? 'lg:grid-cols-[260px_minmax(0,1fr)]' : ''}`}>

          {/* ── Sidebar: choose a module (only if more than one) ───────── */}
          {multi && (
            <aside className="rounded-3xl p-4 flex flex-col gap-4 lg:self-start" style={cardStyle} aria-label="Modules">
              <div className="flex items-center gap-2.5 px-1">
                <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ background: ACCENT_GRAD }}><Award className="w-5 h-5" /></span>
                <span className="font-display font-extrabold text-lg">My Marks</span>
              </div>
              <p className="text-xs px-1 -mb-2" style={{ color: MUTED }}>Choose a module</p>
              <nav role="tablist" aria-label="Module" className="flex flex-col gap-1.5">
                {rankedModules.map(m => {
                  const on = m.id === selected.id;
                  const s = m.terms?.[activeTerm]?.summary || {};
                  const p = formativeView ? s.fa_pct : s.result_pct;
                  return (
                    <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => { setModuleId(m.id); setActiveId(null); }}
                      className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left transition-colors"
                      style={on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'transparent', color: 'var(--mm-nav)' }}>
                      <BookOpen className="w-5 h-5 flex-shrink-0" />
                      <span className="flex-1 min-w-0 font-bold text-sm leading-tight break-words">{m.name}</span>
                      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={on ? { background: 'rgba(255,255,255,0.22)' } : { background: 'var(--mm-soft2)', color: statusColor(p, m.passing_line) }}>
                        {p == null ? '—' : `${p}%`}
                      </span>
                    </button>
                  );
                })}
              </nav>
              {data?.years?.length > 1 && (
                <select value={data.academic_year || ''} onChange={e => setYear(e.target.value)} aria-label="Academic year"
                  className="rounded-xl px-3 py-2.5 text-sm font-bold outline-none cursor-pointer"
                  style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }}>
                  {data.years.map(y => <option key={y} value={y} style={{ color: '#111' }}>{y}</option>)}
                </select>
              )}
            </aside>
          )}

          {/* ── Main ─────────────────────────────────────────────────── */}
          <main className="min-w-0 space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
              <div className="min-w-0">
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight break-words">{selected.name}</h1>
                <p className="text-sm mt-1" style={{ color: MUTED }}>
                  {[selected.code, selected.teacher_name, data?.academic_year].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Previous term" disabled={termIdx <= 0} onClick={() => { setTerm(terms[termIdx - 1]); setActiveId(null); }}
                  className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                  style={{ background: 'var(--mm-soft2)', border: `1px solid ${LINE}` }}><ChevronLeft className="w-4 h-4" /></button>
                <span className="text-sm font-extrabold min-w-[4.5rem] text-center">{activeTerm}</span>
                <button type="button" aria-label="Next term" disabled={termIdx < 0 || termIdx >= terms.length - 1} onClick={() => { setTerm(terms[termIdx + 1]); setActiveId(null); }}
                  className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                  style={{ background: 'var(--mm-soft2)', border: `1px solid ${LINE}` }}><ChevronRight className="w-4 h-4" /></button>
              </div>
            </header>

            <div role="tablist" aria-label="Report type" className="flex flex-wrap gap-2">
              {tabs.map(({ key, title, Icon }) => {
                const on = view === key;
                return (
                  <button key={key} type="button" role="tab" aria-selected={on} onClick={() => { setView(key); setActiveId(null); }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-colors"
                    style={on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'var(--mm-soft)', color: 'var(--mm-nav)', border: `1px solid ${LINE}` }}>
                    <Icon className="w-4 h-4" /> {title}
                  </button>
                );
              })}
            </div>

            {/* Result + chart */}
            <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
              <section className="rounded-3xl p-5 flex flex-col" style={cardStyle}>
                <p className="text-sm font-bold" style={{ color: MUTED }}>{headLabel}</p>
                <p className="font-display font-extrabold text-5xl leading-none mt-2" style={{ color: headPct == null ? MUTED : statusColor(headPct, line) }}>
                  {headPct == null ? '—' : `${headPct}%`}
                </p>
                <div className="mt-3 min-h-[1.75rem]">
                  {headDecision ? <DecisionBadge decision={headDecision} /> : <span className="text-xs" style={{ color: MUTED }}>Waiting for marks</span>}
                </div>

                <div className="mt-4">
                  <div className="relative h-3 rounded-full" style={{ background: 'var(--mm-track)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, headPct || 0)}%`, background: `linear-gradient(90deg, #c2410c, ${ACCENT_SOFT})` }} />
                    <span aria-hidden className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.7 }} />
                  </div>
                  <div className="flex justify-between text-[11px] mt-1.5" style={{ color: MUTED }}>
                    <span>0%</span><span>Pass {line}%</span>
                  </div>
                </div>

                <dl className="mt-4">
                  {detailRows.map(r => (
                    <div key={r.label} className="flex items-center justify-between py-2.5 text-sm" style={{ borderTop: `1px solid ${LINE}` }}>
                      <dt style={{ color: MUTED }}>{r.label}</dt>
                      <dd className="font-extrabold">{r.value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-auto pt-5">
                  <button type="button" onClick={() => setShowReport(true)}
                    className="w-full h-12 px-5 rounded-full font-extrabold text-sm leading-none text-white inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                    style={{ background: ACCENT_GRAD, boxShadow: '0 14px 28px -14px #ea580c' }}>
                    <FileText className="w-4 h-4 flex-shrink-0" />
                    <span>View full report</span>
                  </button>
                </div>
              </section>

              <section className="rounded-3xl p-4 sm:p-5 min-w-0" style={cardStyle}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                  <h2 className="font-display font-extrabold text-lg">{formativeView ? 'Formative marks' : `${activeTerm} marks`}</h2>
                  <span className="text-xs" style={{ color: MUTED }}>Each point is one assessment</span>
                </div>
                {chartRows.length === 0 ? (
                  <p className="text-sm text-center py-16" style={{ color: MUTED }}>
                    {formativeView ? `No formative marks have been published for ${activeTerm} yet.` : `No marks have been published for ${activeTerm} yet.`}
                  </p>
                ) : (
                  <MarksChart rows={chartRows} line={line} activeId={activeId} onActive={setActiveId} />
                )}
              </section>
            </div>

            {/* Assessments */}
            <AssessmentsPanel rows={rows} line={line} formativeView={formativeView}
              activeId={activeId} setActiveId={setActiveId} fallbackId={chartRows[chartRows.length - 1]?.id} />
          </main>
        </div>
      )}

      {showReport && <ReportModal modules={selected ? [selected] : []} term={activeTerm} year={data?.academic_year} onClose={() => setShowReport(false)} />}
    </div>
  );
}