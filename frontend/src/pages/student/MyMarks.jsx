import { useState, useEffect, useMemo } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { Hero, StatTile, EmptyPanel, Loader, brandWith, workspaceStyle } from '../../components/common/WorkspaceUI';
import { Award, BookOpen, ClipboardCheck, TrendingUp, CheckCircle2, AlertCircle, Info } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MY MARKS (student)
   The student's own APPROVED marks: for every module of their class, each
   assessment of the chosen term with its mark, plus the module's formative
   average and term result. Figures come from the same formulas as the
   teacher's Marks Report, so the two always agree.
══════════════════════════════════════════════════════════════════════ */

const TYPE_META = {
  FA: { label: 'Formative',     color: '#3b82f6' },
  IA: { label: 'Integrated',    color: '#8b5cf6' },
  CA: { label: 'Comprehensive', color: '#f97316' },
};

const MODULE_COLORS = ['#ea580c', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b'];

const fmt = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6)));   // whole-number marks
const pctColor = (p, line) => (p == null ? 'var(--text-secondary)' : p >= line ? '#10b981' : p >= line - 10 ? '#f59e0b' : '#ef4444');

function DecisionBadge({ decision }) {
  if (!decision) return null;
  const ok = decision === 'C';
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full"
      style={ok ? { background: 'rgba(16,185,129,0.14)', color: '#059669' } : { background: 'rgba(239,68,68,0.14)', color: '#dc2626' }}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      {ok ? 'Competent' : 'Not yet competent'}
    </span>
  );
}

function ModuleCard({ mod, term, color }) {
  const t = mod.terms?.[term] || { assessments: [], summary: {} };
  const sum = t.summary || {};
  const rows = t.assessments || [];
  const mw = mod.total_marks;
  const line = mod.passing_line;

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
            <p className="text-xs text-muted mt-0.5">
              {[mod.code, mod.teacher_name, `Module weight ${mw}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">{term} result</p>
            <p className="font-display font-extrabold text-2xl leading-tight" style={{ color: pctColor(sum.result_pct, line) }}>
              {sum.result_pct == null ? '—' : `${sum.result_pct}%`}
            </p>
            <div className="mt-1"><DecisionBadge decision={sum.decision} /></div>
          </div>
        </div>
      </div>

      {/* assessments */}
      <div className="px-3 sm:px-4 pb-4 pt-2">
        {rows.length === 0 ? (
          <p className="text-sm text-muted text-center py-6">No marks have been published for {term} yet.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map(r => {
              const meta = TYPE_META[r.type] || { label: r.type, color: '#64748b' };
              return (
                <li key={r.id} className="p-3 rounded-2xl" style={{ background: 'rgba(127,127,127,0.06)', border: '1px solid var(--card-border)' }}>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-lg flex-shrink-0"
                      style={{ background: `${meta.color}22`, color: meta.color }}>{meta.label}</span>
                    <p className="flex-1 min-w-0 font-bold text-sm truncate" style={{ color: 'var(--text-primary)' }}>{r.title}</p>
                    <p className="flex-shrink-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
                      <span className="font-display font-extrabold text-lg" style={{ color: 'var(--text-primary)' }}>{fmt(r.marks)}</span>
                      <span className="text-xs"> / {r.max_marks}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 mt-2">
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--card-border)' }}>
                      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(r.pct || 0, 100)}%`, background: pctColor(r.pct, line) }} />
                    </div>
                    <span className="text-[11px] font-bold w-12 text-right" style={{ color: pctColor(r.pct, line) }}>{r.pct == null ? 'No mark' : `${r.pct}%`}</span>
                  </div>
                  {r.remarks && <p className="text-xs text-muted mt-1.5 italic">“{r.remarks}”</p>}
                </li>
              );
            })}
          </ul>
        )}

        {/* module summary */}
        {rows.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {sum.fa_avg != null && <SumChip label="Formative avg" value={`${fmt(sum.fa_avg)} / ${mw}`} color={TYPE_META.FA.color} />}
            {sum.ia_avg != null && <SumChip label="Integrated" value={`${fmt(sum.ia_avg)} / ${mw}`} color={TYPE_META.IA.color} />}
            {sum.ca != null && <SumChip label="Comprehensive" value={`${fmt(sum.ca)} / ${mw}`} color={TYPE_META.CA.color} />}
            <SumChip label="Passing line" value={`${line}%`} color="#64748b" />
          </div>
        )}
      </div>
    </article>
  );
}

function SumChip({ label, value, color }) {
  return (
    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs" style={{ background: `${color}14`, border: `1px solid ${color}33` }}>
      <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <span className="font-extrabold" style={{ color }}>{value}</span>
    </span>
  );
}

export default function MyMarks() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(null);       // null = the server's default (active) year
  const [term, setTerm] = useState(null);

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

  const stats = useMemo(() => {
    const activeTerm = term || 'Term 1';
    const withMarks = modules.filter(m => m.terms?.[activeTerm]?.assessments?.length);
    const marked = withMarks.reduce((n, m) => n + m.terms[activeTerm].assessments.filter(a => a.marks != null).length, 0);
    const results = withMarks.map(m => m.terms[activeTerm].summary.result_pct).filter(p => p != null);
    return {
      modules: withMarks.length,
      marked,
      average: results.length ? Math.round(results.reduce((a, b) => a + b, 0) / results.length * 10) / 10 : null,
    };
  }, [modules, term]);

  const activeTerm = term || 'Term 1';

  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>
      <Hero tone={tone} eyebrow="Student workspace" title="My Marks"
        subtitle={`${data?.academic_year ? `Academic year ${data.academic_year} · ` : ''}your marks in every module, assessment by assessment`}
        trail={['Student Portal', 'My Marks']}
        actions={data?.years?.length > 1 && (
          <select value={data.academic_year || ''} onChange={e => { setYear(e.target.value); }}
            className="rounded-xl px-3 py-2 text-sm font-bold text-white outline-none cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)' }} aria-label="Academic year">
            {data.years.map(y => <option key={y} value={y} style={{ color: '#111' }}>{y}</option>)}
          </select>
        )}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
          <StatTile icon={BookOpen} label={`Modules with marks · ${activeTerm}`} value={loading ? '…' : stats.modules} />
          <StatTile icon={ClipboardCheck} label="Assessments marked" value={loading ? '…' : stats.marked} />
          <StatTile icon={TrendingUp} label="Average term result" value={loading ? '…' : stats.average == null ? '—' : `${stats.average}%`} />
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

      {loading ? <Loader /> : modules.length === 0 ? (
        <EmptyPanel icon={BookOpen} tone={tone} title="No modules yet" text="Your modules and marks will appear here once your class has been set up." />
      ) : (
        <>
          <div className="space-y-4">
            {modules.map((m, i) => <ModuleCard key={m.id} mod={m} term={activeTerm} color={MODULE_COLORS[i % MODULE_COLORS.length]} />)}
          </div>
          <p className="flex items-start gap-2 text-xs text-muted">
            <Info className="w-4 h-4 flex-shrink-0 mt-px" />
            <span>
              Only marks your teacher has approved are shown. Marks are whole numbers. The formative average combines all formative
              assessments — (sum of your marks × module weight) ÷ (sum of their maximums) — and the term result uses the same method as your report.
            </span>
          </p>
        </>
      )}
    </div>
  );
}
