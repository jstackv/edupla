import { useState, useEffect, useMemo } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { Hero, StatTile, EmptyPanel, Loader, brandWith, workspaceStyle } from '../../components/common/WorkspaceUI';
import { Award, BookOpen, ClipboardCheck, TrendingUp, CheckCircle2, AlertCircle, Info, ListChecks, FileBarChart } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MY MARKS (student)
   • If the class has more than one module, the student first picks a module.
   • Two views:
       – All Formative Assessments: every formative assessment of the term.
       – <Term> Report: formative + comprehensive (+ integrated, only when
         one has been recorded) combined into the term result.
   • Layout is vertical: headline result → summary of each part → the
     individual assessments in a card grid. No formulas are shown.
   Only APPROVED marks are shown.
══════════════════════════════════════════════════════════════════════ */

const TYPE_META = {
  FA: { label: 'Formative',     plural: 'Formative assessments',    color: '#3b82f6' },
  IA: { label: 'Integrated',    plural: 'Integrated assessment',    color: '#8b5cf6' },
  CA: { label: 'Comprehensive', plural: 'Comprehensive assessment', color: '#f97316' },
};
const MODULE_COLORS = ['#ea580c', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b'];

const whole = (v) => (v == null ? '—' : String(Math.round(Math.round(Number(v) * 1e6) / 1e6))); // marks are whole numbers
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

function Bar({ pct, color }) {
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--card-border)' }}>
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(pct || 0, 100))}%`, background: color }} />
    </div>
  );
}

/* ── Module picker (only when there is more than one module) ───────────── */
function ModulePicker({ modules, selectedId, onSelect, term, view }) {
  return (
    <section aria-label="Choose a module">
      <p className="text-sm font-extrabold mb-2" style={{ color: 'var(--text-primary)' }}>Choose a module</p>
      <div role="tablist" aria-label="Module" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {modules.map((m, i) => {
          const color = MODULE_COLORS[i % MODULE_COLORS.length];
          const on = m.id === selectedId;
          const s = m.terms?.[term]?.summary || {};
          const pct = view === 'formative' ? s.fa_pct : s.result_pct;
          return (
            <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(m.id)}
              className="flex items-center gap-3 p-3 rounded-2xl text-left transition-all active:scale-[0.99]"
              style={on
                ? { background: `${color}14`, border: `2px solid ${color}` }
                : { background: 'var(--card-bg)', border: '2px solid var(--card-border)' }}>
              <span className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 text-white font-extrabold text-xs"
                style={{ background: color }}>
                {(m.code || m.name || '').slice(0, 3).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-sm leading-tight break-words" style={{ color: on ? color : 'var(--text-primary)' }}>{m.name}</span>
                {m.teacher_name && <span className="block text-xs text-muted truncate">{m.teacher_name}</span>}
              </span>
              <span className="font-display font-extrabold text-base flex-shrink-0" style={{ color: pctColor(pct, m.passing_line) }}>
                {pct == null ? '—' : `${pct}%`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ── One assessment as a small vertical card ───────────────────────────── */
function AssessmentCard({ row, line }) {
  const meta = TYPE_META[row.type] || { color: '#64748b', label: '' };
  const missing = row.marks == null;
  const c = pctColor(row.pct, line);
  return (
    <li className="flex flex-col gap-3 p-4 rounded-2xl"
      style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderTop: `4px solid ${meta.color}` }}>
      <div className="min-w-0">
        <p className="text-[11px] font-extrabold" style={{ color: meta.color }}>{meta.label}</p>
        <p className="font-bold text-sm leading-snug break-words" style={{ color: 'var(--text-primary)' }}>{row.title}</p>
      </div>

      <p className="flex items-baseline gap-1">
        <span className="font-display font-extrabold text-3xl leading-none" style={{ color: missing ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
          {whole(row.marks)}
        </span>
        <span className="text-sm text-muted font-bold">/ {row.max_marks}</span>
      </p>

      <div>
        <Bar pct={row.pct} color={c} />
        <p className="text-xs font-extrabold mt-1.5" style={{ color: c }}>{row.pct == null ? 'Not marked yet' : `${row.pct}%`}</p>
      </div>

      {row.remarks && (
        <p className="text-xs text-muted italic pt-2 break-words" style={{ borderTop: '1px dashed var(--card-border)' }}>
          “{row.remarks}”
        </p>
      )}
    </li>
  );
}

/* ── A group of assessments of one type ────────────────────────────────── */
function TypeSection({ type, rows, line, emptyNote }) {
  const meta = TYPE_META[type];
  if (rows.length === 0 && !emptyNote) return null;
  return (
    <section>
      <h4 className="flex items-center gap-2 text-sm font-extrabold mb-2.5" style={{ color: meta.color }}>
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: meta.color }} />
        {meta.plural}
        {rows.length > 0 && <span className="text-xs font-bold text-muted">({rows.length})</span>}
      </h4>
      {rows.length === 0 ? (
        <p className="text-xs text-muted px-3 py-3 rounded-xl" style={{ border: '1px dashed var(--card-border)' }}>{emptyNote}</p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {rows.map(r => <AssessmentCard key={r.id} row={r} line={line} />)}
        </ul>
      )}
    </section>
  );
}

/* ── Summary tile for one part of the result ───────────────────────────── */
function PartTile({ type, value, max }) {
  const meta = TYPE_META[type];
  const pct = value == null || !max ? null : Math.round((Number(value) / max) * 1000) / 10;
  return (
    <div className="p-4 rounded-2xl flex flex-col gap-2"
      style={{ background: `${meta.color}12`, border: `1px solid ${meta.color}33` }}>
      <p className="text-xs font-extrabold" style={{ color: meta.color }}>{meta.label}</p>
      <p className="flex items-baseline gap-1">
        <span className="font-display font-extrabold text-2xl leading-none" style={{ color: 'var(--text-primary)' }}>{whole(value)}</span>
        <span className="text-xs text-muted font-bold">/ {max}</span>
      </p>
      <Bar pct={pct} color={meta.color} />
    </div>
  );
}

/* ── The module page ───────────────────────────────────────────────────── */
function ModuleCard({ mod, term, view, color }) {
  const t = mod.terms?.[term] || { assessments: [], summary: {} };
  const sum = t.summary || {};
  const all = t.assessments || [];
  const mw = mod.total_marks;
  const line = mod.passing_line;

  const fa = all.filter(r => r.type === 'FA');
  const ia = all.filter(r => r.type === 'IA'); // only when an integrated assessment has been recorded
  const ca = all.filter(r => r.type === 'CA');
  const formativeView = view === 'formative';

  const headPct = formativeView ? sum.fa_pct : sum.result_pct;
  const headDecision = formativeView ? sum.fa_decision : sum.decision;
  const headLabel = formativeView ? 'Formative result' : `${term} result`;
  const hasAny = formativeView ? fa.length > 0 : all.length > 0;
  const hc = pctColor(headPct, line);

  return (
    <article className="rounded-3xl overflow-hidden" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
      {/* 1 · Module title */}
      <div className="relative p-4 sm:p-5" style={{ background: `linear-gradient(135deg, ${color}22, transparent 70%)` }}>
        <span aria-hidden className="absolute left-0 top-0 bottom-0 w-1.5" style={{ background: color }} />
        <div className="flex items-center gap-3.5 pl-1.5">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 text-white font-extrabold text-sm"
            style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)`, boxShadow: `0 10px 20px -10px ${color}` }}>
            {(mod.code || mod.name || '').slice(0, 3).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-extrabold text-lg sm:text-xl leading-tight break-words" style={{ color: 'var(--text-primary)' }}>{mod.name}</h3>
            <p className="text-xs text-muted mt-0.5">{[mod.code, mod.teacher_name].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-6">
        {!hasAny ? (
          <p className="text-sm text-muted text-center py-8">
            {formativeView ? `No formative marks have been published for ${term} yet.` : `No marks have been published for ${term} yet.`}
          </p>
        ) : (
          <>
            {/* 2 · Headline result */}
            <div className="p-4 sm:p-5 rounded-2xl flex flex-col items-center text-center gap-2"
              style={{ background: `${hc}14`, border: `1px solid ${hc}44` }}>
              <p className="text-xs font-extrabold text-muted">{headLabel}</p>
              <p className="font-display font-extrabold text-5xl leading-none" style={{ color: hc }}>{headPct == null ? '—' : `${headPct}%`}</p>
              <DecisionBadge decision={headDecision} />
              <p className="text-xs text-muted">Passing line {line}%</p>
            </div>

            {/* 3 · Summary of each part (term report only) */}
            {!formativeView && (
              <section>
                <h4 className="text-sm font-extrabold mb-2.5" style={{ color: 'var(--text-primary)' }}>Your marks by part</h4>
                <div className={`grid grid-cols-1 gap-3 ${ia.length ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                  <PartTile type="FA" value={sum.fa_avg} max={mw} />
                  {ia.length > 0 && <PartTile type="IA" value={sum.ia_avg} max={mw} />}
                  <PartTile type="CA" value={sum.ca} max={mw} />
                </div>
              </section>
            )}

            {formativeView && fa.length > 1 && (
              <p className="text-xs text-muted text-center -mt-2">
                Average of your {fa.length} formative assessments: <strong style={{ color: 'var(--text-primary)' }}>{whole(sum.fa_avg)} / {mw}</strong>
              </p>
            )}

            {/* 4 · Every assessment, one card each */}
            {formativeView ? (
              <TypeSection type="FA" rows={fa} line={line} />
            ) : (
              <>
                <TypeSection type="FA" rows={fa} line={line}
                  emptyNote={ca.length || ia.length ? 'No formative marks published yet.' : null} />
                <TypeSection type="IA" rows={ia} line={line} />
                <TypeSection type="CA" rows={ca} line={line}
                  emptyNote={fa.length || ia.length ? 'Comprehensive assessment not marked yet.' : null} />
              </>
            )}
          </>
        )}
      </div>
    </article>
  );
}

export default function MyMarks() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(null);        // null = the server's default (active) year
  const [term, setTerm] = useState(null);
  const [view, setView] = useState('formative'); // 'formative' | 'term'
  const [moduleId, setModuleId] = useState(null);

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

  // Selected module: the student's pick, otherwise the first one.
  const selectedIndex = Math.max(0, modules.findIndex(m => m.id === moduleId));
  const selected = modules[selectedIndex];
  const multiModule = modules.length > 1;

  // Stats describe the selected module only, so they match what is on screen.
  const stats = useMemo(() => {
    const rows = selected?.terms?.[activeTerm]?.assessments || [];
    const sum = selected?.terms?.[activeTerm]?.summary || {};
    const scoped = formativeView ? rows.filter(r => r.type === 'FA') : rows;
    return {
      total: scoped.length,
      marked: scoped.filter(r => r.marks != null).length,
      pct: formativeView ? sum.fa_pct : sum.result_pct,
    };
  }, [selected, activeTerm, formativeView]);

  // Mention "integrated" only if one has been recorded for this term in the selected module.
  const anyIA = (selected?.terms?.[activeTerm]?.assessments || []).some(r => r.type === 'IA');
  const tabs = [
    { key: 'formative', title: 'All Formative Assessments', hint: 'Every formative assessment and the mark you got in each', Icon: ListChecks },
    { key: 'term', title: `${activeTerm} Report`, hint: anyIA ? 'Formative, integrated and comprehensive together' : 'Formative and comprehensive together', Icon: FileBarChart },
  ];

  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>
      <Hero tone={tone} eyebrow="Student workspace" title="My Marks"
        subtitle={`${data?.academic_year ? `Academic year ${data.academic_year} · ` : ''}your marks, assessment by assessment`}
        trail={['Student Portal', 'My Marks']}
        actions={data?.years?.length > 1 && (
          <select value={data.academic_year || ''} onChange={e => setYear(e.target.value)}
            className="rounded-xl px-3 py-2 text-sm font-bold text-white outline-none cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)' }} aria-label="Academic year">
            {data.years.map(y => <option key={y} value={y} style={{ color: '#111' }}>{y}</option>)}
          </select>
        )}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
          <StatTile icon={BookOpen} label={multiModule ? 'Module' : `Module · ${activeTerm}`} value={loading ? '…' : (selected?.code || selected?.name || '—')} />
          <StatTile icon={ClipboardCheck} label={formativeView ? 'Formative assessments marked' : 'Assessments marked'} value={loading ? '…' : `${stats.marked} / ${stats.total}`} />
          <StatTile icon={TrendingUp} label={formativeView ? 'Formative %' : `${activeTerm} result`} value={loading ? '…' : stats.pct == null ? '—' : `${stats.pct}%`} />
        </div>
      </Hero>

      {loading ? <Loader /> : modules.length === 0 ? (
        <EmptyPanel icon={BookOpen} tone={tone} title="No modules yet" text="Your modules and marks will appear here once your class has been set up." />
      ) : (
        <>
          {/* Step 1 · module (only if the class has more than one) */}
          {multiModule && (
            <ModulePicker modules={modules} selectedId={selected.id} onSelect={setModuleId} term={activeTerm} view={view} />
          )}

          {/* Step 2 · term */}
          {data?.terms && (
            <div role="tablist" aria-label="Term" className="flex flex-wrap p-1 rounded-2xl gap-1 w-fit max-w-full"
              style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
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

          {/* Step 3 · what to see */}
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

          {/* The selected module only */}
          <ModuleCard key={selected.id} mod={selected} term={activeTerm} view={view} color={MODULE_COLORS[selectedIndex % MODULE_COLORS.length]} />

          <p className="flex items-start gap-2 text-xs text-muted">
            <Info className="w-4 h-4 flex-shrink-0 mt-px" />
            <span>Only marks your teacher has approved are shown.</span>
          </p>
        </>
      )}
    </div>
  );
}