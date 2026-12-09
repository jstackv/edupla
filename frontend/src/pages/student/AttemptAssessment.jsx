/**
 * AttemptAssessment.jsx
 *
 * Full-screen online assessment attempt.
 *  - Opens in the browser's full-screen mode.
 *  - Leaving the exam screen (tab switch, minimizing, exiting full screen,
 *    or the window losing focus) auto-submits the attempt.
 *  - Auto-submits when the timer reaches zero.
 *  - Questions are shown in the order the server already shuffled them in;
 *    answers autosave as the student works.
 *
 * API contract:
 *   POST /assessment/student/assessments/:id/start        -> attempt payload
 *   GET  /assessment/student/attempts/:attemptId           -> resume / poll
 *   POST /assessment/student/attempts/:attemptId/answer    -> autosave one answer
 *   POST /assessment/student/attempts/:attemptId/submit    -> final submit
 *   POST /assessment/student/attempts/:attemptId/auto-submit -> forced submit
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  Loader2, Clock, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight,
  Send, ShieldAlert, Award, Hourglass, Scale, Target, Sparkles, AlertCircle, BookOpen, ListChecks, Info,
} from 'lucide-react';
import {
  ACCENT, ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, mmStatusColor,
} from '../../components/common/marksTheme';

/* Countdown that follows the SERVER's clock.
 *
 * The time left is never worked out from the student's own device clock (which can be minutes or even
 * hours wrong — that made the timer show a different number of minutes than the teacher set, or "Time's
 * up" straight away). Instead the server says how many ms are left (`remaining_ms`) and we count down
 * from that using the browser's monotonic timer, which ignores clock changes. Every 20 s we ask the
 * server again, so the display can never drift far from the real deadline. */
function useServerCountdown(attempt, { onExpire, onSync, isEnded }) {
  const [remaining, setRemaining] = useState(null);
  const anchorRef = useRef(null);      // { base, t0 } → left = base − (performance.now() − t0)
  const expiredRef = useRef(false);
  const cbRef = useRef({});
  cbRef.current = { onExpire, onSync, isEnded };   // always the latest callbacks (and their latest answers)

  useEffect(() => {
    if (!attempt) return undefined;
    const anchor = (ms) => { anchorRef.current = { base: Math.max(0, ms), t0: performance.now() }; };
    anchor(
      attempt.remaining_ms != null
        ? attempt.remaining_ms
        : new Date(attempt.due_at).getTime() - (attempt.server_now ? new Date(attempt.server_now).getTime() : Date.now()),
    );
    expiredRef.current = false;

    const tick = () => {
      const { base, t0 } = anchorRef.current;
      const left = Math.max(0, base - (performance.now() - t0));
      setRemaining(left);
      if (left <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        cbRef.current.onExpire?.();
        // If submitting failed (e.g. a network blip) try again in a few seconds.
        setTimeout(() => { if (!cbRef.current.isEnded?.()) expiredRef.current = false; }, 3000);
      }
    };
    tick();
    const iv = setInterval(tick, 500);

    const syncIv = setInterval(async () => {
      try {
        const { data } = await api.get(`/assessment/student/attempts/${attempt.attempt_id}`);
        if (data.ended) cbRef.current.onSync?.(data);
        else if (data.remaining_ms != null) anchor(data.remaining_ms);
      } catch { /* offline for a moment — keep counting from the last known value */ }
    }, 20000);

    return () => { clearInterval(iv); clearInterval(syncIv); };
  }, [attempt?.attempt_id]); // eslint-disable-line react-hooks/exhaustive-deps

  return remaining;
}

function fmtRemaining(ms) {
  if (ms == null) return '--:--';
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Three distinct looks for the post-attempt screen, so a self-submit reads
// as a calm success, running out the clock reads as a neutral heads-up,
// and leaving the exam screen reads as the integrity notice it is —
// nobody should mistake one for the other at a glance.
const OUTCOME_THEMES = {
  submitted: {
    accent: '#10b981',
    icon: CheckCircle2,
    title: 'Nice work — submitted!',
    subtitle: "Your answers are safely in. Here's how it went.",
    how: 'Submitted by you',
  },
  left_screen: {
    accent: '#ef4444',
    icon: ShieldAlert,
    title: 'Submitted automatically',
    subtitle: 'You left the assessment screen, so it was submitted right away to keep things fair.',
    how: 'Automatically — you left the exam screen',
  },
  timeout: {
    accent: '#f59e0b',
    icon: Hourglass,
    title: "Time's up!",
    subtitle: 'The clock ran out, so we went ahead and submitted what you had.',
    how: 'Automatically — your time ran out',
  },
};

/* Circular percentage gauge for the result hero — sweeps in on mount and
   throws a brief sparkle for a genuinely strong, competent result. */
function ResultGauge({ pct, accent, size = 116 }) {
  const [filled, setFilled] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFilled(true), 200); return () => clearTimeout(t); }, []);
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const showPct = pct != null;
  return (
    <span className="aar-gauge relative inline-flex flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card-border)" strokeWidth={stroke} />
        {showPct && (
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={accent} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={filled ? c - (Math.min(pct, 100) / 100) * c : c}
            style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.16,1,0.3,1)', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
          />
        )}
        <text x="50%" y="48%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.26} fontWeight="800" fill={showPct ? accent : 'var(--text-secondary)'} style={{ fontVariantNumeric: 'tabular-nums' }}>
          {showPct ? Math.round(pct) : '—'}
        </text>
        {showPct && (
          <text x="50%" y="68%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.115} fontWeight="700" fill="var(--text-secondary)">%</text>
        )}
      </svg>
    </span>
  );
}

function Confetti({ accent }) {
  const colors = [accent, '#f59e0b', '#c2410c', '#ec4899', '#eab308'];
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
      {Array.from({ length: 14 }).map((_, i) => (
        <span
          key={i}
          className="srm-confetti-piece"
          style={{
            '--srm-rot': `${180 + Math.random() * 180}deg`,
            left: `${8 + Math.random() * 84}%`,
            background: colors[i % colors.length],
            animationDelay: `${Math.random() * 0.4}s`,
          }}
        />
      ))}
    </span>
  );
}

export default function AttemptAssessment() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(null); // { attempt_id, questions, due_at, ... }
  const [answers, setAnswers] = useState({});   // question_id -> value
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState(null);   // set once ended
  const [submitting, setSubmitting] = useState(false);

  const endedRef = useRef(false); // guards against double auto-submit

  /* ── Start / resume the attempt ── */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.post(`/assessment/student/assessments/${id}/start`);
        if (!alive) return;
        setAttempt(data);
        const initial = {};
        data.questions.forEach(q => { initial[q.id] = q.saved_answer; });
        setAnswers(initial);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Could not start this assessment');
        navigate('/student/assessments');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /* ── Full screen on load, cleanup on unmount ── */
  useEffect(() => {
    const goFullscreen = async () => {
      try { await document.documentElement.requestFullscreen?.(); } catch { /* ignore — some browsers need a user gesture */ }
    };
    goFullscreen();
    return () => {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const finishAttempt = useCallback(async (reason) => {
    if (!attempt || endedRef.current) return;
    endedRef.current = true;
    setSubmitting(true);
    try {
      const payload = { answers: Object.entries(answers).map(([question_id, answer]) => ({ question_id, answer })) };
      const endpoint = reason
        ? `/assessment/student/attempts/${attempt.attempt_id}/auto-submit`
        : `/assessment/student/attempts/${attempt.attempt_id}/submit`;
      const { data } = await api.post(endpoint, reason ? { ...payload, reason } : payload);
      setResult({ ...data, autoSubmitted: !!reason, reason });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit');
      endedRef.current = false;
    } finally {
      setSubmitting(false);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  }, [attempt, answers]);

  /* ── Timer ── */
  const remaining = useServerCountdown(attempt, {
    onExpire: () => finishAttempt('timeout'),
    isEnded: () => endedRef.current,
    // The server says the attempt is already over (deadline passed / submitted elsewhere).
    onSync: (data) => {
      if (endedRef.current) return;
      endedRef.current = true;
      setResult({ ...data, autoSubmitted: !!data.auto_submitted, reason: data.auto_submitted ? 'timeout' : null });
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    },
  });

  /* ── Anti-cheat: leaving the exam screen auto-submits ── */
  useEffect(() => {
    if (!attempt) return;
    const handleLeave = () => { if (!endedRef.current) finishAttempt('left_screen'); };
    const onVisibility = () => { if (document.hidden) handleLeave(); };
    const onFullscreenChange = () => { if (!document.fullscreenElement) handleLeave(); };
    const onBlur = () => handleLeave();

    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('blur', onBlur);
    };
  }, [attempt, finishAttempt]);

  const saveAnswer = async (questionId, value) => {
    setAnswers(a => ({ ...a, [questionId]: value }));
    try {
      await api.post(`/assessment/student/attempts/${attempt.attempt_id}/answer`, { question_id: questionId, answer: value });
    } catch { /* best-effort autosave; final submit also flushes every answer */ }
  };

  if (loading) {
    return (
      <div className="mm-root fixed inset-0 flex items-center justify-center" style={{ background: 'var(--mm-page)', zIndex: 9999 }}>
        <style>{MM_THEME_CSS}</style>
        <span className="w-9 h-9 rounded-full border-4 animate-spin" style={{ borderColor: LINE, borderTopColor: ACCENT }} />
      </div>
    );
  }

  /* ══════════════ RESULT — same look as the student "My Marks" page ══════════════ */
  if (result) {
    const outcomeKey = !result.autoSubmitted ? 'submitted' : (result.reason === 'left_screen' ? 'left_screen' : 'timeout');
    const theme = OUTCOME_THEMES[outcomeKey];
    const Icon = theme.icon;
    const hasScore = result.total_score != null;
    const line = result.passing_line ?? 50;
    const pct = result.percentage;
    const ok = result.decision === 'C';
    const mainColor = hasScore ? mmStatusColor(pct, line) : MUTED;
    const celebrate = outcomeKey === 'submitted' && ok;
    const pointsNeeded = hasScore && result.decision === 'NYC'
      ? Math.max(0, Math.ceil((line / 100) * result.max_marks - result.total_score)) : 0;

    const rows = [
      hasScore && { label: 'Your score', value: `${result.total_score} / ${result.max_marks} pts` },
      hasScore && result.marks_on_mw != null && { label: 'On module weight', value: `${result.marks_on_mw} / ${result.module_weight}` },
      { label: 'Passing line', value: `${line}%` },
      { label: 'How it was submitted', value: theme.how },
    ].filter(Boolean);

    return (
      <div className="mm-root fixed inset-0 overflow-y-auto" style={{ background: 'var(--mm-page)', color: INK, zIndex: 9999 }}>
        <style>{MM_THEME_CSS}</style>
        <div className="max-w-5xl mx-auto p-4 sm:p-8">
          {/* Title block */}
          <div className="mm-rise flex items-start gap-4 mb-5">
            <span className="relative w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 text-white" style={{ background: ACCENT_GRAD }}>
              <Icon className="w-7 h-7" />
              {celebrate && <Confetti accent={theme.accent} />}
            </span>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-2xl sm:text-4xl leading-tight">{theme.title}</h1>
              <p className="text-sm mt-1" style={{ color: MUTED }}>{theme.subtitle}</p>
              <p className="text-xs mt-1.5 font-semibold" style={{ color: 'var(--mm-accent-text)' }}>
                {attempt?.assessment_title}{attempt?.module_name ? ` · ${attempt.module_name}` : ''}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            {/* ── Result card (same anatomy as My Marks → "Term 1 result") ── */}
            <section className="mm-rise rounded-3xl p-6" style={{ ...mmCardStyle, animationDelay: '0.05s' }}>
              <p className="font-semibold" style={{ color: MUTED }}>Your result</p>
              <p className="font-display font-extrabold leading-none mt-2" style={{ fontSize: 'clamp(48px, 9vw, 68px)', color: mainColor }}>
                {hasScore && pct != null ? `${pct}%` : '—'}
              </p>

              {result.decision ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full mt-4"
                  style={ok ? { background: 'rgba(16,185,129,0.14)', color: 'var(--mm-ok)' } : { background: 'rgba(239,68,68,0.14)', color: 'var(--mm-bad)' }}>
                  {ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                  {ok ? 'Competent' : 'Not yet competent'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full mt-4" style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--mm-warn)' }}>
                  <Hourglass className="w-4 h-4" /> Awaiting grading
                </span>
              )}

              {hasScore && (
                <div className="mt-5">
                  <div className="relative h-3 rounded-full" style={{ background: 'var(--mm-track)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct || 0)}%`, background: ACCENT_GRAD, transition: 'width 1s cubic-bezier(0.16,1,0.3,1)' }} />
                    <span className="absolute -top-1 w-0.5 h-5 rounded" style={{ left: `${line}%`, background: MUTED }} />
                  </div>
                  <div className="flex justify-between text-xs mt-1.5" style={{ color: MUTED }}>
                    <span>0%</span><span>Pass {line}%</span>
                  </div>
                </div>
              )}

              <dl className="mt-5">
                {rows.map(r => (
                  <div key={r.label} className="flex items-start justify-between gap-4 py-3" style={{ borderTop: `1px solid ${LINE}` }}>
                    <dt style={{ color: MUTED }}>{r.label}</dt>
                    <dd className="font-extrabold text-right">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* ── What it means ── */}
            <section className="mm-rise rounded-3xl p-6 flex flex-col" style={{ ...mmCardStyle, animationDelay: '0.12s' }}>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-display font-extrabold text-xl">How you did</h2>
                <span className="text-xs" style={{ color: MUTED }}>{attempt?.questions?.length || 0} questions</span>
              </div>

              {hasScore ? (
                <div className="flex flex-col sm:flex-row items-center gap-6 flex-1">
                  <ResultGauge pct={pct} accent={ok ? '#10b981' : (pct >= line - 10 ? '#f59e0b' : '#ef4444')} size={150} />
                  <div className="space-y-3 text-sm" style={{ color: MUTED }}>
                    {ok ? (
                      <p><strong style={{ color: INK }}>Well done — you reached the passing line.</strong> You scored {pct}% and the line for this module is {line}%.</p>
                    ) : (
                      <p><strong style={{ color: INK }}>You are not there yet.</strong> You scored {pct}% and the passing line for this module is {line}%
                        {pointsNeeded > 0 ? <> — about <strong style={{ color: INK }}>{pointsNeeded} more point{pointsNeeded === 1 ? '' : 's'}</strong> would have been enough</> : null}.</p>
                    )}
                    <p className="flex items-start gap-2"><Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      This mark is saved automatically. You can find it later under <strong style={{ color: INK }}>My Marks</strong> once your teacher has approved it.</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 p-4 rounded-2xl flex-1" style={{ background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.3)' }}>
                  <Hourglass className="aar-hourglass-spin w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'var(--mm-warn)' }} />
                  <p className="text-sm" style={{ color: MUTED }}>
                    Some open questions need to be graded by your teacher before your final score is ready. You'll see it here and in <strong style={{ color: INK }}>My Marks</strong> once grading is done.
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <button onClick={() => navigate('/student/assessments')}
                  className="flex-1 h-12 rounded-full text-sm font-extrabold text-white flex items-center justify-center gap-2 hover:brightness-110 transition"
                  style={{ background: ACCENT_GRAD, boxShadow: '0 14px 28px -14px rgba(234,88,12,0.7)' }}>
                  <Sparkles className="w-4 h-4" /> Back to Assessments
                </button>
                <button onClick={() => navigate('/student/my-marks')}
                  className="flex-1 h-12 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 transition hover:brightness-110"
                  style={{ background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` }}>
                  <Award className="w-4 h-4" /> Open My Marks
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  if (!attempt) return null;

  /* ══════════════ ATTEMPT — same card language as My Marks ══════════════ */
  const total = attempt.questions.length;
  const q = attempt.questions[current];
  const isAnswered = (qq) => {
    const v = answers[qq.id];
    if (v == null || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.values(v).some(x => x);
    return true;
  };
  const answeredCount = attempt.questions.filter(isAnswered).length;
  const isLow = remaining != null && remaining < 60000;
  const totalMs = (attempt.duration_minutes || 0) * 60000;
  const timePct = totalMs && remaining != null ? Math.min(100, Math.max(0, (remaining / totalMs) * 100)) : null;
  const fieldStyle = { background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK };
  const optStyle = (on) => ({
    background: on ? 'rgba(234,88,12,0.10)' : 'var(--mm-soft)',
    border: `1.5px solid ${on ? 'rgba(234,88,12,0.65)' : LINE}`,
    color: INK,
    boxShadow: on ? '0 10px 24px -16px rgba(234,88,12,0.7)' : 'none',
  });
  const badge = (on) => ({ background: on ? ACCENT_GRAD : 'var(--mm-soft2)', color: on ? '#fff' : MUTED });

  return (
    <div className="mm-root fixed inset-0 overflow-y-auto" style={{ background: 'var(--mm-page)', color: INK, zIndex: 9999 }}>
      <style>{MM_THEME_CSS}</style>
      <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4">

        {/* ── Header: title + the exam timer ── */}
        <header className="rounded-3xl p-4 sm:p-5 flex flex-wrap items-center gap-4 justify-between" style={mmCardStyle}>
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}><BookOpen className="w-5 h-5" /></span>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-lg sm:text-xl truncate">{attempt.assessment_title}</h1>
              <p className="text-xs sm:text-sm truncate" style={{ color: MUTED }}>
                {attempt.module_name} · {total} questions{attempt.duration_minutes ? ` · ${attempt.duration_minutes} min to complete` : ''}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: MUTED }}>
              <span>Time left to finish</span>
              <span style={{ color: isLow ? 'var(--mm-bad)' : MUTED }}>{isLow ? 'Hurry!' : ''}</span>
            </div>
            <div className={`flex items-center gap-2 font-mono font-extrabold text-3xl leading-none ${isLow ? 'mm-pulse' : ''}`} style={{ color: isLow ? 'var(--mm-bad)' : INK }}>
              <Clock className="w-6 h-6" style={{ color: isLow ? 'var(--mm-bad)' : ACCENT }} /> {fmtRemaining(remaining)}
            </div>
            {timePct != null && (
              <div className="h-1.5 rounded-full mt-2.5" style={{ background: 'var(--mm-track)' }}>
                <div className="h-full rounded-full" style={{ width: `${timePct}%`, background: isLow ? 'var(--mm-bad)' : ACCENT_GRAD, transition: 'width .5s linear' }} />
              </div>
            )}
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] items-start">
          {/* ── Question navigator ── */}
          <aside className="rounded-3xl p-4 lg:sticky lg:top-4" style={mmCardStyle} aria-label="Questions">
            <div className="flex items-center gap-2 mb-1">
              <ListChecks className="w-4 h-4" style={{ color: ACCENT }} />
              <span className="font-display font-extrabold">Questions</span>
              <span className="ml-auto text-xs font-bold" style={{ color: MUTED }}>{answeredCount} / {total}</span>
            </div>
            <div className="h-1.5 rounded-full mb-3" style={{ background: 'var(--mm-track)' }}>
              <div className="h-full rounded-full" style={{ width: `${(answeredCount / total) * 100}%`, background: ACCENT_GRAD, transition: 'width .3s' }} />
            </div>
            <div className="grid grid-cols-8 sm:grid-cols-10 lg:grid-cols-5 gap-1.5">
              {attempt.questions.map((qq, i) => {
                const done = isAnswered(qq);
                const on = i === current;
                return (
                  <button key={qq.id} onClick={() => setCurrent(i)} aria-label={`Question ${i + 1}${done ? ' answered' : ''}`}
                    className="h-9 rounded-xl text-xs font-extrabold transition hover:scale-105"
                    style={{
                      background: on ? ACCENT_GRAD : done ? 'rgba(16,185,129,0.16)' : 'var(--mm-soft2)',
                      color: on ? '#fff' : done ? 'var(--mm-ok)' : MUTED,
                      boxShadow: on ? '0 8px 18px -8px rgba(234,88,12,0.8)' : 'none',
                    }}>{i + 1}</button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[11px]" style={{ color: MUTED }}>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded" style={{ background: ACCENT }} /> Current</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded" style={{ background: 'var(--mm-ok)' }} /> Answered</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded" style={{ background: 'var(--mm-track)', border: `1px solid ${LINE}` }} /> Not yet</span>
            </div>
          </aside>

          {/* ── Question card ── */}
          <section className="rounded-3xl p-5 sm:p-7" style={mmCardStyle}>
            <div key={q.id} className="mm-rise">
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mm-accent-text)' }}>Question {current + 1} of {total}</span>
                <span className="text-xs font-extrabold px-3 py-1 rounded-full" style={{ background: 'var(--mm-soft2)', color: MUTED }}>{q.marks} pt{q.marks === 1 ? '' : 's'}</span>
              </div>
              <h2 className="font-display font-bold text-lg sm:text-2xl leading-snug mb-6">{q.question_text}</h2>

              {q.type === 'mcq' && (
                <div className="space-y-2.5">
                  {q.options.map(opt => {
                    const selected = Array.isArray(answers[q.id]) && answers[q.id].includes(opt.key);
                    return (
                      <button key={opt.key}
                        onClick={() => {
                          const cur = Array.isArray(answers[q.id]) ? answers[q.id] : [];
                          saveAnswer(q.id, selected ? cur.filter(k => k !== opt.key) : [...cur, opt.key]);
                        }}
                        className="mm-opt w-full text-left px-4 py-3.5 rounded-2xl flex items-center gap-3" style={optStyle(selected)}>
                        <span className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold flex-shrink-0" style={badge(selected)}>{opt.key}</span>
                        <span className="text-sm sm:text-base">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {q.type === 'true_false' && (
                <div className="grid grid-cols-2 gap-3">
                  {['true', 'false'].map(v => (
                    <button key={v} onClick={() => saveAnswer(q.id, v)}
                      className="mm-opt py-5 rounded-2xl font-extrabold capitalize text-base" style={optStyle(answers[q.id] === v)}>
                      {v}
                    </button>
                  ))}
                </div>
              )}

              {q.type === 'fill_gap' && (
                <input
                  value={answers[q.id] || ''}
                  onChange={e => setAnswers(a => ({ ...a, [q.id]: e.target.value }))}
                  onBlur={e => saveAnswer(q.id, e.target.value)}
                  placeholder="Type your answer…"
                  className="mm-field w-full px-4 py-3.5 rounded-2xl text-base" style={fieldStyle}
                />
              )}

              {q.type === 'matching' && (
                <div className="space-y-3">
                  {q.left_items.map(left => (
                    <div key={left} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 rounded-2xl" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }}>
                      <span className="flex-1 text-sm font-semibold">{left}</span>
                      <span className="hidden sm:inline" style={{ color: MUTED }}>→</span>
                      <select
                        value={(answers[q.id] || {})[left] || ''}
                        onChange={e => saveAnswer(q.id, { ...(answers[q.id] || {}), [left]: e.target.value })}
                        className="mm-field flex-1 px-3 py-2.5 rounded-xl text-sm" style={fieldStyle}
                      >
                        <option value="">Select match…</option>
                        {q.right_options.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {q.type === 'open' && (
                <textarea
                  value={answers[q.id] || ''}
                  onChange={e => setAnswers(a => ({ ...a, [q.id]: e.target.value }))}
                  onBlur={e => saveAnswer(q.id, e.target.value)}
                  rows={7}
                  placeholder="Write your answer…"
                  className="mm-field w-full px-4 py-3.5 rounded-2xl text-base" style={fieldStyle}
                />
              )}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between gap-3 mt-8 pt-5" style={{ borderTop: `1px solid ${LINE}` }}>
              <button onClick={() => setCurrent(c => Math.max(0, c - 1))} disabled={current === 0}
                className="h-11 px-5 rounded-full text-sm font-extrabold flex items-center gap-1.5 disabled:opacity-40 transition hover:brightness-110"
                style={{ background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` }}>
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>

              {current < total - 1 ? (
                <button onClick={() => setCurrent(c => Math.min(total - 1, c + 1))}
                  className="h-11 px-6 rounded-full text-sm font-extrabold text-white flex items-center gap-1.5 transition hover:brightness-110"
                  style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px rgba(234,88,12,0.8)' }}>
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button onClick={() => finishAttempt(null)} disabled={submitting}
                  className="h-11 px-6 rounded-full text-sm font-extrabold text-white flex items-center gap-2 transition hover:brightness-110 disabled:opacity-60"
                  style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px rgba(234,88,12,0.8)' }}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Submit Assessment
                </button>
              )}
            </div>
            {current === total - 1 && answeredCount < total && (
              <p className="text-xs mt-3 text-right" style={{ color: 'var(--mm-warn)' }}>
                {total - answeredCount} question{total - answeredCount === 1 ? '' : 's'} still unanswered.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
