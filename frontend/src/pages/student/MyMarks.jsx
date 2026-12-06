import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  Award, BookOpen, ClipboardCheck, TrendingUp, CheckCircle2, AlertCircle, ListChecks, FileBarChart,
  ChevronLeft, ChevronRight, Target, ClipboardList, Layers, Trophy, Percent, Info,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MY MARKS (student) — dark dashboard layout
   ┌ sidebar ┬ greeting + view tabs ───────────────┬ side panel ─────┐
   │ modules │ 3 stat cards                         │ result popup    │
   │ (pick   │ marks chart  │ average + bar chart   │ assessments     │
   │  first) │                                      │ list            │
   └─────────┴──────────────────────────────────────┴─────────────────┘
   • Class with several modules → the student picks a module in the sidebar.
   • Views: All Formative Assessments  |  <Term> Report.
   • Only approved marks are shown. No formulas are displayed.
══════════════════════════════════════════════════════════════════════ */

/* ── Tokens ─────────────────────────────────────────────────────────── */
const ACCENT = '#ea580c';          // dark orange (buttons, active states, charts)
const ACCENT_SOFT = '#fb923c';
const ACCENT_GRAD = 'linear-gradient(135deg, #ea580c, #c2410c)';
const INK = '#f4f4f5';
const MUTED = '#8e8e96';
const LINE = 'rgba(255,255,255,0.06)';

const cardStyle = {
  background: 'linear-gradient(145deg, #1c1c1e, #141415)',
  border: `1px solid ${LINE}`,
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 24px 40px -28px #000',
};

const TYPE_META = {
  FA: { label: 'Formative',     color: '#60a5fa', Icon: ClipboardList },
  IA: { label: 'Integrated',    color: '#a78bfa', Icon: Layers },
  CA: { label: 'Comprehensive', color: '#fb923c', Icon: Trophy },
};
const TYPE_ORDER = { FA: 0, IA: 1, CA: 2 };

const whole = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));
const statusColor = (p, line) => (p == null ? MUTED : p >= line ? '#34d399' : p >= line - 10 ? '#fbbf24' : '#f87171');
const short = (s, n = 10) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '');
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

/* ── Small pieces ───────────────────────────────────────────────────── */
function DecisionBadge({ decision }) {
  if (!decision) return null;
  const ok = decision === 'C';
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap"
      style={ok ? { background: 'rgba(52,211,153,0.14)', color: '#34d399' } : { background: 'rgba(248,113,113,0.14)', color: '#f87171' }}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      {ok ? 'Competent' : 'Not yet competent'}
    </span>
  );
}

function IconBox({ Icon, size = 'md' }) {
  const s = size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  return (
    <span className={`${s} rounded-2xl flex items-center justify-center flex-shrink-0`}
      style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${LINE}`, color: ACCENT_SOFT }}>
      <Icon className="w-5 h-5" />
    </span>
  );
}

function StatCard({ Icon, value, label }) {
  return (
    <div className="rounded-3xl p-4 sm:p-5 flex flex-col gap-4" style={cardStyle}>
      <IconBox Icon={Icon} size="lg" />
      <div className="min-w-0">
        <p className="font-display font-extrabold text-2xl sm:text-[1.7rem] leading-none break-words" style={{ color: INK }}>{value}</p>
        <p className="text-xs mt-1.5" style={{ color: MUTED }}>{label}</p>
      </div>
    </div>
  );
}

/* ── Smooth line + area chart with a hover/tap popup ─────────────────── */
function MarksChart({ rows, line, activeId, onActive }) {
  const W = 640, H = 280, L = 40, R = 26, T = 26, B = 42;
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

        {/* y guides */}
        {[0, 50, 100].map(v => {
          const y = T + (1 - v / 100) * (H - T - B);
          return (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y} y2={y} stroke="rgba(255,255,255,0.05)" />
              <text x={L - 8} y={y + 4} textAnchor="end" fontSize="11" fill={MUTED}>{v}%</text>
            </g>
          );
        })}
        {/* vertical dashed guides */}
        {pts.map(p => <line key={p.r.id} x1={p.x} x2={p.x} y1={T - 6} y2={H - B} stroke="rgba(255,255,255,0.07)" strokeDasharray="3 5" />)}
        {/* passing line */}
        <line x1={L} x2={W - R} y1={passY} y2={passY} stroke={ACCENT_SOFT} strokeOpacity="0.55" strokeDasharray="6 6" />
        <text x={W - R} y={passY - 6} textAnchor="end" fontSize="11" fill={ACCENT_SOFT}>Pass {line}%</text>

        {area && <path d={area} fill="url(#mm-area)" />}
        {n > 1 && <path d={d} fill="none" stroke="url(#mm-line)" strokeWidth="3.5" strokeLinecap="round" />}

        {/* active marker */}
        {active && <line x1={active.x} x2={active.x} y1={active.y} y2={H - B} stroke={ACCENT_SOFT} strokeDasharray="4 4" />}
        {pts.map(p => {
          const on = active && p.r.id === active.r.id;
          return <circle key={p.r.id} cx={p.x} cy={p.y} r={on ? 7 : 4.5} fill={on ? '#fff' : '#1c1c1e'} stroke={ACCENT} strokeWidth={on ? 4 : 2.5} />;
        })}

        {/* x labels */}
        {pts.map((p, i) => i % every === 0 && (
          <text key={p.r.id} x={p.x} y={H - 14} textAnchor="middle" fontSize="11" fill={MUTED}>{short(p.r.title, 11)}</text>
        ))}

        {/* touch/hover zones */}
        {pts.map(p => (
          <rect key={p.r.id} x={p.x - step / 2} y={0} width={step} height={H} fill="transparent" style={{ cursor: 'pointer' }}
            onMouseEnter={() => onActive(p.r.id)} onClick={() => onActive(p.r.id)} />
        ))}
      </svg>

      {/* popup */}
      {active && (
        <div className="absolute pointer-events-none px-3 py-2 rounded-xl text-center"
          style={{
            left: `${Math.min(84, Math.max(16, (active.x / W) * 100))}%`,
            top: `${(active.y / H) * 100}%`,
            transform: 'translate(-50%, -135%)',
            background: '#26262a', border: `1px solid ${LINE}`, boxShadow: '0 12px 28px -8px #000',
          }}>
          <p className="text-[10px] max-w-[9rem] truncate" style={{ color: MUTED }}>{active.r.title}</p>
          <p className="text-sm font-extrabold whitespace-nowrap" style={{ color: INK }}>{whole(active.r.marks)} / {active.r.max_marks} · {active.r.pct}%</p>
        </div>
      )}
    </div>
  );
}

/* ── Mini bars with a connecting line ────────────────────────────────── */
function MiniBars({ items, line }) {
  const W = 220, H = 120, B = 18, T = 8;
  const n = items.length;
  if (!n) return null;
  const slot = W / n, bw = Math.min(16, slot * 0.5);
  const ys = items.map(it => T + (1 - Math.min(100, it.pct || 0) / 100) * (H - T - B));
  const poly = items.map((_, i) => `${slot * i + slot / 2},${ys[i]}`).join(' ');
  const passY = T + (1 - line / 100) * (H - T - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Marks per part">
      <line x1="0" x2={W} y1={passY} y2={passY} stroke={ACCENT_SOFT} strokeOpacity="0.45" strokeDasharray="4 4" />
      {items.map((it, i) => (
        <g key={it.key}>
          <rect x={slot * i + slot / 2 - bw / 2} y={ys[i]} width={bw} height={Math.max(2, H - B - ys[i])} rx={bw / 2} fill={it.color || ACCENT} />
          <text x={slot * i + slot / 2} y={H - 3} textAnchor="middle" fontSize="9.5" fill={MUTED}>{it.label}</text>
        </g>
      ))}
      {n > 1 && <polyline points={poly} fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />}
      {items.map((_, i) => <circle key={i} cx={slot * i + slot / 2} cy={ys[i]} r="3" fill="#fff" />)}
    </svg>
  );
}

/* ── One assessment in the side list ─────────────────────────────────── */
function AssessmentItem({ row, line, selected, onSelect, showType }) {
  const meta = TYPE_META[row.type] || TYPE_META.FA;
  const missing = row.marks == null;
  const c = statusColor(row.pct, line);
  return (
    <li>
      <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected}
        className="w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors"
        style={{ background: selected ? 'rgba(234,88,12,0.12)' : 'transparent', border: `1px solid ${selected ? 'rgba(234,88,12,0.45)' : 'transparent'}` }}>
        <span className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${LINE}`, color: meta.color }}>
          <meta.Icon className="w-5 h-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-sm leading-snug break-words" style={{ color: INK }}>{row.title}</span>
          <span className="block text-xs mt-0.5 break-words" style={{ color: MUTED }}>
            {showType ? `${meta.label} · ` : ''}{row.pct == null ? 'Not marked yet' : `${row.pct}%`}
          </span>
          {row.remarks && <span className="block text-[11px] italic mt-0.5 break-words" style={{ color: MUTED }}>“{row.remarks}”</span>}
        </span>
        <span className="text-right flex-shrink-0">
          <span className="block font-display font-extrabold text-lg leading-none" style={{ color: missing ? MUTED : c }}>{whole(row.marks)}</span>
          <span className="block text-[11px] mt-1" style={{ color: MUTED }}>/ {row.max_marks}</span>
        </span>
      </button>
    </li>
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
  const listRef = useRef(null);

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

  const selected = modules.find(m => m.id === moduleId) || modules[0];
  const t = selected?.terms?.[activeTerm] || { assessments: [], summary: {} };
  const sum = t.summary || {};
  const mw = selected?.total_marks;
  const line = selected?.passing_line ?? 50;

  const rows = useMemo(() => {
    const all = (t.assessments || []).filter(r => !formativeView || r.type === 'FA');
    return [...all].sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9));
  }, [t, formativeView]);
  const chartRows = rows.filter(r => r.pct != null);
  const hasIA = rows.some(r => r.type === 'IA');

  const headPct = formativeView ? sum.fa_pct : sum.result_pct;
  const headDecision = formativeView ? sum.fa_decision : sum.decision;
  const headLabel = formativeView ? 'Formative result' : `${activeTerm} result`;
  const termIdx = terms.indexOf(activeTerm);

  const partPct = (v) => (v == null || !mw ? 0 : Math.round((Number(v) / mw) * 1000) / 10);
  const bars = formativeView
    ? chartRows.map((r, i) => ({ key: r.id, label: `${i + 1}`, pct: r.pct, color: TYPE_META.FA.color }))
    : [
        { key: 'FA', label: 'Formative', pct: partPct(sum.fa_avg), color: TYPE_META.FA.color },
        ...(hasIA ? [{ key: 'IA', label: 'Integr.', pct: partPct(sum.ia_avg), color: TYPE_META.IA.color }] : []),
        { key: 'CA', label: 'Compr.', pct: partPct(sum.ca), color: TYPE_META.CA.color },
      ];

  const scrollToList = () => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const chooseModule = (id) => { setModuleId(id); setActiveId(null); };

  const tabs = [
    { key: 'formative', title: 'All Formative Assessments', Icon: ListChecks },
    { key: 'term', title: `${activeTerm} Report`, Icon: FileBarChart },
  ];

  return (
    <div className="rounded-[2rem] p-3 sm:p-5" style={{ background: '#0c0c0d', color: INK }}>
      {loading ? (
        <div className="flex items-center justify-center py-32">
          <span className="w-9 h-9 rounded-full border-4 animate-spin" style={{ borderColor: 'rgba(255,255,255,0.1)', borderTopColor: ACCENT }} />
        </div>
      ) : modules.length === 0 ? (
        <div className="py-24 text-center">
          <BookOpen className="w-10 h-10 mx-auto mb-3" style={{ color: ACCENT_SOFT }} />
          <p className="font-extrabold text-lg">No modules yet</p>
          <p className="text-sm mt-1" style={{ color: MUTED }}>Your modules and marks will appear here once your class has been set up.</p>
        </div>
      ) : (
        <div className={`grid gap-4 ${multi ? 'xl:grid-cols-[250px_minmax(0,1fr)_330px]' : 'xl:grid-cols-[minmax(0,1fr)_330px]'}`}>

          {/* ── Sidebar: choose a module ─────────────────────────────── */}
          {multi && (
            <aside className="rounded-3xl p-4 flex flex-col gap-4 xl:self-start" style={cardStyle} aria-label="Modules">
              <div className="flex items-center gap-2.5 px-1">
                <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ background: ACCENT_GRAD }}><Award className="w-5 h-5" /></span>
                <span className="font-display font-extrabold text-lg">My Marks</span>
              </div>
              <p className="text-xs px-1 -mb-2" style={{ color: MUTED }}>Choose a module</p>
              <nav role="tablist" aria-label="Module" className="flex flex-col gap-1.5">
                {modules.map(m => {
                  const on = m.id === selected.id;
                  const s = m.terms?.[activeTerm]?.summary || {};
                  const p = formativeView ? s.fa_pct : s.result_pct;
                  return (
                    <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => chooseModule(m.id)}
                      className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left transition-colors"
                      style={on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'transparent', color: '#c9c9cf' }}>
                      <BookOpen className="w-5 h-5 flex-shrink-0" />
                      <span className="flex-1 min-w-0 font-bold text-sm leading-tight break-words">{m.name}</span>
                      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={on ? { background: 'rgba(255,255,255,0.22)' } : { background: 'rgba(255,255,255,0.07)', color: statusColor(p, m.passing_line) }}>
                        {p == null ? '—' : `${p}%`}
                      </span>
                    </button>
                  );
                })}
              </nav>
              {data?.years?.length > 1 && (
                <select value={data.academic_year || ''} onChange={e => setYear(e.target.value)} aria-label="Academic year"
                  className="rounded-xl px-3 py-2.5 text-sm font-bold outline-none cursor-pointer"
                  style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${LINE}`, color: INK }}>
                  {data.years.map(y => <option key={y} value={y} style={{ color: '#111' }}>{y}</option>)}
                </select>
              )}
            </aside>
          )}

          {/* ── Centre ───────────────────────────────────────────────── */}
          <main className="min-w-0 space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
              <div className="min-w-0">
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
                  {greeting()}{data?.student_name ? `, ${String(data.student_name).split(' ')[0]}` : ''}!
                </h1>
                <p className="text-sm mt-1" style={{ color: MUTED }}>
                  {selected.name}{data?.academic_year ? ` · ${data.academic_year}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Previous term" disabled={termIdx <= 0} onClick={() => setTerm(terms[termIdx - 1])}
                  className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                  style={{ background: 'rgba(255,255,255,0.06)', border: `1px solid ${LINE}` }}><ChevronLeft className="w-4 h-4" /></button>
                <span className="text-sm font-extrabold min-w-[4.5rem] text-center">{activeTerm}</span>
                <button type="button" aria-label="Next term" disabled={termIdx < 0 || termIdx >= terms.length - 1} onClick={() => setTerm(terms[termIdx + 1])}
                  className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                  style={{ background: 'rgba(255,255,255,0.06)', border: `1px solid ${LINE}` }}><ChevronRight className="w-4 h-4" /></button>
              </div>
            </header>

            {/* view tabs */}
            <div role="tablist" aria-label="Report type" className="flex flex-wrap gap-2">
              {tabs.map(({ key, title, Icon }) => {
                const on = view === key;
                return (
                  <button key={key} type="button" role="tab" aria-selected={on} onClick={() => { setView(key); setActiveId(null); }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-colors"
                    style={on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'rgba(255,255,255,0.05)', color: '#c9c9cf', border: `1px solid ${LINE}` }}>
                    <Icon className="w-4 h-4" /> {title}
                  </button>
                );
              })}
            </div>

            {/* stat cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard Icon={TrendingUp} value={headPct == null ? '—' : `${headPct}%`} label={headLabel} />
              <StatCard Icon={ClipboardCheck} value={`${rows.filter(r => r.marks != null).length} / ${rows.length}`} label="Assessments marked" />
              <StatCard Icon={Target} value={`${line}%`} label="Passing line" />
            </div>

            {/* chart + side cards */}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_230px]">
              <section className="rounded-3xl p-4 sm:p-5" style={cardStyle}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="font-display font-extrabold text-lg">{formativeView ? 'Formative marks' : `${activeTerm} marks`}</h2>
                  <span className="text-xs" style={{ color: MUTED }}>Each point is one assessment (%)</span>
                </div>
                {chartRows.length === 0 ? (
                  <p className="text-sm text-center py-16" style={{ color: MUTED }}>
                    {formativeView ? `No formative marks have been published for ${activeTerm} yet.` : `No marks have been published for ${activeTerm} yet.`}
                  </p>
                ) : (
                  <MarksChart rows={chartRows} line={line} activeId={activeId} onActive={setActiveId} />
                )}
              </section>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 content-start">
                <section className="rounded-3xl p-4 flex flex-col gap-3" style={cardStyle}>
                  <span className="w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ background: ACCENT_GRAD }}><Percent className="w-5 h-5" /></span>
                  <div>
                    <p className="text-xs" style={{ color: MUTED }}>{formativeView ? 'Formative average' : 'Comprehensive mark'}</p>
                    <p className="font-display font-extrabold text-3xl leading-tight">
                      {whole(formativeView ? sum.fa_avg : sum.ca)}
                      <span className="text-sm font-bold ml-1" style={{ color: MUTED }}>/ {mw}</span>
                    </p>
                  </div>
                </section>

                <section className="rounded-3xl p-4" style={cardStyle}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-bold">{formativeView ? `${chartRows.length} assessments` : 'Your parts'}</p>
                    <button type="button" onClick={scrollToList} className="text-[11px] font-bold px-2.5 py-1 rounded-full"
                      style={{ background: 'rgba(255,255,255,0.07)', border: `1px solid ${LINE}`, color: INK }}>Details</button>
                  </div>
                  {bars.length === 0 ? <p className="text-xs py-6 text-center" style={{ color: MUTED }}>Nothing to show yet</p> : <MiniBars items={bars} line={line} />}
                </section>
              </div>
            </div>
          </main>

          {/* ── Side panel: result popup + assessments ───────────────── */}
          <aside className="rounded-3xl p-3 sm:p-4 space-y-5" style={{ background: '#111112', border: `1px solid ${LINE}` }}>
            <div className="relative z-10 rounded-3xl p-5 xl:-ml-12"
              style={{ background: 'linear-gradient(145deg, #232326, #1b1b1d)', border: `1px solid ${LINE}`, boxShadow: '0 30px 50px -20px #000' }}>
              <h2 className="font-display font-extrabold text-xl">{headLabel}</h2>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                {headDecision ? <DecisionBadge decision={headDecision} /> : <span className="text-sm" style={{ color: MUTED }}>Waiting for marks</span>}
              </div>

              <div className="mt-5">
                <div className="relative h-3 rounded-full" style={{ background: '#09090a' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, headPct || 0)}%`, background: `linear-gradient(90deg, #c2410c, ${ACCENT_SOFT})` }} />
                  <span aria-hidden className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: '#fff', opacity: 0.7 }} />
                </div>
                <div className="flex justify-between text-[11px] mt-1.5" style={{ color: MUTED }}>
                  <span>{headPct == null ? '—' : `${headPct}%`}</span>
                  <span>Pass {line}%</span>
                </div>
              </div>

              <div className="text-center mt-4">
                <p className="font-bold text-sm">{selected.name}</p>
                <p className="text-xs mt-0.5" style={{ color: MUTED }}>{[selected.code, selected.teacher_name].filter(Boolean).join(' · ')}</p>
              </div>

              <button type="button" onClick={scrollToList}
                className="w-full mt-4 py-3 rounded-full font-extrabold text-sm text-white transition-transform active:scale-[0.98]"
                style={{ background: ACCENT, boxShadow: '0 14px 28px -14px #ea580c' }}>
                View assessments
              </button>
            </div>

            <section ref={listRef} className="scroll-mt-4">
              <h2 className="font-display font-extrabold text-lg mb-2 px-1">Your assessments</h2>
              {rows.length === 0 ? (
                <p className="text-sm px-1 py-6" style={{ color: MUTED }}>Marks will appear here once your teacher publishes them.</p>
              ) : (
                <ul className="space-y-1">
                  {rows.map(r => (
                    <AssessmentItem key={r.id} row={r} line={line} showType={!formativeView}
                      selected={(activeId || chartRows[chartRows.length - 1]?.id) === r.id}
                      onSelect={setActiveId} />
                  ))}
                </ul>
              )}
              <p className="flex items-start gap-2 text-xs mt-4 px-1" style={{ color: MUTED }}>
                <Info className="w-4 h-4 flex-shrink-0 mt-px" />
                <span>Only marks your teacher has approved are shown.</span>
              </p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}