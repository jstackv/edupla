import { useState, useEffect, useMemo } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { Hero, StatTile, EmptyPanel, Loader, brandWith, workspaceStyle } from '../../components/common/WorkspaceUI';
import { Award, BookOpen, ClipboardCheck, TrendingUp, CheckCircle2, AlertCircle, Info, ListChecks, FileBarChart } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MY MARKS (student)
   Two views, like the teacher's Marks Report:
     • All Formative Assessments — every formative assessment of the term with
       the mark you got in each, and your formative average.
     • <Term> Report — formative + comprehensive (+ integrated, but only when
       one has been recorded) combined into your term result.
   Only APPROVED marks are shown. Figures come from the same formulas as the
   teacher's report, so the two always agree.
══════════════════════════════════════════════════════════════════════ */

const TYPE_META = {
  FA: { label: 'Formative',     plural: 'Formative assessments',   color: '#3b82f6' },
  IA: { label: 'Integrated',    plural: 'Integrated assessment',   color: '#8b5cf6' },
  CA: { label: 'Comprehensive', plural: 'Comprehensive assessment', color: '#f97316' },
};
const MODULE_COLORS = ['#ea580c', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b'];

const whole = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));   // marks are whole numbers
const pctColor = (p, line) => (p == null ? 'var(--text-secondary)' : p >= line ? '#10b981' : p >= line - 10 ? '#f59e0b' : '#ef4444');

function DecisionBadge({ decision }) {
  if (!decision) return null;
  const ok = decision === 'C';
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap"
      style={ok ? { background: 'rgba(16,185,129,0.14)', color: '#059669' } : { background: 'rgba(239,68,68,0.14)', color: '#dc2626' }}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      {ok ? 'Competent' : 'Not yet competent'}
    </span>
  );
}

/* One assessment: its name, what you got, out of how many, and the percentage. */
function AssessmentRow({ row, line }) {
  const meta = TYPE_META[row.type] || { color: '#64748b' };
  const missing = row.marks == null;
  return (
    <li className="grid items-center gap-x-3 gap-y-1.5 px-3 py-2.5 rounded-xl"
      style={{ gridTemplateColumns: 'minmax(0,1fr) auto', background: 'rgba(127,127,127,0.06)', border: '1px solid var(--card-border)' }}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span aria-hidden className="w-1.5 h-8 rounded-full flex-shrink-0" style={{ background: meta.color }} />
        <div className="min-w-0">
          <p className="font-bold text-sm truncate" style={{ color: 'var(--text-primary)' }}>{row.title}</p>
          {row.remarks && <p className="text-[11px] text-muted italic truncate">“{row.remarks}”</p>}
        </div>
      </div>
      <p className="text-right whitespace-nowrap">
        <span className="font-display font-extrabold text-xl" style={{ color: missing ? 'var(--text-secondary)' : 'var(--text-primary)' }}>{whole(row.marks)}</span>
        <span className="text-xs text-muted font-bold"> / {row.max_marks}</span>
      </p>
      <div className="col-span-2 flex items-center gap-2.5">
        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--card-border)' }}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(row.pct || 0, 100)}%`, background: pctColor(row.pct, line) }} />
        </div>
        <span className="text-[11px] font-extrabold w-14 text-right" style={{ color: pctColor(row.pct, line) }}>{row.pct == null ? 'No mark' : `${row.pct}%`}</span>
      </div>
    </li>
  );
}

/* A block of assessments of one type, followed by the mark that type contributes. */
function TypeSection({ type, rows, mw, value, parts, line, emptyNote }) {
  const meta = TYPE_META[type];
  if (rows.length === 0 && !emptyNote) return null;
  const many = rows.length > 1;
  return (
    <section className="mb-3 last:mb-0">
      <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider mb-1.5 px-1" style={{ color: meta.color }}>
        <span className="w-2 h-2 rounded-full" style={{ background: meta.color }} /> {meta.plural}
      </p>
      {rows.length === 0 ? (
        <p className="text-xs text-muted px-3 py-2.5 rounded-xl" style={{ border: '1px dashed var(--card-border)' }}>{emptyNote}</p>
      ) : (
        <ul className="space-y-1.5">{rows.map(r => <AssessmentRow key={r.id} row={r} line={line} />)}</ul>
      )}
      {rows.length > 0 && value != null && (
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 px-3 py-2 rounded-xl"
          style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}33` }}>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {many
              ? <>Total <strong style={{ color: 'var(--text-primary)' }}>{whole(parts.got)} / {parts.max}</strong> → on module weight: ({whole(parts.got)} × {mw}) ÷ {parts.max}</>
              : <>On module weight: ({whole(parts.got)} × {mw}) ÷ {parts.max}</>}
          </p>
          <p className="text-sm font-extrabold" style={{ color: meta.color }}>
            {type === 'FA' ? 'Formative average' : type === 'IA' ? 'Integrated mark' : 'Comprehensive mark'}: {whole(value)} / {mw}
          </p>
        </div>
      )}
    </section>
  );
}

function ModuleCard({ mod, term, view, color }) {
  const t = mod.terms?.[term] || { assessments: [], summary: {} };
  const sum = t.summary || {};
  const all = t.assessments || [];
  const mw = mod.total_marks;
  const line = mod.passing_line;
  const parts = sum.parts || {};

  const fa = all.filter(r => r.type === 'FA');
  const ia = all.filter(r => r.type === 'IA');      // only exists when an integrated assessment has been recorded
  const ca = all.filter(r => r.type === 'CA');
  const formativeView = view === 'formative';

  const headPct = formativeView ? sum.fa_pct : sum.result_pct;
  const headDecision = formativeView ? sum.fa_decision : sum.decision;
  const headLabel = formativeView ? 'Formative %' : `${term} result`;
  const hasAny = formativeView ? fa.length > 0 : all.length > 0;

  // The working behind the term result, using only what applies.
  const useIA = sum.ia_avg != null && (sum.fa_avg != null || sum.ca != null);
  const termFormula = useIA
    ? `(${whole(sum.fa_avg ?? 0)} + ${whole(sum.ia_avg)} + ${whole(sum.ca ?? 0)}) ÷ (3 × ${mw})`
    : `(${whole(sum.fa_avg ?? 0)} + ${whole(sum.ca ?? 0)}) ÷ (2 × ${mw})`;

  return (
    <article className="rounded-3xl overflow-hidden" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
      {/* header */}
      <div className="relative p-4 sm:p-5" style={{ background: `linear-gradient(135deg, ${color}22, transparent 70%)` }}>
        <span aria-hidden className="absolute left-0 top-0 bottom-0 w-1.5" style={{ background: color }} />
        <div className="flex items-center gap-3.5 pl-1.5">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 text-white font-extrabold text-sm"
            style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)`, boxShadow: `0 10px 20px -10px ${color}` }}>
            {(mod.code || mod.name || '').slice(0, 3).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-extrabold text-base sm:text-lg leading-tight break-words" style={{ color: 'var(--text-primary)' }}>{mod.name}</h3>
            <p className="text-xs text-muted mt-0.5">{[mod.code, mod.teacher_name, `Module weight ${mw}`].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">{headLabel}</p>
            <p className="font-display font-extrabold text-2xl leading-tight" style={{ color: pctColor(headPct, line) }}>{headPct == null ? '—' : `${headPct}%`}</p>
            <div className="mt-1"><DecisionBadge decision={headDecision} /></div>
          </div>
        </div>
      </div>

      <div className="px-3 sm:px-4 pb-4 pt-3">
        {!hasAny ? (
          <p className="text-sm text-muted text-center py-6">
            {formativeView ? `No formative marks have been published for ${term} yet.` : `No marks have been published for ${term} yet.`}
          </p>
        ) : formativeView ? (
          <TypeSection type="FA" rows={fa} mw={mw} value={sum.fa_avg} parts={parts.FA || {}} line={line} />
        ) : (
          <>
            <TypeSection type="FA" rows={fa} mw={mw} value={sum.fa_avg} parts={parts.FA || {}} line={line}
              emptyNote={ca.length || ia.length ? 'No formative marks yet — counts as 0 in your term result until they are published.' : null} />
            <TypeSection type="IA" rows={ia} mw={mw} value={sum.ia_avg} parts={parts.IA || {}} line={line} />
            <TypeSection type="CA" rows={ca} mw={mw} value={sum.ca} parts={parts.CA || {}} line={line}
              emptyNote={fa.length || ia.length ? 'Comprehensive assessment not marked yet — counts as 0 in your term result until it is.' : null} />

            {/* The term result and how it was worked out */}
            <div className="mt-3 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3"
              style={{ background: `${pctColor(sum.result_pct, line)}14`, border: `1px solid ${pctColor(sum.result_pct, line)}44` }}>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">{term} result</p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {termFormula} = <strong style={{ color: 'var(--text-primary)' }}>{sum.result_pct == null ? '—' : `${sum.result_pct}%`}</strong>
                </p>
                <p className="text-[11px] text-muted mt-0.5">Passing line {line}%</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display font-extrabold text-3xl" style={{ color: pctColor(sum.result_pct, line) }}>{sum.result_pct == null ? '—' : `${sum.result_pct}%`}</span>
                <DecisionBadge decision={sum.decision} />
              </div>
            </div>
          </>
        )}

        {formativeView && hasAny && (
          <div className="mt-3 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3"
            style={{ background: `${pctColor(sum.fa_pct, line)}14`, border: `1px solid ${pctColor(sum.fa_pct, line)}44` }}>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Formative result</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {whole(sum.fa_avg)} ÷ {mw} = <strong style={{ color: 'var(--text-primary)' }}>{sum.fa_pct == null ? '—' : `${sum.fa_pct}%`}</strong> · Passing line {line}%
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-display font-extrabold text-3xl" style={{ color: pctColor(sum.fa_pct, line) }}>{sum.fa_pct == null ? '—' : `${sum.fa_pct}%`}</span>
              <DecisionBadge decision={sum.fa_decision} />
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export default function MyMarks() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(null);       // null = the server's default (active) year
  const [term, setTerm] = useState(null);
  const [view, setView] = useState('formative'); // 'formative' | 'term'

  useEffect(() => {
    let off = false;
    setLoading(true);
    api.get('/assessment/student/marks', { params: year ? { academic_year: year } : {} })
      .then(({ data }) => {
        if (off) return;
        setData(data);
        // open on the latest term that has any marks
        setTerm(prev => prev || [...(data.terms || [])].reverse().find(t => data.modules.some(m => m.terms?.[t]?.assessments?.length)) || 'Term 1');
      })
      .catch(err => { if (!off) toast.error(err?.response?.data?.message || 'Failed to load your marks'); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [year]);

  const tone = brandWith(Award);
  const modules = data?.modules || [];
  const activeTerm = term || 'Term 1';
  const formativeView = view === 'formative';

  const stats = useMemo(() => {
    const withMarks = modules.filter(m => {
      const rows = m.terms?.[activeTerm]?.assessments || [];
      return formativeView ? rows.some(r => r.type === 'FA') : rows.length > 0;
    });
    const countable = (m) => (m.terms[activeTerm].assessments || []).filter(a => a.marks != null && (!formativeView || a.type === 'FA')).length;
    const pcts = withMarks.map(m => (formativeView ? m.terms[activeTerm].summary.fa_pct : m.terms[activeTerm].summary.result_pct)).filter(p => p != null);
    return {
      modules: withMarks.length,
      marked: withMarks.reduce((n, m) => n + countable(m), 0),
      average: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length * 10) / 10 : null,
    };
  }, [modules, activeTerm, formativeView]);

  // Mention "integrated" only if one has been recorded for this term in any module.
  const anyIA = modules.some(m => (m.terms?.[activeTerm]?.assessments || []).some(r => r.type === 'IA'));
  const tabs = [
    { key: 'formative', title: 'All Formative Assessments', hint: 'Every formative assessment and the mark you got in each', Icon: ListChecks },
    { key: 'term', title: `${activeTerm} Report`, hint: anyIA ? 'Formative, integrated and comprehensive combined' : 'Formative and comprehensive combined', Icon: FileBarChart },
  ];

  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>
      <Hero tone={tone} eyebrow="Student workspace" title="My Marks"
        subtitle={`${data?.academic_year ? `Academic year ${data.academic_year} · ` : ''}your marks in every module, assessment by assessment`}
        trail={['Student Portal', 'My Marks']}
        actions={data?.years?.length > 1 && (
          <select value={data.academic_year || ''} onChange={e => setYear(e.target.value)}
            className="rounded-xl px-3 py-2 text-sm font-bold text-white outline-none cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)' }} aria-label="Academic year">
            {data.years.map(y => <option key={y} value={y} style={{ color: '#111' }}>{y}</option>)}
          </select>
        )}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
          <StatTile icon={BookOpen} label={`Modules with marks · ${activeTerm}`} value={loading ? '…' : stats.modules} />
          <StatTile icon={ClipboardCheck} label={formativeView ? 'Formative assessments marked' : 'Assessments marked'} value={loading ? '…' : stats.marked} />
          <StatTile icon={TrendingUp} label={formativeView ? 'Average formative %' : 'Average term result'} value={loading ? '…' : stats.average == null ? '—' : `${stats.average}%`} />
        </div>
      </Hero>

      {/* Term switch */}
      {data?.terms && (
        <div role="tablist" aria-label="Term" className="inline-flex p-1 rounded-2xl gap-1" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
          {data.terms.map(t => {
            const on = activeTerm === t;
            return (
              <button key={t} type="button" role="tab" aria-selected={on} onClick={() => setTerm(t)}
                className="px-4 py-2 rounded-xl text-sm font-bold transition-all"
                style={on ? { background: '#ea580c', color: '#fff' } : { background: 'transparent', color: 'var(--text-secondary)' }}>
                {t}
              </button>
            );
          })}
        </div>
      )}

      {/* Two views: all formative assessments / the term report */}
      <div role="tablist" aria-label="Report type" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {tabs.map(({ key, title, hint, Icon }) => {
          const on = view === key;
          return (
            <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setView(key)}
              className="flex items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all active:scale-[0.99]"
              style={on
                ? { background: 'rgba(234,88,12,0.1)', border: '2px solid #ea580c' }
                : { background: 'var(--card-bg)', border: '2px solid var(--card-border)' }}>
              <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={on ? { background: '#ea580c', color: '#fff' } : { background: 'var(--card-border)', color: 'var(--text-secondary)' }}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-extrabold text-sm" style={{ color: on ? '#ea580c' : 'var(--text-primary)' }}>{title}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {loading ? <Loader /> : modules.length === 0 ? (
        <EmptyPanel icon={BookOpen} tone={tone} title="No modules yet" text="Your modules and marks will appear here once your class has been set up." />
      ) : (
        <>
          <div className="space-y-4">
            {modules.map((m, i) => <ModuleCard key={m.id} mod={m} term={activeTerm} view={view} color={MODULE_COLORS[i % MODULE_COLORS.length]} />)}
          </div>
          <p className="flex items-start gap-2 text-xs text-muted">
            <Info className="w-4 h-4 flex-shrink-0 mt-px" />
            <span>
              Only marks your teacher has approved are shown, as whole numbers. The formative average combines all formative assessments:
              (sum of your marks × module weight) ÷ (sum of their maximums).{' '}
              {formativeView ? 'Your formative result is that average divided by the module weight.' : 'Your term result combines your formative average and your comprehensive mark' + (anyIA ? ', together with your integrated mark,' : '') + ' over the module weight.'}
            </span>
          </p>
        </>
      )}
    </div>
  );
}