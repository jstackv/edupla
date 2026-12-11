/**
 * Student → Assessments (online assessments shared by teachers)
 *
 * Same visual language as the student "My Marks" page: dark/light cards on the
 * page background, big numbers, a progress card + chart, and tidy rows.
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import StudentResultModal from '../../components/common/StudentResultModal';
import {
  ClipboardCheck, Clock, RotateCcw, CalendarClock, CheckCircle2, PlayCircle, Inbox, Award, Hourglass,
  Sparkles, ListChecks, BookOpen, TimerReset, Search, X, Flame, Rocket, BarChart3, ChevronRight, ChevronDown, ArrowUpDown, Info, AlertCircle,
} from 'lucide-react';
import {
  ACCENT, ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, mmStatusColor, MMSheet, MMChart, MMResultCard, MMSkel, tint, whole,
} from '../../components/common/marksTheme';

/* ── helpers ─────────────────────────────────────────────────────────── */
function fmtDate(d) {
  if (!d) return 'No expiry';
  return new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtTime(d) {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}
function daysUntil(d) {
  if (!d) return null;
  return Math.ceil((new Date(d) - new Date()) / 86400000);
}
function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(id); }, [intervalMs]);
  return now;
}
function formatRemaining(ms) {
  if (ms == null) return '';
  if (ms <= 0) return 'closed';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d} day${d > 1 ? 's' : ''} ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return m > 0 ? `${m} min ${String(sec).padStart(2, '0')} s` : `${sec} s`;
}

function statusInfo(a) {
  if (a.expired && a.best_score == null) return { key: 'expired', label: 'Expired', color: 'var(--mm-muted)' };
  if (a.in_progress_attempt_id) return { key: 'progress', label: 'In progress', color: 'var(--mm-warn)' };
  if (a.best_score != null) return { key: 'graded', label: 'Graded', color: 'var(--mm-ok)' };
  if (a.has_pending_grading) return { key: 'pending', label: 'Awaiting grading', color: 'var(--mm-warn)' };
  if (a.not_yet_available) return { key: 'scheduled', label: 'Starts soon', color: 'var(--mm-accent-text)' };
  if (!a.can_start) return { key: 'locked', label: 'No attempts left', color: 'var(--mm-muted)' };
  return { key: 'new', label: 'Not started', color: 'var(--mm-fa, #3b82f6)' };
}
function bucketOf(a) {
  const k = statusInfo(a).key;
  if (k === 'expired') return 'expired';
  if (k === 'progress' || k === 'pending') return 'progress';
  if (k === 'graded') return 'graded';
  return 'todo';
}
const MODULE_PALETTE = ['#ea580c', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#f43f5e', '#14b8a6'];
function moduleColor(name) {
  const s = name || 'Other';
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return MODULE_PALETTE[h % MODULE_PALETTE.length];
}

function Pill({ color, children, pulse }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${pulse ? 'mm-pulse' : ''}`}
      style={{ color, background: tint(14) }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'currentColor' }} />{children}
    </span>
  );
}

/* ══════════════ Instructions popup ("Ready to start") ══════════════ */
const pad2 = (n) => String(Math.max(0, n)).padStart(2, '0');

function fmtParts(d) {
  const dt = new Date(d);
  return {
    day: dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    time: dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}
function fmtRemaining(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400), h = Math.floor((total % 86400) / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  if (d) return `${d} d ${h} h ${pad2(m)} min`;
  if (h) return `${h} h ${pad2(m)} min`;
  if (m) return `${m} min ${pad2(sec)} s`;
  return `${sec} s`;
}
function fmtSpan(ms) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const parts = [];
  if (d) parts.push(`${d} day${d > 1 ? 's' : ''}`);
  if (h) parts.push(`${h} h`);
  if (m || parts.length === 0) parts.push(`${m} min`);
  return parts.join(' ');
}

/* Where "now" sits between opening and closing, with both dates spelled out. */
function WindowTimeline({ now, from, until, phase, syncing }) {
  const fromMs = from ? new Date(from).getTime() : null;
  const untilMs = until ? new Date(until).getTime() : null;
  const pct = fromMs && untilMs && untilMs > fromMs ? Math.min(100, Math.max(0, ((now - fromMs) / (untilMs - fromMs)) * 100)) : phase === 'closed' ? 100 : 0;
  const tone = phase === 'closed' ? 'var(--mm-muted)' : phase === 'open' ? 'var(--mm-ok)' : 'var(--mm-warn)';
  const phaseLabel = syncing ? 'Opening now…' : phase === 'closed' ? 'Closed' : phase === 'open' ? 'Open now — you can start' : 'Not open yet';
  const A = from ? fmtParts(from) : null;
  const B = until ? fmtParts(until) : null;
  // What the bubble under the marker says
  const bubble = phase === 'closed' ? 'Closed'
    : phase === 'before' ? (fromMs ? `Opens in ${fmtRemaining(fromMs - now)}` : '')
    : untilMs ? `${fmtRemaining(untilMs - now)} left` : '';
  const bubbleLeft = Math.min(84, Math.max(16, pct));
  const Cell = ({ title, part, align }) => (
    <div className={align === 'right' ? 'text-right' : ''}>
      <p className="text-[10px] font-extrabold uppercase tracking-wide" style={{ color: MUTED }}>{title}</p>
      {part ? (
        <>
          <p className="font-display font-extrabold text-xl leading-tight tabular-nums">{part.time}</p>
          <p className="text-xs" style={{ color: MUTED }}>{part.day}</p>
        </>
      ) : <p className="text-sm font-bold mt-1" style={{ color: MUTED }}>{title.startsWith('Available from') ? 'Already open' : 'No closing time'}</p>}
    </div>
  );
  return (
    <section className="rounded-3xl p-4 sm:p-5" style={mmCardStyle}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="font-display font-extrabold text-base">Assessment availability</h3>
          {fromMs && untilMs && <p className="text-xs mt-0.5" style={{ color: MUTED }}>Open for {fmtSpan(untilMs - fromMs)} in total</p>}
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full" style={{ color: tone, background: tint(14) }}>
          {syncing
            ? <span className="w-3 h-3 rounded-full border-2 mm-spin" style={{ borderColor: 'currentColor', borderTopColor: 'transparent' }} />
            : <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'currentColor' }} />}{phaseLabel}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Cell title="Available from" part={A} />
        <Cell title="Available until" part={B} align="right" />
      </div>
      {fromMs && untilMs && (
        <div className="mt-4">
          <div className="relative h-3 rounded-full" style={{ background: 'var(--mm-track)' }}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: phase === 'closed' ? 'var(--mm-muted)' : ACCENT_GRAD, transition: 'width 1s linear' }} />
            {phase !== 'closed' && <span className="absolute top-1/2 w-4 h-4 rounded-full -translate-y-1/2 -translate-x-1/2" style={{ left: `${pct}%`, background: '#fff', border: `3px solid ${ACCENT}` }} />}
          </div>
          <div className="relative h-8 mt-1.5 text-[11px]" style={{ color: MUTED }}>
            <span className="absolute left-0 top-0">Opens</span>
            <span className="absolute right-0 top-0">Closes</span>
            {bubble && (
              <span className="absolute top-0 -translate-x-1/2 text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap tabular-nums"
                style={{ left: `${bubbleLeft}%`, background: 'var(--mm-soft2)', border: `1px solid ${LINE}`, color: INK }}>
                {bubble}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function InstructionsModal({ assessment, onClose, onStart, starting }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const now = useNow(1000);

  const fetchInfo = useCallback(async () => {
    const { data } = await api.get(`/assessment/student/assessments/${assessment.id}/instructions`);
    return data;
  }, [assessment.id]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try { const d = await fetchInfo(); if (alive) setData(d); }
      catch (err) { toast.error(err.response?.data?.message || 'Failed to load assessment details'); onClose(); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [fetchInfo]); // eslint-disable-line

  /* Live sync: the moment the clock passes the opening (or closing) time, ask the
     server again so the button unlocks by itself — no refresh, no reopening. */
  const opensAt = data?.available_from ? new Date(data.available_from).getTime() : null;
  const closesAt = data?.expires_at ? new Date(data.expires_at).getTime() : null;
  const clientOpened = !!(data?.not_yet_available && opensAt && now >= opensAt);
  const clientClosed = !!(data && !data.expired && closesAt && now >= closesAt);
  const needsSync = clientOpened || clientClosed;

  useEffect(() => {
    if (!needsSync) { setSyncing(false); return undefined; }
    let alive = true;
    let tries = 0;
    setSyncing(true);
    const tick = async () => {
      tries += 1;
      try {
        const d = await fetchInfo();
        if (!alive) return;
        const stillWaiting = (clientOpened && d.not_yet_available) || (clientClosed && !d.expired);
        if (!stillWaiting || tries >= 40) { setData(d); setSyncing(false); return; }
      } catch { /* keep trying quietly */ }
      if (alive) setTimeout(tick, 1500);
    };
    tick();
    return () => { alive = false; };
  }, [needsSync, clientOpened, clientClosed, fetchInfo]);

  const phase = !data ? 'before' : (data.expired || (clientClosed && !syncing)) ? 'closed' : (data.not_yet_available || (clientOpened && syncing)) ? 'before' : 'open';
  const noAttempts = data && data.attempts_left <= 0 && !data.in_progress_attempt_id;
  const canStart = data && phase === 'open' && !noAttempts && !syncing;
  const durationMs = (data?.duration_minutes || 0) * 60000;
  const finishBy = durationMs ? new Date(now + durationMs) : null;

  let status = null;
  if (data) {
    if (phase === 'closed') status = { label: 'Closed', color: 'var(--mm-muted)' };
    else if (data.in_progress_attempt_id) status = { label: 'In progress', color: 'var(--mm-warn)' };
    else if (phase === 'before') status = { label: 'Starts soon', color: 'var(--mm-accent-text)' };
    else if (noAttempts) status = { label: 'No attempts left', color: 'var(--mm-muted)' };
    else status = { label: 'Ready to start', color: 'var(--mm-ok)' };
  }

  const footer = (
    <div className="flex items-center justify-end gap-2.5">
      <button type="button" onClick={onClose} className="h-12 px-5 rounded-full text-sm font-extrabold"
        style={{ background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` }}>Cancel</button>
      <button type="button" onClick={() => onStart(data?.in_progress_attempt_id)} disabled={!canStart && !(data?.in_progress_attempt_id && phase !== 'closed')}
        className="h-12 px-7 rounded-full text-sm font-extrabold text-white inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed transition hover:brightness-110"
        style={{ background: ACCENT_GRAD, boxShadow: canStart ? '0 14px 28px -14px #ea580c' : 'none' }}>
        {syncing || starting
          ? <span className="w-4 h-4 rounded-full border-2 mm-spin" style={{ borderColor: '#fff', borderTopColor: 'transparent' }} />
          : <PlayCircle className="w-5 h-5" />}
        {syncing ? 'Opening…'
          : data?.in_progress_attempt_id && phase !== 'closed' ? 'Resume Assessment'
          : phase === 'before' ? 'Not open yet'
          : phase === 'closed' ? 'Closed'
          : noAttempts ? 'No attempts left'
          : 'Start Assessment'}
      </button>
    </div>
  );

  return (
    <MMSheet title={assessment.title} subtitle={data ? `${data.module_name} · ${data.teacher_name}` : null} onClose={onClose} maxWidth="max-w-2xl" footer={footer}>
      {loading || !data ? (
        <div className="space-y-3.5" aria-busy="true" aria-label="Loading">
          <MMSkel className="h-8 w-2/3" style={{ borderRadius: 99 }} />
          <MMSkel className="h-28 w-full" style={{ borderRadius: 24 }} />
          <MMSkel className="h-44 w-full" style={{ borderRadius: 24 }} />
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Pill color={status.color}>{status.label}</Pill>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: MUTED }}>
              <RotateCcw className="w-3.5 h-3.5" /> {data.attempts_left} of {data.max_attempts} attempts left
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: MUTED }}>
              <ListChecks className="w-3.5 h-3.5" /> {data.question_count} questions · {data.total_marks} pts
            </span>
          </div>

          {/* The dates, spelled out, with progress through the open period */}
          <WindowTimeline now={now} from={data.available_from} until={data.expires_at} phase={phase} syncing={syncing} />

          {/* How long the student has once they press Start */}
          <section className="rounded-3xl p-4 sm:p-5" style={mmCardStyle}>
            <div className="flex items-start gap-3">
              <span className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--mm-soft2)', color: ACCENT }}><Clock className="w-5 h-5" /></span>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wide" style={{ color: MUTED }}>Your exam time</p>
                <p className="font-display font-extrabold text-2xl leading-tight">{fmtSpan(durationMs)}</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: MUTED }}>
                  Your own timer starts only when you press Start, and you always get the full {fmtSpan(durationMs)} — even if the availability period above ends while you are answering.
                </p>
                {phase === 'open' && finishBy && (
                  <p className="text-sm font-bold mt-2.5">
                    If you start now, you can answer until <span style={{ color: 'var(--mm-accent-text)' }}>{fmtTime(finishBy)}</span>.
                  </p>
                )}
              </div>
            </div>
          </section>

          {data.instructions ? (
            <div className="rounded-3xl p-4 text-sm flex items-start gap-2.5" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }}>
              <Info className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: ACCENT }} />
              <p style={{ color: MUTED }}>{data.instructions}</p>
            </div>
          ) : (
            <p className="flex items-start gap-2 text-xs px-1" style={{ color: MUTED }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-px" style={{ color: 'var(--mm-warn)' }} />
              It opens in full screen. Leaving the screen or switching tabs submits it automatically, and so does the timer running out.
            </p>
          )}
        </div>
      )}
    </MMSheet>
  );
}

/* ══════════════ One assessment row ══════════════ */
function AssessmentRow({ a, onOpen, onViewResult }) {
  const s = statusInfo(a);
  const mColor = moduleColor(a.module_name);
  const ctaDisabled = a.expired || (!a.can_start && !a.in_progress_attempt_id);
  const line = a.passing_line ?? 50;
  const when = a.not_yet_available && !a.expired
    ? { icon: CalendarClock, text: `Opens ${fmtDate(a.available_from)}` }
    : a.expires_at ? { icon: TimerReset, text: `${a.expired ? 'Closed' : 'Closes'} ${fmtDate(a.expires_at)}` } : null;
  const cta = a.in_progress_attempt_id ? 'Resume' : a.not_yet_available ? 'View details' : a.can_start ? 'View & Start' : a.expired ? 'Expired' : 'No attempts left';

  return (
    <li className="rounded-3xl p-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-4" style={{ ...mmCardStyle }}>
      <span className="flex items-center gap-3 min-w-0 flex-1">
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: `${mColor}22`, color: mColor }}>
          <BookOpen className="w-5 h-5" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-sm sm:text-base leading-snug">{a.title}</span>
            <Pill color={s.color} pulse={s.key === 'progress'}>{s.label}</Pill>
          </span>
          <span className="block text-[12px] mt-1" style={{ color: MUTED }}>
            {a.module_name} · {a.teacher_name} · {a.duration_minutes} min · {a.attempts_left}/{a.max_attempts} attempts left
          </span>
          {when && (
            <span className="inline-flex items-center gap-1.5 text-[12px] mt-0.5" style={{ color: MUTED }}>
              <when.icon className="w-3.5 h-3.5" /> {when.text}
            </span>
          )}
        </span>
      </span>

      {a.percentage != null && (
        <span className="flex items-center gap-3 md:w-56 flex-shrink-0">
          <span className="whitespace-nowrap">
            <span className="font-display font-extrabold text-2xl leading-none" style={{ color: mmStatusColor(a.percentage, line) }}>{whole(a.best_score)}</span>
            <span className="text-xs font-bold" style={{ color: MUTED }}> / {a.max_marks}</span>
          </span>
          <span className="relative flex-1 h-2.5 rounded-full" style={{ background: 'var(--mm-track)' }}>
            <span className="absolute left-0 top-0 bottom-0 rounded-full" style={{ width: `${Math.min(a.percentage, 100)}%`, background: mmStatusColor(a.percentage, line) }} />
            <span className="absolute -top-1 -bottom-1 w-0.5 rounded" style={{ left: `${line}%`, background: 'var(--mm-ink)', opacity: 0.55 }} />
          </span>
          <span className="text-sm font-extrabold w-11 text-right" style={{ color: mmStatusColor(a.percentage, line) }}>{a.percentage}%</span>
        </span>
      )}

      <span className="flex items-center gap-2 flex-shrink-0">
        {a.best_score != null && (
          <button type="button" onClick={() => onViewResult(a)}
            className="h-10 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
            style={{ background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` }}>
            <BarChart3 className="w-4 h-4" /> Result
          </button>
        )}
        <button type="button" onClick={() => onOpen(a)} disabled={ctaDisabled && !a.not_yet_available}
          className="h-10 px-5 rounded-full text-xs font-extrabold text-white inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition hover:brightness-110"
          style={{ background: ACCENT_GRAD, boxShadow: ctaDisabled && !a.not_yet_available ? 'none' : '0 12px 24px -14px #ea580c' }}>
          {a.in_progress_attempt_id ? <PlayCircle className="w-4 h-4" /> : a.not_yet_available ? <CalendarClock className="w-4 h-4" /> : a.can_start ? <PlayCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {cta}
        </button>
      </span>
    </li>
  );
}

/* ══════════════ "Up next" banner ══════════════ */
function Spotlight({ item, onOpen }) {
  const { a, reason } = item;
  const now = useNow(1000);
  const closesIn = reason === 'progress' || !a.expires_at ? null : new Date(a.expires_at) - now;
  const resume = reason === 'progress';
  const Chip = ({ icon: Icon, children, tone }) => (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap"
      style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: tone || MUTED }}>
      <Icon className="w-3.5 h-3.5" /> {children}
    </span>
  );
  return (
    <button type="button" onClick={() => onOpen(a)} className="w-full text-left rounded-3xl p-4 sm:p-5 flex items-center gap-4 transition hover:brightness-110"
      style={{ background: 'linear-gradient(135deg, rgba(234,88,12,0.18), rgba(234,88,12,0.06))', border: '1px solid rgba(234,88,12,0.45)' }}>
      <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}>
        {resume ? <Hourglass className="w-6 h-6" /> : <Rocket className="w-6 h-6" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wide" style={{ color: resume ? 'var(--mm-accent-text)' : 'var(--mm-ok)' }}>
          <span className="w-2 h-2 rounded-full" style={{ background: 'currentColor' }} />
          {resume ? 'In progress — continue where you left off' : 'Ready to start — open now'}
        </span>
        <span className="block font-display font-extrabold text-lg truncate mt-0.5">{a.title}</span>
        <span className="block text-xs" style={{ color: MUTED }}>{a.module_name}</span>
        <span className="flex flex-wrap gap-1.5 mt-2">
          <Chip icon={Clock}>{a.duration_minutes} min to answer once you start</Chip>
          {!resume && a.expires_at && <Chip icon={CalendarClock}>Open until {fmtDate(a.expires_at)}</Chip>}
          {!resume && closesIn != null && closesIn > 0 && (
            <Chip icon={Hourglass} tone={closesIn <= 3600000 ? 'var(--mm-bad)' : INK}>Closes in {formatRemaining(closesIn)}</Chip>
          )}
        </span>
      </span>
      <span className="hidden sm:inline-flex items-center gap-1.5 h-10 px-5 rounded-full text-xs font-extrabold text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}>
        {resume ? <><PlayCircle className="w-4 h-4" /> Resume</> : <><Rocket className="w-4 h-4" /> View &amp; Start</>}
        <ChevronRight className="w-4 h-4" />
      </span>
    </button>
  );
}

const FILTERS = [
  { key: 'all', label: 'All', icon: ListChecks },
  { key: 'todo', label: 'To do', icon: Sparkles },
  { key: 'progress', label: 'In progress', icon: Hourglass },
  { key: 'graded', label: 'Graded', icon: Award },
  { key: 'expired', label: 'Expired', icon: TimerReset },
];
const SORTS = [
  { key: 'default', label: 'By module' },
  { key: 'deadline', label: 'Deadline — soonest first' },
  { key: 'az', label: 'Title — A to Z' },
];

/* ══════════════ Page ══════════════ */
export default function StudentAssessments() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [assessments, setAssessments] = useState([]);
  const [instructionsFor, setInstructionsFor] = useState(null);
  const [resultFor, setResultFor] = useState(null);
  const [starting, setStarting] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('default');
  const [activeId, setActiveId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/assessment/student/assessments');
      setAssessments(data.assessments);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load assessments');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const handleStart = async () => {
    setStarting(true);
    try { navigate(`/student/assessments/${instructionsFor.id}/attempt`); } finally { setStarting(false); }
  };

  const spotlight = useMemo(() => {
    const inProg = assessments.find(a => a.in_progress_attempt_id);
    if (inProg) return { a: inProg, reason: 'progress' };
    const ready = assessments
      .filter(a => a.can_start && !a.expired && !a.not_yet_available)
      .sort((x, y) => (x.expires_at ? +new Date(x.expires_at) : Infinity) - (y.expires_at ? +new Date(y.expires_at) : Infinity))[0];
    if (ready) return { a: ready, reason: 'ready' };
    return null;
  }, [assessments]);

  const counts = useMemo(() => {
    const c = { all: assessments.length, todo: 0, progress: 0, graded: 0, expired: 0 };
    assessments.forEach(a => { c[bucketOf(a)] += 1; });
    return c;
  }, [assessments]);

  const hasAttempted = useMemo(
    () => assessments.some(a => (a.attempts_used || 0) > 0 || a.in_progress_attempt_id || a.best_score != null || a.has_pending_grading),
    [assessments],
  );
  const graded = useMemo(() => assessments.filter(a => a.best_score != null && a.max_marks), [assessments]);
  const avg = graded.length ? Math.round(graded.reduce((s, a) => s + (a.best_score / a.max_marks) * 100, 0) / graded.length) : null;
  const line = graded[0]?.passing_line ?? 50;
  const completion = assessments.length ? Math.round((graded.length / assessments.length) * 100) : 0;
  const chartRows = graded.map(a => ({ id: a.id, title: a.title, pct: Math.round((a.best_score / a.max_marks) * 100), marks: a.best_score, max_marks: a.max_marks }));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assessments.filter(a => {
      if (filter !== 'all' && bucketOf(a) !== filter) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || (a.module_name || '').toLowerCase().includes(q) || (a.teacher_name || '').toLowerCase().includes(q);
    });
  }, [assessments, filter, query]);

  const sorted = useMemo(() => {
    if (sort === 'deadline') return [...filtered].sort((a, b) => (a.expires_at ? +new Date(a.expires_at) : Infinity) - (b.expires_at ? +new Date(b.expires_at) : Infinity));
    if (sort === 'az') return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    return filtered;
  }, [filtered, sort]);

  const grouped = useMemo(() => {
    if (sort !== 'default') return null;
    return sorted.reduce((acc, a) => { (acc[a.module_name || 'Other'] = acc[a.module_name || 'Other'] || []).push(a); return acc; }, {});
  }, [sorted, sort]);

  const list = (items) => (
    <ul className="space-y-3">{items.map(a => <AssessmentRow key={a.id} a={a} onOpen={setInstructionsFor} onViewResult={setResultFor} />)}</ul>
  );

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{MM_THEME_CSS}</style>

      <header className="flex items-center gap-3 px-1 pt-1 mb-4">
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}><ClipboardCheck className="w-5 h-5" /></span>
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">Assessments</h1>
          <p className="text-sm" style={{ color: MUTED }}>Online assessments shared by your teachers</p>
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-32">
          <span className="w-9 h-9 rounded-full border-4 animate-spin" style={{ borderColor: LINE, borderTopColor: ACCENT }} />
        </div>
      ) : assessments.length === 0 ? (
        <div className="rounded-3xl py-20 text-center" style={mmCardStyle}>
          <Inbox className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--mm-accent-text)' }} />
          <p className="font-extrabold text-lg">Nothing here yet</p>
          <p className="text-sm mt-1" style={{ color: MUTED }}>No assessments have been shared with your class yet — check back once your teacher publishes one.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {spotlight && <Spotlight item={spotlight} onOpen={setInstructionsFor} />}

          {/* Progress + scores only appear once the student has attempted something,
              so an empty dashboard never makes it look like nothing was posted. */}
          {hasAttempted && (
            <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
              <MMResultCard label="Your average" pct={avg} line={line} decision={null} waiting={avg == null ? 'No graded assessment yet' : `Average of ${graded.length} graded assessment${graded.length === 1 ? '' : 's'}`}
                rows={[
                  { label: 'Assigned', value: assessments.length },
                  { label: 'Graded', value: `${graded.length} / ${assessments.length}` },
                  { label: 'In progress', value: counts.progress },
                  { label: 'Still to do', value: counts.todo },
                ]}
                note={`${completion}% of your assessments are graded.`} />
              <section className="rounded-3xl p-4 sm:p-5 min-w-0" style={mmCardStyle}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                  <h2 className="font-display font-extrabold text-lg">Your scores</h2>
                  <span className="text-xs" style={{ color: MUTED }}>Each point is one assessment</span>
                </div>
                {chartRows.length === 0 ? (
                  <p className="text-sm text-center py-16" style={{ color: MUTED }}>Your scores will appear here after your first graded assessment.</p>
                ) : (
                  <MMChart rows={chartRows} line={line} activeId={activeId} onActive={setActiveId} label="Your scores" />
                )}
              </section>
            </div>
          )}

          {/* Search, sort and filters — row 1: find & order, row 2: quick status filters */}
          <div className="rounded-3xl p-3 sm:p-4 space-y-3" style={mmCardStyle}>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by title, module or teacher"
                  aria-label="Search assessments"
                  className="mm-field w-full pl-11 pr-10 h-12 rounded-full text-sm"
                  style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }} />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center"
                    style={{ background: 'var(--mm-soft2)' }}>
                    <X className="w-3.5 h-3.5" style={{ color: MUTED }} />
                  </button>
                )}
              </div>
              <div className="relative sm:w-64 flex-shrink-0">
                <ArrowUpDown className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
                <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort assessments"
                  className="mm-field appearance-none w-full h-12 rounded-full pl-11 pr-10 text-sm font-bold cursor-pointer"
                  style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }}>
                  {SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
              </div>
            </div>

            <div className="flex items-center gap-3" style={{ borderTop: `1px solid ${LINE}`, paddingTop: 12 }}>
              <div role="tablist" aria-label="Filter assessments" className="mm-noscroll flex gap-2 overflow-x-auto flex-1 min-w-0 py-0.5">
                {FILTERS.map(f => {
                  const on = filter === f.key;
                  const empty = counts[f.key] === 0 && !on;
                  return (
                    <button key={f.key} type="button" role="tab" aria-selected={on} onClick={() => setFilter(f.key)}
                      className="flex-shrink-0 inline-flex items-center gap-2 px-4 h-10 rounded-full text-sm font-bold whitespace-nowrap transition-colors"
                      style={{
                        ...(on
                          ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' }
                          : { background: 'var(--mm-soft)', color: 'var(--mm-nav)', border: `1px solid ${LINE}` }),
                        opacity: empty ? 0.6 : 1,
                      }}>
                      <f.icon className="w-4 h-4" /> {f.label}
                      <span className="min-w-[1.4rem] text-center text-[11px] font-extrabold px-1.5 py-0.5 rounded-full"
                        style={{ background: on ? 'rgba(255,255,255,0.22)' : 'var(--mm-soft2)' }}>{counts[f.key]}</span>
                    </button>
                  );
                })}
              </div>
              <div className="hidden md:flex items-center gap-3 flex-shrink-0 text-xs" style={{ color: MUTED }}>
                <span>Showing <strong style={{ color: INK }}>{sorted.length}</strong> of {assessments.length}</span>
                {(query || filter !== 'all' || sort !== 'default') && (
                  <button type="button" onClick={() => { setQuery(''); setFilter('all'); setSort('default'); }}
                    className="font-extrabold px-3 h-8 rounded-full" style={{ color: 'var(--mm-accent-text)', background: 'rgba(234,88,12,0.10)' }}>
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {sorted.length === 0 ? (
            <div className="rounded-3xl py-14 text-center" style={mmCardStyle}>
              <Search className="w-8 h-8 mx-auto mb-3" style={{ color: MUTED }} />
              <p className="font-extrabold">No matches</p>
              <p className="text-sm mt-1" style={{ color: MUTED }}>Try a different search term or clear the filter.</p>
            </div>
          ) : grouped ? (
            Object.entries(grouped).map(([module, items]) => (
              <section key={module}>
                <div className="flex items-center gap-2 mb-2.5 px-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: moduleColor(module) }} />
                  <h2 className="font-display font-extrabold text-base">{module}</h2>
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full" style={{ background: 'var(--mm-soft2)', color: MUTED }}>{items.length}</span>
                </div>
                {list(items)}
              </section>
            ))
          ) : list(sorted)}
        </div>
      )}

      {instructionsFor && <InstructionsModal assessment={instructionsFor} onClose={() => setInstructionsFor(null)} onStart={handleStart} starting={starting} />}
      {resultFor && <StudentResultModal assessment={resultFor} onClose={() => setResultFor(null)} />}
    </div>
  );
}
