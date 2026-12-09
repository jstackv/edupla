import { useState, useEffect, useMemo } from 'react';
import {
  Award, Download, X, ListChecks, FileBarChart, ClipboardList, TrendingUp, CheckCircle2, AlertCircle,
  Info, Users, Search,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MARKS REPORT (teacher) — same look as the student's My Marks page:
   themed cards (light / dark), a pass-rate donut, a class performance
   chart with the pass line, and a clean ranking table.

   The numbers come from `reportView` (built by the page, shared with the
   printable copy), so the screen and the print-out never disagree.
══════════════════════════════════════════════════════════════════════ */

const ACCENT = '#ea580c';
const ACCENT_GRAD = 'linear-gradient(135deg, #ea580c, #c2410c)';
const INK = 'var(--mm-ink)';
const MUTED = 'var(--mm-muted)';
const LINE = 'var(--mm-line)';

export const MM_THEME_CSS = `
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
.mm-root .mr-row:hover td { background: var(--mm-soft2); }
`;

const cardStyle = {
  background: 'linear-gradient(145deg, var(--mm-card-a), var(--mm-card-b))',
  border: `1px solid ${LINE}`,
  boxShadow: 'var(--mm-card-shadow)',
};

const TYPE_COLOR = { FA: 'var(--mm-fa)', IA: 'var(--mm-ia)', CA: 'var(--mm-ca)' };
const tint = (pct = 14) => `color-mix(in srgb, currentColor ${pct}%, transparent)`;
const whole = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));
const statusColor = (p, line) => (p == null ? MUTED : p >= line ? 'var(--mm-ok)' : p >= line - 10 ? 'var(--mm-warn)' : 'var(--mm-bad)');
const initials = (name) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* ── Pass rate donut ───────────────────────────────────────────────────── */
function Donut({ competent, notYet, noResult }) {
  const total = competent + notYet + noResult;
  const r = 54, C = 2 * Math.PI * r;
  const seg = (n, offset) => ({ len: total ? (n / total) * C : 0, offset });
  const a = seg(competent, 0);
  const b = seg(notYet, a.len);
  const rate = competent + notYet > 0 ? Math.round((competent / (competent + notYet)) * 100) : null;
  const ring = (s, color) => s.len > 0 && (
    <circle cx="70" cy="70" r={r} fill="none" strokeWidth="14" strokeLinecap="butt"
      style={{ stroke: color }} strokeDasharray={`${s.len} ${C - s.len}`} strokeDashoffset={-s.offset} transform="rotate(-90 70 70)" />
  );
  return (
    <div className="flex items-center gap-5 flex-wrap">
      <svg viewBox="0 0 140 140" className="w-36 h-36 flex-shrink-0" role="img" aria-label="Pass rate">
        <circle cx="70" cy="70" r={r} fill="none" strokeWidth="14" style={{ stroke: 'var(--mm-track)' }} />
        {ring(a, 'var(--mm-ok)')}
        {ring(b, 'var(--mm-bad)')}
        <text x="70" y="68" textAnchor="middle" fontSize="26" fontWeight="800" style={{ fill: 'var(--mm-ink)' }}>{rate == null ? '—' : `${rate}%`}</text>
        <text x="70" y="86" textAnchor="middle" fontSize="10" fontWeight="700" style={{ fill: 'var(--mm-muted)' }}>COMPETENT</text>
      </svg>
      <ul className="space-y-2 text-sm min-w-[140px]">
        {[
          ['Competent', competent, 'var(--mm-ok)'],
          ['Not yet competent', notYet, 'var(--mm-bad)'],
          ...(noResult > 0 ? [['No result yet', noResult, 'var(--mm-muted)']] : []),
        ].map(([label, n, color]) => (
          <li key={label} className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
            <span className="flex-1" style={{ color: MUTED }}>{label}</span>
            <span className="font-extrabold" style={{ color: INK }}>{n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Class performance: one bar per student, best first, with the pass line ── */
function ClassChart({ rows, line }) {
  const [hover, setHover] = useState(null);
  const W = 760, H = 230, L = 40, R = 8, T = 16, B = 14;
  const n = rows.length;
  if (n === 0) return <p className="text-sm py-10 text-center" style={{ color: MUTED }}>Results will appear here once marks are entered.</p>;
  const innerW = W - L - R, innerH = H - T - B;
  const slot = innerW / n;
  const bw = Math.max(2, Math.min(26, slot - 3));
  const y = (v) => T + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  const h = hover != null ? rows[hover] : null;
  const cx = (i) => L + slot * i + slot / 2;

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Class performance">
        {[0, 50, 100].map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--mm-grid)' }} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" style={{ fill: 'var(--mm-muted)' }}>{v}%</text>
          </g>
        ))}
        {rows.map((r, i) => (
          <rect key={r.id} x={cx(i) - bw / 2} y={y(r.pct)} width={bw} height={Math.max(1, T + innerH - y(r.pct))} rx={Math.min(3, bw / 2)}
            style={{ fill: statusColor(r.pct, line), opacity: hover == null || hover === i ? 1 : 0.4, transition: 'opacity .12s' }}
            onMouseEnter={() => setHover(i)} />
        ))}
        {/* invisible wider hit areas so thin bars are easy to hover */}
        {rows.map((r, i) => (
          <rect key={`h${r.id}`} x={L + slot * i} y={T} width={slot} height={innerH} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        <line x1={L} x2={W - R} y1={y(line)} y2={y(line)} stroke={ACCENT} strokeWidth="1.5" strokeDasharray="6 5" />
        <text x={W - R} y={y(line) - 6} textAnchor="end" fontSize="11" fontWeight="700" style={{ fill: 'var(--mm-accent-text)' }}>Pass {line}%</text>
      </svg>
      {h && (
        <div className="absolute pointer-events-none rounded-xl px-3 py-2 whitespace-nowrap text-center z-10"
          style={{ left: `${(cx(hover) / W) * 100}%`, top: `${(y(h.pct) / H) * 100}%`, transform: 'translate(-50%, calc(-100% - 8px))',
            background: 'var(--mm-pop)', border: `1px solid ${LINE}`, boxShadow: 'var(--mm-pop-shadow)' }}>
          <p className="text-[11px]" style={{ color: MUTED }}>{h.name}</p>
          <p className="text-sm font-extrabold" style={{ color: statusColor(h.pct, line) }}>{h.pct}%</p>
        </div>
      )}
      <p className="text-[11px] mt-1 flex justify-between" style={{ color: MUTED }}>
        <span>Highest</span><span>{n} student{n === 1 ? '' : 's'} · hover a bar for the name</span><span>Lowest</span>
      </p>
    </div>
  );
}

function StatCard({ Icon, label, value, sub, color, children }) {
  return (
    <div className="rounded-2xl p-4" style={cardStyle}>
      <div className="flex items-center justify-between gap-3">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ color, background: tint(14) }}><Icon className="w-5 h-5" /></span>
        <span className="font-display font-extrabold text-3xl leading-none" style={{ color }}>{value}</span>
      </div>
      <p className="text-[11px] font-extrabold uppercase tracking-wider mt-3" style={{ color: MUTED }}>{label}</p>
      {sub && <p className="text-xs mt-0.5" style={{ color: MUTED }}>{sub}</p>}
      {children}
    </div>
  );
}

/* ── The modal ─────────────────────────────────────────────────────────── */
export default function MarksReportModal({ summary, reportView, mode, setMode, sort, setSort, onPrint, onClose }) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const mw = summary.course.total_marks;
  const line = summary.stats.passing_line;
  const { formativeOnly, hasIA, assessments, stats, students } = reportView;

  const withResult = useMemo(() => students.filter(({ st }) => reportView.pctOf(st) != null), [students, reportView]);
  // Class chart: always best → lowest, whatever the table order is.
  const chartRows = useMemo(
    () => withResult.map(({ st }) => ({ id: st.student_id, name: st.name, pct: reportView.pctOf(st) })).sort((a, b) => b.pct - a.pct),
    [withResult, reportView],
  );
  const total = students.length;
  const noResult = total - withResult.length;
  const shown = query.trim() ? students.filter(({ st }) => (st.name || '').toLowerCase().includes(query.trim().toLowerCase())) : students;
  const avg = stats.class_average_pct;
  const share = (n) => (stats.competent + stats.not_yet_competent > 0 ? `${Math.round((n / (stats.competent + stats.not_yet_competent)) * 100)}% of the class` : null);

  const tabs = [
    { key: 'formative', title: 'Formative only', hint: 'All formative assessments, their average, % and decision', Icon: ListChecks },
    { key: 'complete', title: 'Complete', hint: hasIA ? 'Formatives, the integrated and the comprehensive' : 'Formatives and the comprehensive', Icon: FileBarChart },
  ];

  const summaryCols = formativeOnly
    ? [`Formative avg /${mw}`]
    : [`Formative avg /${mw}`, ...(hasIA ? [`Integrated avg /${mw}`] : []), `Comprehensive /${mw}`];

  const th = 'px-3 py-3 text-[11px] font-extrabold whitespace-nowrap';
  const formula = formativeOnly
    ? `Formative avg = (sum of all formative marks × ${mw}) ÷ (sum of all formative maximums). % = Formative avg ÷ ${mw}.`
    : `Each type's mark = (sum of its marks × ${mw}) ÷ (sum of its maximums). Term % = ${hasIA ? `(Formative + Integrated + Comprehensive) ÷ (3 × ${mw})` : `(Formative + Comprehensive) ÷ (2 × ${mw})`}.`;

  return (
    <div className="mm-root fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <style>{MM_THEME_CSS}</style>
      <div role="dialog" aria-modal="true" aria-label="Marks report"
        className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-3xl overflow-hidden"
        style={{ background: 'var(--mm-modal)', border: `1px solid ${LINE}`, boxShadow: 'var(--mm-modal-shadow)', color: INK }}>

        {/* header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4" style={{ borderBottom: `1px solid ${LINE}` }}>
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -12px #ea580c' }}>
              <Award className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mm-accent-text)' }}>Marks report</p>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight break-words">{summary.course.name}</h2>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {[summary.class.name, summary.term, summary.academic_year, `Module weight ${mw}`, `${total} student${total === 1 ? '' : 's'}`].map(c => (
                  <span key={c} className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: 'var(--mm-soft2)', color: MUTED }}>{c}</span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button type="button" onClick={onPrint}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-95"
              style={{ background: ACCENT_GRAD, boxShadow: '0 10px 22px -12px #ea580c' }}>
              <Download className="w-4 h-4" /> <span className="hidden sm:inline">Print / PDF</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{ background: 'var(--mm-soft2)', border: `1px solid ${LINE}` }}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6 space-y-5" style={{ background: 'var(--mm-page)' }}>
          {/* view tabs */}
          <div role="tablist" aria-label="Report type" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tabs.map(({ key, title, hint, Icon }) => {
              const on = mode === key;
              return (
                <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setMode(key)}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all active:scale-[0.99]"
                  style={on ? { background: ACCENT_GRAD, color: '#fff', boxShadow: '0 12px 24px -14px #ea580c' } : { ...cardStyle, color: INK }}>
                  <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={on ? { background: 'rgba(255,255,255,0.22)' } : { background: 'var(--mm-soft2)', color: MUTED }}><Icon className="w-5 h-5" /></span>
                  <span className="min-w-0">
                    <span className="block font-extrabold text-sm">{title}</span>
                    <span className="block text-xs" style={{ opacity: on ? 0.9 : 1, color: on ? '#fff' : MUTED }}>{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {assessments.length === 0 ? (
            <div className="rounded-3xl p-10 text-center text-sm" style={{ ...cardStyle, color: MUTED }}>
              No {formativeOnly ? 'formative ' : ''}assessments created for this module in {summary.term} yet.
            </div>
          ) : (
            <>
              {/* stat cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard Icon={ClipboardList} label={formativeOnly ? 'Formative assessments' : 'Assessments'} value={assessments.length} color="var(--mm-fa)" />
                <StatCard Icon={TrendingUp} label="Class average" value={avg != null ? `${avg}%` : '—'} color={statusColor(avg, line)}>
                  <div className="relative h-1.5 rounded-full mt-3" style={{ background: 'var(--mm-track)' }}>
                    <span className="absolute left-0 top-0 bottom-0 rounded-full" style={{ width: `${Math.min(avg || 0, 100)}%`, background: statusColor(avg, line) }} />
                    <span className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.55 }} />
                  </div>
                </StatCard>
                <StatCard Icon={CheckCircle2} label="Competent" value={stats.competent} sub={share(stats.competent)} color="var(--mm-ok)" />
                <StatCard Icon={AlertCircle} label="Not yet competent" value={stats.not_yet_competent} sub={share(stats.not_yet_competent)} color="var(--mm-bad)" />
              </div>

              {/* charts */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <section className="rounded-3xl p-5" style={cardStyle}>
                  <h3 className="font-display font-extrabold text-base mb-4">Pass rate</h3>
                  <Donut competent={stats.competent} notYet={stats.not_yet_competent} noResult={noResult} />
                  <p className="text-[11px] mt-4" style={{ color: MUTED }}>Passing line {line}% · {formativeOnly ? 'formative result' : `${summary.term} result`}</p>
                </section>
                <section className="rounded-3xl p-5 lg:col-span-2" style={cardStyle}>
                  <div className="flex items-baseline justify-between gap-3 mb-3">
                    <h3 className="font-display font-extrabold text-base">Class performance</h3>
                    <span className="text-xs" style={{ color: MUTED }}>Each bar is one student</span>
                  </div>
                  <ClassChart rows={chartRows} line={line} />
                </section>
              </div>

              {/* table */}
              <section className="rounded-3xl overflow-hidden" style={cardStyle}>
                <div className="flex flex-wrap items-center gap-3 p-4" style={{ borderBottom: `1px solid ${LINE}` }}>
                  <div className="flex items-center gap-2 mr-auto">
                    <Users className="w-4 h-4" style={{ color: MUTED }} />
                    <h3 className="font-display font-extrabold text-base">Results</h3>
                    <span className="text-xs" style={{ color: MUTED }}>{sort === 'performance' ? 'Highest % first · # is the rank' : 'Names A–Z · # is the row number'}</span>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: MUTED }} />
                    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a student…" aria-label="Find a student"
                      className="rounded-xl text-sm outline-none w-44" style={{ padding: '8px 10px 8px 32px', background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }} />
                  </div>
                  <div role="tablist" aria-label="Sort" className="inline-flex p-1 rounded-xl gap-1" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }}>
                    {[['performance', 'Performance'], ['alphabetical', 'A–Z']].map(([key, label]) => {
                      const on = sort === key;
                      return (
                        <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setSort(key)}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
                          style={on ? { background: ACCENT, color: '#fff' } : { background: 'transparent', color: 'var(--mm-nav)' }}>{label}</button>
                      );
                    })}
                  </div>
                </div>

                <div className="overflow-auto max-h-[62vh]">
                  <table className="w-full text-sm border-separate" style={{ borderSpacing: 0 }}>
                    <thead>
                      <tr className="text-left" style={{ color: MUTED }}>
                        <th className={`${th} sticky top-0 z-[2]`} style={{ background: 'var(--mm-card-a)', borderBottom: `1px solid ${LINE}` }}>#</th>
                        <th className={`${th} sticky top-0 z-[2]`} style={{ background: 'var(--mm-card-a)', borderBottom: `1px solid ${LINE}` }}>Student</th>
                        {assessments.map(a => (
                          <th key={a.id} title={a.title} className={`${th} text-center sticky top-0 z-[2]`} style={{ background: 'var(--mm-card-a)', borderBottom: `1px solid ${LINE}`, color: TYPE_COLOR[a.type] || MUTED }}>
                            <span className="block max-w-[140px] truncate mx-auto">{a.title}</span>
                            <span className="block font-semibold opacity-80">/ {a.max_marks}</span>
                          </th>
                        ))}
                        {summaryCols.map(h => (
                          <th key={h} className={`${th} text-center sticky top-0 z-[2]`} style={{ background: 'var(--mm-soft2)', borderBottom: `1px solid ${LINE}`, color: INK, backdropFilter: 'blur(2px)' }}>{h}</th>
                        ))}
                        <th className={`${th} sticky top-0 z-[2]`} style={{ background: 'var(--mm-card-a)', borderBottom: `1px solid ${LINE}`, minWidth: 150 }}>{formativeOnly ? 'Result %' : `${summary.term} %`}</th>
                        <th className={`${th} text-center sticky top-0 z-[2]`} style={{ background: 'var(--mm-card-a)', borderBottom: `1px solid ${LINE}` }}>Decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.length === 0 && (
                        <tr><td colSpan={assessments.length + summaryCols.length + 4} className="text-center py-10 text-sm" style={{ color: MUTED }}>No student matches “{query}”.</td></tr>
                      )}
                      {shown.map(({ st, rank }) => {
                        const pc = reportView.pctOf(st);
                        const decision = reportView.decisionOf(st);
                        const c = statusColor(pc, line);
                        const medal = sort === 'performance' && rank != null && rank <= 3 ? ['#f59e0b', '#94a3b8', '#b45309'][rank - 1] : null;
                        const cell = { borderBottom: `1px solid ${LINE}` };
                        return (
                          <tr key={st.student_id} className="mr-row">
                            <td className="px-3 py-2.5" style={cell}>
                              {medal ? (
                                <span className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: medal }}>{rank}</span>
                              ) : <span className="text-xs font-bold" style={{ color: MUTED }}>{rank ?? '—'}</span>}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap" style={cell}>
                              <span className="inline-flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold flex-shrink-0" style={{ color: 'var(--mm-accent-text)', background: 'rgba(234,88,12,0.12)' }}>{initials(st.name)}</span>
                                <span className="font-bold" style={{ color: INK }}>{st.name}</span>
                              </span>
                            </td>
                            {assessments.map(a => {
                              const m = st.scores[a.id]?.marks;
                              return <td key={a.id} className="px-3 py-2.5 text-center font-semibold" style={{ ...cell, color: m == null ? MUTED : INK }}>{whole(m)}</td>;
                            })}
                            <td className="px-3 py-2.5 text-center font-extrabold" style={{ ...cell, background: 'var(--mm-soft)' }}>{whole(st.fa_avg)}</td>
                            {!formativeOnly && hasIA && <td className="px-3 py-2.5 text-center font-extrabold" style={{ ...cell, background: 'var(--mm-soft)' }}>{whole(st.ia_avg)}</td>}
                            {!formativeOnly && <td className="px-3 py-2.5 text-center font-extrabold" style={{ ...cell, background: 'var(--mm-soft)' }}>{whole(st.ca)}</td>}
                            <td className="px-3 py-2.5" style={cell}>
                              <span className="flex items-center gap-2.5">
                                <span className="relative flex-1 h-2 rounded-full min-w-[70px]" style={{ background: 'var(--mm-track)' }}>
                                  <span className="absolute left-0 top-0 bottom-0 rounded-full" style={{ width: `${Math.min(pc || 0, 100)}%`, background: c }} />
                                  <span className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.45 }} />
                                </span>
                                <span className="font-extrabold w-14 text-right" style={{ color: c }}>{pc == null ? '—' : `${pc}%`}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center" style={cell}>
                              {decision ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full"
                                  style={{ color: decision === 'C' ? 'var(--mm-ok)' : 'var(--mm-bad)', background: tint(14) }}>
                                  {decision === 'C' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                                  {decision}
                                </span>
                              ) : <span style={{ color: MUTED }}>—</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <p className="flex items-start gap-2 text-xs" style={{ color: MUTED }}>
                <Info className="w-4 h-4 flex-shrink-0 mt-px" />
                <span>{formula} Passing line {line}%. Marks are rounded to whole numbers; percentages keep their decimal so ranks stay separate.</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}