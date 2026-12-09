/**
 * StudentResultModal.jsx
 *
 * Student-facing result viewer, in the same visual language as the student
 * "My Marks" page: result card (big %, competent badge, bar with the pass line),
 * a smooth marks chart, and tidy rows underneath.
 *
 * If the module/type/term/year of an assessment has more than one shared
 * assessment (e.g. Formative 1 + 2) each gets a tab, plus an "Overall" tab that
 * uses the same best-score / module-weight logic as the teacher's mark sheet.
 * Only this student's own data is shown.
 *
 * API contract: GET /assessment/student/assessments/:id/result
 */
import { useState, useEffect, useMemo } from 'react';
import AttemptResponseModal from './AttemptResponseModal';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  Layers, Trophy, Lock, FileSearch, Inbox, Hourglass, CheckCircle2, AlertCircle, Info, ClipboardList,
} from 'lucide-react';
import {
  ACCENT, ACCENT_GRAD, INK, MUTED, LINE, mmCardStyle, mmStatusColor, whole, tint,
  MMSheet, MMChart, MMResultCard,
} from './marksTheme';

function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// "Formative Assessment 2" -> "FA2" — same shorthand as the teacher's Overall mark sheet.
function shorthandTitle(title) {
  if (!title) return '';
  const match = title.trim().match(/^(.*?)\s*(\d+)?$/);
  const base = (match?.[1] || title).trim();
  const num = match?.[2] || '1';
  return `${base.split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase()}${num}`;
}

const verdictOf = (p, line) => {
  if (p == null) return { label: 'Not marked', color: MUTED, Icon: Info };
  if (p >= line) return { label: `Above ${line}%`, color: 'var(--mm-ok)', Icon: CheckCircle2 };
  if (p >= line - 10) return { label: `Near ${line}%`, color: 'var(--mm-warn)', Icon: AlertCircle };
  return { label: `Below ${line}%`, color: 'var(--mm-bad)', Icon: AlertCircle };
};

/* One row = a number tile, name, big score, bar with the pass marker, verdict, optional action. */
function MarkRow({ n, title, subtitle, chips, score, max, pct, line, statusLabel, action }) {
  const v = verdictOf(pct, line);
  const missing = score == null;
  return (
    <li className="grid items-center gap-x-4 gap-y-2.5 p-3.5 rounded-2xl grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.5fr)_96px_minmax(0,1.3fr)_auto]"
      style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }}>
      <span className="flex items-center gap-3 min-w-0">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 font-display font-extrabold text-sm"
          style={{ color: ACCENT, background: tint(14), border: `1px solid ${LINE}` }}>{n}</span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 flex-wrap font-bold text-sm leading-snug" style={{ color: INK }}>{title}{chips}</span>
          <span className="block text-[11px] mt-0.5" style={{ color: MUTED }}>{subtitle}</span>
        </span>
      </span>
      <span className="text-right md:text-left whitespace-nowrap">
        {statusLabel ? (
          <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full" style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--mm-warn)' }}>{statusLabel}</span>
        ) : (
          <>
            <span className="font-display font-extrabold text-2xl leading-none" style={{ color: missing ? MUTED : v.color }}>{whole(score)}</span>
            <span className="text-xs font-bold" style={{ color: MUTED }}> / {max}</span>
          </>
        )}
      </span>
      <span className="col-span-2 md:col-span-1 flex items-center gap-3">
        <span className="relative flex-1 h-2.5 rounded-full" style={{ background: 'var(--mm-track)' }}>
          <span className="absolute left-0 top-0 bottom-0 rounded-full" style={{ width: `${Math.min(pct || 0, 100)}%`, background: v.color }} />
          <span className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.55 }} />
        </span>
        <span className="text-sm font-extrabold w-12 text-right" style={{ color: v.color }}>{pct == null ? '—' : `${pct}%`}</span>
      </span>
      <span className="col-span-2 md:col-span-1 md:justify-self-end">{action}</span>
    </li>
  );
}

function Note({ tone = 'accent', Icon, children }) {
  const c = tone === 'warn' ? ['rgba(245,158,11,0.10)', 'rgba(245,158,11,0.3)', 'var(--mm-warn)'] : ['rgba(234,88,12,0.08)', 'rgba(234,88,12,0.25)', 'var(--mm-accent-text)'];
  return (
    <div className="flex items-start gap-2.5 p-3.5 rounded-2xl text-sm" style={{ background: c[0], border: `1px solid ${c[1]}` }}>
      <Icon className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: c[2] }} />
      <p style={{ color: MUTED }}>{children}</p>
    </div>
  );
}

function AssessmentPanel({ a, onViewResponse }) {
  const line = a.passing_line ?? 50;
  const [activeId, setActiveId] = useState(null);
  const graded = useMemo(
    () => [...a.attempts].filter(x => x.status === 'graded' && x.percentage != null).sort((x, y) => x.attempt_number - y.attempt_number),
    [a.attempts],
  );
  const chartRows = graded.map(x => ({ id: x.id, title: `Attempt ${x.attempt_number}`, pct: x.percentage, marks: x.total_score, max_marks: a.max_marks }));
  const margin = a.margin_percentage;
  const marginNote = a.percentage == null ? null
    : margin >= 0
      ? `You're ${Math.abs(a.margin_marks)} pts clear of the ${line}% passing line — nice work.`
      : `${Math.abs(a.margin_marks)} more pts would put you right at the ${line}% passing line.`;

  const rows = [
    { label: 'Best score', value: a.best_score != null ? `${whole(a.best_score)} / ${a.max_marks}` : '—' },
    { label: 'Attempts used', value: `${a.attempts_used} / ${a.max_attempts}` },
    { label: 'Time limit', value: `${a.duration_minutes ?? '—'} min` },
    { label: 'Passing line', value: `${line}%` },
    ...(margin != null ? [{ label: 'Compared with the line', value: `${margin >= 0 ? '+' : ''}${margin}%` }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
        <MMResultCard label="Your result" pct={a.percentage} line={line} decision={a.decision} rows={rows} note={marginNote}
          waiting={a.status === 'needs_grading' ? 'Waiting for grading' : 'No attempt yet'} />
        <section className="rounded-3xl p-4 sm:p-5 min-w-0" style={mmCardStyle}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h3 className="font-display font-extrabold text-lg">Your attempts</h3>
            <span className="text-xs" style={{ color: MUTED }}>Each point is one attempt</span>
          </div>
          {chartRows.length === 0 ? (
            <p className="text-sm text-center py-16" style={{ color: MUTED }}>No graded attempt yet — your marks will appear here.</p>
          ) : (
            <MMChart rows={chartRows} line={line} activeId={activeId} onActive={setActiveId} label="Your attempts" />
          )}
        </section>
      </div>

      {a.status === 'needs_grading' && (
        <Note tone="warn" Icon={Hourglass}>Part of this attempt still needs manual grading from your teacher — the score above may still change.</Note>
      )}
      {!a.expired && a.attempts.length > 0 && (
        <Note Icon={Lock}>Question-by-question responses unlock once this assessment closes{a.expires_at ? ` on ${fmtDateTime(a.expires_at)}` : ''}.</Note>
      )}

      <section className="rounded-3xl p-4 sm:p-5" style={mmCardStyle}>
        <h3 className="font-display font-extrabold text-lg mb-3">Attempt history</h3>
        {a.attempts.length === 0 ? (
          <div className="text-center py-8">
            <Inbox className="w-7 h-7 mx-auto mb-2" style={{ color: MUTED }} />
            <p className="text-sm" style={{ color: MUTED }}>No attempts yet for this assessment.</p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {a.attempts.map(att => {
              const canView = a.expired && att.status !== 'in_progress';
              const pending = att.status !== 'graded';
              return (
                <MarkRow key={att.id}
                  n={`#${att.attempt_number}`}
                  title={`Attempt ${att.attempt_number}`}
                  chips={<>
                    {att.is_best && <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full" style={{ background: 'rgba(234,179,8,0.16)', color: '#eab308' }}><Trophy className="w-3 h-3" /> Best</span>}
                    {att.auto_submitted && <span className="text-[10px] font-semibold" style={{ color: MUTED }}>Auto-submitted</span>}
                  </>}
                  subtitle={att.status === 'in_progress' ? `Started ${fmtDateTime(att.started_at)}` : `Submitted ${fmtDateTime(att.submitted_at)}`}
                  score={att.total_score} max={a.max_marks} pct={pending ? null : att.percentage} line={line}
                  statusLabel={pending ? (att.needs_manual_grading ? 'Needs grading' : att.status === 'in_progress' ? 'In progress' : 'Awaiting grading') : null}
                  action={
                    <button type="button" disabled={!canView} onClick={() => canView && onViewResponse(att.id)}
                      title={canView ? 'View your questions and answers' : 'Responses unlock once this assessment closes'}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold px-3.5 h-9 rounded-full w-full md:w-auto disabled:cursor-not-allowed"
                      style={canView ? { background: ACCENT_GRAD, color: '#fff' } : { background: 'var(--mm-soft2)', color: MUTED, opacity: 0.8 }}>
                      {canView ? <FileSearch className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />} View response
                    </button>
                  } />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function OverallPanel({ data }) {
  const o = data.overall;
  const line = o.passing_line ?? 50;
  const [activeId, setActiveId] = useState(null);
  const chartRows = data.assessments.filter(a => a.percentage != null)
    .map(a => ({ id: a.assessment_id, title: shorthandTitle(a.title), pct: a.percentage, marks: a.best_score, max_marks: a.max_marks }));
  const rows = [
    { label: 'Total obtained', value: o.total_obtained != null ? `${Math.round(o.total_obtained)} / ${o.combined_max}` : '—' },
    { label: 'On module weight', value: o.marks_on_mw != null ? `${Math.round(o.marks_on_mw)} / ${o.module_weight}` : '—' },
    { label: 'Assessments', value: data.assessments.length },
    { label: 'Passing line', value: `${line}%` },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
        <MMResultCard label={`Overall — ${data.type_label}`} pct={o.percentage} line={line} decision={o.decision} rows={rows}
          note={`Your best score on each assessment is added up out of ${data.combined_max} and scaled to the module weight (${data.module_weight}) — the same way your teacher's mark sheet does it.`} />
        <section className="rounded-3xl p-4 sm:p-5 min-w-0" style={mmCardStyle}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h3 className="font-display font-extrabold text-lg">{data.type_label} marks</h3>
            <span className="text-xs" style={{ color: MUTED }}>Each point is one assessment</span>
          </div>
          {chartRows.length === 0 ? (
            <p className="text-sm text-center py-16" style={{ color: MUTED }}>No marks yet.</p>
          ) : (
            <MMChart rows={chartRows} line={line} activeId={activeId} onActive={setActiveId} label="Your marks per assessment" />
          )}
        </section>
      </div>

      <section className="rounded-3xl p-4 sm:p-5" style={mmCardStyle}>
        <h3 className="font-display font-extrabold text-lg mb-3">Per-assessment breakdown</h3>
        <ul className="space-y-2.5">
          {data.assessments.map((a, i) => (
            <MarkRow key={a.assessment_id} n={String(i + 1).padStart(2, '0')} title={a.title}
              subtitle={a.decision ? (a.decision === 'C' ? 'Competent' : 'Not yet competent') : 'Not marked'}
              score={a.best_score} max={a.max_marks} pct={a.percentage} line={a.passing_line ?? line} />
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function StudentResultModal({ assessment, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState(String(assessment.id));
  const [viewingAttemptId, setViewingAttemptId] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get(`/assessment/student/assessments/${assessment.id}/result`);
        if (!alive) return;
        setData(data);
        setActiveTab(String(data.anchor_assessment_id));
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load your result');
        onClose();
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessment.id]);

  const tabs = useMemo(() => {
    if (!data) return [];
    const t = data.assessments.map(a => ({ key: String(a.assessment_id), label: a.title, Icon: ClipboardList }));
    return data.assessments.length > 1 ? [...t, { key: 'overall', label: 'Overall', Icon: Layers }] : t;
  }, [data]);

  const activeAssessment = data?.assessments.find(a => String(a.assessment_id) === activeTab);
  const subtitle = data ? [data.course?.name, data.teachers?.length ? data.teachers.join(', ') : activeAssessment?.teacher_name, data.academic_year].filter(Boolean).join(' · ') : null;

  return (
    <>
      <MMSheet
        title={loading || !data ? assessment.title : `Your result — ${data.type_label}`}
        subtitle={subtitle}
        onClose={onClose}
        hidden={!!viewingAttemptId}
      >
        {loading || !data ? (
          <div className="flex items-center justify-center py-24">
            <span className="w-9 h-9 rounded-full border-4 animate-spin" style={{ borderColor: LINE, borderTopColor: ACCENT }} />
          </div>
        ) : (
          <div className="space-y-4">
            {tabs.length > 1 && (
              <div role="tablist" className="flex flex-wrap gap-2">
                {tabs.map(({ key, label, Icon }) => {
                  const on = activeTab === key;
                  return (
                    <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setActiveTab(key)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-colors"
                      style={on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'var(--mm-soft)', color: 'var(--mm-nav, #52525b)', border: `1px solid ${LINE}` }}>
                      <Icon className="w-4 h-4" /> {label}
                    </button>
                  );
                })}
              </div>
            )}
            {activeTab === 'overall'
              ? <OverallPanel data={data} />
              : activeAssessment ? <AssessmentPanel key={activeAssessment.assessment_id} a={activeAssessment} onViewResponse={setViewingAttemptId} /> : null}
          </div>
        )}
      </MMSheet>

      {/* Sibling (not child) so hiding the results sheet doesn't hide this one. */}
      {viewingAttemptId && (
        <AttemptResponseModal attemptId={viewingAttemptId} onClose={() => setViewingAttemptId(null)} />
      )}
    </>
  );
}
