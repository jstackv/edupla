import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import StudentResultModal from '../../components/common/StudentResultModal';
import {
  ClipboardCheck, Clock, RotateCcw, CalendarClock, AlertTriangle,
  CheckCircle2, PlayCircle, Loader2, Inbox, Award, Hourglass,
  Sparkles, ListChecks, BookOpen, TimerReset, Search, X,
  LayoutGrid, Rows3, ArrowUpDown, Flame, Target,
  ChevronRight, Zap, Rocket, BarChart3, Info,
} from 'lucide-react';

function fmtDate(d) {
  if (!d) return 'No expiry';
  return new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtTime(d) {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function daysUntil(d) {
  if (!d) return null;
  const diff = Math.ceil((new Date(d) - new Date()) / (1000 * 60 * 60 * 24));
  return diff;
}

/* Same score-color language used on the student Dashboard, so a "good"
   score reads the same shade of green everywhere in the app. */
function scoreColor(pct) {
  if (pct >= 80) return '#10b981';
  if (pct >= 60) return '#c2410c';
  if (pct >= 40) return '#f59e0b';
  return '#ef4444';
}

function statusInfo(a) {
  if (a.expired && a.best_score == null) return { key: 'expired', label: 'Expired', color: '#9ca3af', bg: 'rgba(156,163,175,0.15)' };
  if (a.in_progress_attempt_id) return { key: 'progress', label: 'In progress', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' };
  if (a.best_score != null) return { key: 'graded', label: 'Graded', color: '#10b981', bg: 'rgba(16,185,129,0.14)' };
  if (a.has_pending_grading) return { key: 'pending', label: 'Awaiting grading', color: '#c2410c', bg: 'rgba(194, 65, 12,0.14)' };
  if (a.not_yet_available) return { key: 'scheduled', label: 'Starts soon', color: '#c2410c', bg: 'rgba(194, 65, 12,0.14)' };
  if (!a.can_start) return { key: 'locked', label: 'No attempts left', color: '#9ca3af', bg: 'rgba(156,163,175,0.15)' };
  return { key: 'new', label: 'Not started', color: '#3b82f6', bg: 'rgba(59,130,246,0.14)' };
}

/* Bucket used by the filter chips — collapses the many fine-grained
   statuses above into the four groups a student actually thinks in. */
function bucketOf(a) {
  const s = statusInfo(a);
  if (s.key === 'expired') return 'expired';
  if (s.key === 'progress' || s.key === 'pending') return 'progress';
  if (s.key === 'graded') return 'graded';
  return 'todo';
}

/* Deterministic accent color per module name, so the same module always
   reads the same hue across the page (card rail, chips, group heading). */
const MODULE_PALETTE = ['#c2410c', '#c2410c', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#f43f5e', '#14b8a6'];
function moduleColor(name) {
  const s = name || 'Other';
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return MODULE_PALETTE[hash % MODULE_PALETTE.length];
}

/* ── Animated counter — same easing/curve used on the admin Dashboard ── */
function useCountUp(target, trigger, duration = 1100) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!trigger) { setVal(0); return; }
    const num = Number(target) || 0;
    let start = null;
    let raf;
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(ease * num));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, trigger]); // eslint-disable-line
  return val;
}

/* Ticking countdown — only mounted once (in the spotlight banner), so a
   1s interval here is cheap. */
function useCountdown(target) {
  const [remaining, setRemaining] = useState(() => (target ? new Date(target) - Date.now() : null));
  useEffect(() => {
    if (!target) return;
    const tick = () => setRemaining(new Date(target) - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);
  return remaining;
}

function formatRemaining(ms) {
  if (ms == null) return '';
  if (ms <= 0) return "Time's up";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  return `${m}m ${sec}s`;
}

/* Subtle mouse-tracked 3D tilt, applied via direct DOM writes (no React
   state) so it stays smooth. No-ops for users who prefer reduced motion. */
const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
  : false;
function useTilt() {
  const onMove = useCallback((e) => {
    if (prefersReducedMotion) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const rotY = (x - 0.5) * 7;
    const rotX = (0.5 - y) * 7;
    el.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-4px)`;
  }, []);
  const onLeave = useCallback((e) => { e.currentTarget.style.transform = ''; }, []);
  return { onMouseMove: onMove, onMouseLeave: onLeave };
}

function StatusPill({ a }) {
  const s = statusInfo(a);
  const pulsing = s.key === 'progress' || s.key === 'pending';
  return (
    <span
      className={`badge text-xs flex items-center gap-1.5 flex-shrink-0 ${pulsing ? 'assessment-badge-live' : ''}`}
      style={{ background: s.bg, color: s.color }}
    >
      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: s.color }} />
      {s.label}
    </span>
  );
}

/* A quick "N days left" chip in the same red→amber→green urgency language
   used elsewhere in the app, so a tight deadline actually looks tight. */
function ExpiryChip({ expiresAt, expired }) {
  if (!expiresAt) return null;
  const diff = daysUntil(expiresAt);
  if (expired || diff < 0) return null;
  const { color, bg, label } = diff === 0
    ? { color: '#c2410c', bg: 'rgba(194, 65, 12,0.14)', label: 'Due today' }
    : diff <= 2
      ? { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', label: `${diff}d left` }
      : { color: 'var(--text-secondary)', bg: 'var(--surface-100)', label: `${diff}d left` };
  return (
    <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${diff <= 0 ? 'assessment-timer-urgent' : ''}`} style={{ background: bg, color }}>
      <TimerReset className="w-3 h-3" /> {label}
    </span>
  );
}

/* Tells the student when a shared-but-not-open-yet assessment will start.
   Shown instead of (never alongside) the expiry chip, since "starts in"
   matters more than "due in" until the start time actually arrives. */
function StartsChip({ availableFrom }) {
  if (!availableFrom) return null;
  return (
    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0" style={{ background: 'rgba(194, 65, 12,0.14)', color: '#c2410c' }}>
      <CalendarClock className="w-3 h-3" /> Starts {fmtDate(availableFrom)}
    </span>
  );
}

function AssessmentCard({ a, i, onOpen, onViewResult, layout = 'grid' }) {
  const s = statusInfo(a);
  const ctaDisabled = a.expired || (!a.can_start && !a.in_progress_attempt_id);
  const tilt = useTilt();
  const mColor = moduleColor(a.module_name);

  const cta = a.in_progress_attempt_id
    ? <><PlayCircle className="w-4 h-4" /> Resume</>
    : a.not_yet_available
      ? <><CalendarClock className="w-4 h-4" /> View details</>
      : a.can_start
        ? <><PlayCircle className="w-4 h-4" /> View &amp; Start</>
        : <><CheckCircle2 className="w-4 h-4" /> {a.expired ? 'Expired' : 'No attempts left'}</>;

  if (layout === 'list') {
    return (
      <div
        {...tilt}
        style={{ '--i': i, borderColor: `color-mix(in srgb, ${s.color} 20%, var(--card-border))`, '--sa-accent': mColor }}
        className="card assessment-card sa-row p-3.5 flex items-center gap-4 relative"
      >
        <span className="sa-row-rail" style={{ background: mColor }} />
        <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 relative" style={{ background: `${mColor}1f` }}>
          <BookOpen className="w-5 h-5" style={{ color: mColor }} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold leading-snug truncate" style={{ color: 'var(--text-primary)' }}>{a.title}</h3>
            <StatusPill a={a} />
          </div>
          <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
            {a.module_name} · By {a.teacher_name} · {a.duration_minutes} min · {a.attempts_left}/{a.max_attempts} left
            {(a.not_yet_available ? a.available_from : a.expires_at) && (
              <> · {a.not_yet_available && !a.expired ? 'Opens' : a.expired ? 'Closed' : 'Due'} {fmtDate(a.not_yet_available ? a.available_from : a.expires_at)}</>
            )}
          </p>
        </div>
        {a.not_yet_available && !a.expired
          ? <StartsChip availableFrom={a.available_from} />
          : <ExpiryChip expiresAt={a.expires_at} expired={a.expired} />}
        {a.best_score != null && (
          <button
            onClick={() => onViewResult(a)}
            className="btn-secondary text-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
            <BarChart3 className="w-4 h-4" /> Result
          </button>
        )}
        <button
          onClick={() => onOpen(a)}
          disabled={ctaDisabled && !a.not_yet_available}
          className="btn-primary assessment-cta text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed flex-shrink-0"
        >
          {cta}
        </button>
      </div>
    );
  }

  return (
    <div
      {...tilt}
      style={{ '--i': i, borderColor: `color-mix(in srgb, ${s.color} 22%, var(--card-border))`, '--sa-accent': mColor }}
      className="card assessment-card sa-tilt p-4 flex flex-col gap-3 relative"
    >
      {/* Module-colored top rail */}
      <span className="sa-card-rail" style={{ background: `linear-gradient(90deg, ${mColor}, ${mColor}00)` }} />
      {/* Ambient status-tinted glow in the corner, same trick used on the dashboard's stat cards */}
      <div
        className="pointer-events-none absolute top-0 right-0 w-24 h-24 rounded-2xl"
        style={{ background: `radial-gradient(circle at top right, ${s.color}22 0%, transparent 70%)` }}
      />

      <div className="flex items-start justify-between gap-2 relative">
        <div className="min-w-0">
          <span className="sa-module-tag" style={{ '--sa-accent': mColor }}>{a.module_name}</span>
          <h3 className="font-semibold leading-snug mt-1" style={{ color: 'var(--text-primary)' }}>{a.title}</h3>
          <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>By {a.teacher_name}</p>
        </div>
        <StatusPill a={a} />
      </div>

      <div className="flex items-center gap-2 flex-wrap text-xs relative">
        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full" style={{ background: 'var(--surface-100)', color: 'var(--text-secondary)' }}>
          <Hourglass className="w-3 h-3" /> {a.duration_minutes} min
        </span>
        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full" style={{ background: 'var(--surface-100)', color: 'var(--text-secondary)' }}>
          <RotateCcw className="w-3 h-3" /> {a.attempts_left}/{a.max_attempts} left
        </span>
        {a.not_yet_available && !a.expired
          ? <StartsChip availableFrom={a.available_from} />
          : <ExpiryChip expiresAt={a.expires_at} expired={a.expired} />}
      </div>

      {/* Absolute date + day this assessment opens or closes — the chips
          above only say "1d left" (relative), which stops being useful
          once you've lost track of what day "today" even is; this always
          reads the same regardless of when you look at the card. */}
      {(a.not_yet_available ? a.available_from : a.expires_at) && (
        <p className="flex items-center gap-1.5 text-[11px] -mt-1.5" style={{ color: 'var(--text-secondary)' }}>
          <CalendarClock className="w-3 h-3 flex-shrink-0" />
          {a.not_yet_available && !a.expired
            ? <>Opens {fmtDate(a.available_from)}</>
            : <>{a.expired ? 'Closed' : 'Due'} {fmtDate(a.expires_at)}</>}
        </p>
      )}

      <div className="flex items-center gap-2 mt-1">
        {a.best_score != null && (
          <button
            onClick={() => onViewResult(a)}
            className="btn-secondary text-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
            <BarChart3 className="w-4 h-4" /> Result
          </button>
        )}
        <button
          onClick={() => onOpen(a)}
          disabled={ctaDisabled && !a.not_yet_available}
          className="btn-primary assessment-cta text-sm flex-1 flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {cta}
        </button>
      </div>
    </div>
  );
}

function CardSkeleton({ i }) {
  return (
    <div style={{ '--i': i }} className="card p-4 flex flex-col gap-3 assessment-stagger">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="skeleton h-4 w-3/4 mb-2" />
          <div className="skeleton h-3 w-1/3" />
        </div>
        <div className="skeleton w-11 h-11 rounded-full" />
      </div>
      <div className="flex gap-2">
        <div className="skeleton h-5 w-16 rounded-full" />
        <div className="skeleton h-5 w-20 rounded-full" />
      </div>
      <div className="skeleton h-9 w-full rounded-xl mt-1" />
    </div>
  );
}

/* A single fact tile inside the instructions modal — icon bubble, value,
   label — with a lift + glow on hover so the grid feels tactile. */
function StatTile({ icon: Icon, color, value, label, small, i }) {
  return (
    <div style={{ '--i': i, '--sa-t-color': color }} className="card sa-modal-stat p-3 relative overflow-hidden assessment-stagger">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-1.5 relative" style={{ background: `${color}1f` }}>
        <Icon className="w-4 h-4" style={{ color }} />
      </div>
      <div style={{ color: 'var(--text-primary)' }} className={`font-semibold relative ${small ? 'text-xs' : ''}`}>{value}</div>
      <div className="text-xs relative" style={{ color: 'var(--text-secondary)' }}>{label}</div>
    </div>
  );
}

/* The /instructions endpoint returns a narrower shape than the list
   endpoint (no can_start / best_score), so this pill is derived only from
   the fields that payload actually guarantees — avoids StatusPill
   mis-reading a missing field as "locked". */
function ModalStatusPill({ data }) {
  let label, color, bg, pulsing = false;
  if (data.expired) { label = 'Expired'; color = '#9ca3af'; bg = 'rgba(156,163,175,0.15)'; }
  else if (data.in_progress_attempt_id) { label = 'In progress'; color = '#f59e0b'; bg = 'rgba(245,158,11,0.14)'; pulsing = true; }
  else if (data.not_yet_available) { label = 'Starts soon'; color = '#c2410c'; bg = 'rgba(194, 65, 12,0.14)'; }
  else if (data.attempts_left <= 0) { label = 'No attempts left'; color = '#9ca3af'; bg = 'rgba(156,163,175,0.15)'; }
  else { label = 'Ready to start'; color = '#3b82f6'; bg = 'rgba(59,130,246,0.14)'; pulsing = true; }
  return (
    <span className={`badge text-xs flex items-center gap-1.5 flex-shrink-0 ${pulsing ? 'assessment-badge-live' : ''}`} style={{ background: bg, color }}>
      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: color }} />
      {label}
    </span>
  );
}

function pad2(n) { return String(Math.max(0, n)).padStart(2, '0'); }

/* One tile of the digit-clock countdown. Remounting on value-change (via
   `key`) retriggers the pop animation for a satisfying per-second tick. */
function DigitTile({ value, label, color }) {
  return (
    <div className="sa-digit-tile" style={{ '--sa-d-color': color }}>
      <span key={value} className="sa-digit-pop">{pad2(value)}</span>
      <span className="sa-digit-label">{label}</span>
    </div>
  );
}

/* The centerpiece "beautiful countdown" — a live digital-clock style
   readout of either "opens in" or "time left to attempt", with an
   urgency-tinted glass card and (when both bounds are known) a thin
   progress bar showing how much of the assessment's open window has
   elapsed. */
function CountdownShowcase({ target, locked, windowStart, windowEnd }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = Math.max(0, new Date(target).getTime() - now);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const doneNow = diff <= 0;

  const urgent = !locked && diff <= 30 * 60 * 1000;
  const soon = !locked && !urgent && diff <= 2 * 60 * 60 * 1000;
  const color = locked ? '#c2410c' : urgent ? '#ef4444' : soon ? '#f59e0b' : '#c2410c';

  let windowPct = null;
  if (windowStart && windowEnd) {
    const s = new Date(windowStart).getTime();
    const e = new Date(windowEnd).getTime();
    if (e > s) windowPct = Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100));
  }

  return (
    <div className={`sa-countdown p-4 relative overflow-hidden ${urgent ? 'sa-countdown-urgent' : ''}`} style={{ '--sa-cd-color': color }}>
      <span className="sa-countdown-sheen" aria-hidden="true" />
      <div className="flex items-center gap-2 mb-3 relative">
        {locked ? <CalendarClock className="w-4 h-4" style={{ color }} /> : <Hourglass className={`w-4 h-4 ${urgent ? 'assessment-timer-urgent' : ''}`} style={{ color }} />}
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color }}>
          {doneNow ? (locked ? 'Opening now…' : 'Closed — you can no longer start') : locked ? 'You can start in' : 'Time left to START this assessment'}
        </p>
      </div>

      {!doneNow && (
        <div className="flex items-center gap-2 relative">
          {days > 0 && <DigitTile value={days} label="Days" color={color} />}
          <DigitTile value={hours} label="Hrs" color={color} />
          <DigitTile value={mins} label="Min" color={color} />
          {days === 0 && <DigitTile value={secs} label="Sec" color={color} />}
        </div>
      )}

      {windowPct != null && (
        <div className="mt-3.5 relative">
          <div className="sa-window-track">
            <div className="sa-window-fill" style={{ width: `${windowPct}%`, background: color }} />
          </div>
          <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>
            Open period: {fmtDate(windowStart)} → {fmtDate(windowEnd)}
          </p>
        </div>
      )}
      {!doneNow && (
        <p className="text-xs mt-3 relative font-semibold" style={{ color }}>
          {locked
            ? 'The Start button unlocks when this reaches zero.'
            : 'This is NOT your exam time — it is how long you can still press “Start”.'}
        </p>
      )}
    </div>
  );
}

/* Plain-language explanation of the two different clocks, with a worked
   example built from the real dates, so nobody mistakes the "time left to
   start" countdown for the minutes they will have to answer. */
function TimingExplainer({ data }) {
  const mins = data.duration_minutes;
  const closes = data.expires_at ? new Date(data.expires_at) : null;
  const exampleStart = closes ? new Date(closes.getTime() - 5 * 60000) : null;
  const exampleEnd = exampleStart ? new Date(exampleStart.getTime() + mins * 60000) : null;
  return (
    <div className="rounded-2xl p-4" style={{ border: '1px solid var(--card-border)', background: 'var(--card-bg, transparent)' }}>
      <p className="flex items-center gap-2 text-sm font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
        <Info className="w-4 h-4" style={{ color: '#3b82f6' }} /> Two different clocks — please read
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-xl p-3" style={{ background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.28)' }}>
          <p className="text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: '#f59e0b' }}>① Countdown above</p>
          <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>How long the assessment stays open</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {data.available_from ? <>It opens at <strong>{fmtTime(data.available_from)}</strong> and </> : 'It '}
            {closes ? <>closes at <strong>{fmtTime(closes)}</strong>. </> : 'has no closing time. '}
            Press “Start” before it closes — after that you cannot begin.
          </p>
        </div>
        <div className="rounded-xl p-3" style={{ background: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.28)' }}>
          <p className="text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: '#10b981' }}>② Your exam time</p>
          <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>{mins} minutes to answer</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            This clock starts only when you press “Start”. You always get your full {mins} minutes, even if the countdown above runs out while you are answering.
          </p>
        </div>
      </div>
      {closes && (
        <p className="text-xs mt-3" style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>Example:</strong> if you press Start at {fmtTime(exampleStart)}, you can answer until {fmtTime(exampleEnd)}.
          If you wait until after {fmtTime(closes)}, the assessment is closed and you can't start it.
        </p>
      )}
    </div>
  );
}

function InstructionsModal({ assessment, onClose, onStart, starting }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get(`/assessment/student/assessments/${assessment.id}/instructions`);
        if (alive) setData(data);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load assessment details');
        onClose();
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [assessment.id]); // eslint-disable-line

  const mColor = moduleColor(data?.module_name);
  // Whichever boundary matters right now: "opens in" while locked, else "time left to attempt".
  const countdownTarget = data ? (data.not_yet_available ? data.available_from : (!data.expired ? data.expires_at : null)) : null;
  const windowStart = data?.available_from || null;

  return (
    <Modal isOpen={true} onClose={onClose} title={assessment.title} size="lg">
      {loading || !data ? (
        <div className="flex items-center justify-center py-14">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--text-secondary)' }} />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hero context strip */}
          <div className="sa-hero p-4 flex items-center gap-3 relative overflow-hidden">
            <span className="sa-hero-glow" style={{ '--sa-accent': mColor }} aria-hidden="true" />
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 relative" style={{ background: `linear-gradient(135deg, ${mColor}, ${mColor}99)` }}>
              <BookOpen className="w-5.5 h-5.5 text-white assessment-icon-float" />
            </div>
            <div className="min-w-0 relative flex-1">
              <span className="sa-module-tag" style={{ '--sa-accent': mColor }}>{data.module_name}</span>
              <p className="text-sm font-semibold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>{data.teacher_name}</p>
            </div>
            <ModalStatusPill data={data} />
          </div>

          {countdownTarget && <CountdownShowcase target={countdownTarget} locked={data.not_yet_available} windowStart={windowStart} windowEnd={data.expires_at} />}

          {!data.expired && <TimingExplainer data={data} />}

          <div className="grid grid-cols-2 gap-3 text-sm">
            <StatTile icon={Clock} color="#c2410c" value={`${data.duration_minutes} min`} label="Your exam time (after you press Start)" i={0} />
            <StatTile icon={RotateCcw} color="#f59e0b" value={`${data.attempts_left} of ${data.max_attempts}`} label="Attempts left" i={1} />
            <StatTile icon={ListChecks} color="#10b981" value={`${data.question_count} questions`} label={`Total ${data.total_marks} pts`} i={2} />
            <StatTile icon={CalendarClock} color="#ef4444" value={fmtDate(data.expires_at)} label="Last moment to start" small i={3} />
            {data.available_from && (
              <StatTile icon={CalendarClock} color="#c2410c" value={fmtDate(data.available_from)} label="Opens for starting at" small i={4} />
            )}
          </div>

          {data.not_yet_available && (
            <div className="sa-note sa-note-violet p-3.5 rounded-xl text-sm flex items-start gap-2.5">
              <CalendarClock className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#c2410c' }} />
              <p style={{ color: 'var(--text-secondary)' }}>
                This assessment isn't open yet. You'll be able to start it on <strong style={{ color: 'var(--text-primary)' }}>{fmtDate(data.available_from)}</strong> — then you will have {data.duration_minutes} minutes to answer, counted from the moment you press Start.
              </p>
            </div>
          )}

          {data.instructions && (
            <div className="sa-note sa-note-indigo p-3.5 rounded-xl text-sm" style={{ color: 'var(--text-secondary)' }}>
              {data.instructions}
            </div>
          )}

          <div className="sa-note sa-note-amber p-3.5 rounded-xl text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5 assessment-timer-urgent" />
            <p style={{ color: 'var(--text-secondary)' }}>
              This opens in full screen. Leaving the exam screen or switching to another window/tab submits it automatically, and it also submits automatically when the timer runs out. Make sure you're ready before you start.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="btn-secondary">Cancel</button>
            <button
              onClick={() => onStart(data.in_progress_attempt_id)}
              disabled={starting || (data.expired || data.not_yet_available || (data.attempts_left <= 0 && !data.in_progress_attempt_id))}
              className={`btn-primary assessment-cta flex items-center gap-2 relative ${!data.not_yet_available && !data.expired ? 'sa-cta-ready' : ''}`}
            >
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
              {data.in_progress_attempt_id ? 'Resume Assessment' : data.not_yet_available ? 'Not open yet' : 'Start Assessment'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* Overall completion ring — big-picture "how much of this am I done with"
   read, separate from the per-assessment score rings below it. */
function CompletionRing({ pct, size = 84 }) {
  const [filled, setFilled] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFilled(true), 150); return () => clearTimeout(t); }, []);
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
      <defs>
        <linearGradient id="sa-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#c2410c" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card-border)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#sa-ring-grad)" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={filled ? c - (pct / 100) * c : c}
        style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.16,1,0.3,1)', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
      />
      <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.24} fontWeight="800" fill="var(--text-primary)" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {Math.round(pct)}%
      </text>
      <text x="50%" y="68%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.115} fontWeight="600" fill="var(--text-secondary)">
        done
      </text>
    </svg>
  );
}

/* Command-center header strip: overall progress ring + key counters with
   count-up animation. A "new UI feature" pass at giving the student a
   glance-and-go summary before scanning every card. */
function CommandCenter({ assessments, loaded }) {
  const total = assessments.length;
  const graded = assessments.filter(a => a.best_score != null).length;
  const inProgress = assessments.filter(a => a.in_progress_attempt_id).length;
  const toStart = assessments.filter(a => a.can_start && !a.in_progress_attempt_id && a.best_score == null).length;
  const gradedList = assessments.filter(a => a.best_score != null && a.max_marks);
  const avgPct = gradedList.length
    ? Math.round(gradedList.reduce((sum, a) => sum + (a.best_score / a.max_marks) * 100, 0) / gradedList.length)
    : null;
  const completionPct = total ? Math.round((graded / total) * 100) : 0;

  const cTotal = useCountUp(total, loaded);
  const cGraded = useCountUp(graded, loaded);
  const cProgress = useCountUp(inProgress, loaded);
  const cToStart = useCountUp(toStart, loaded);
  const cAvg = useCountUp(avgPct ?? 0, loaded);

  if (total === 0) return null;

  const items = [
    { label: 'Assigned', value: cTotal, color: '#c2410c', icon: ClipboardCheck },
    { label: 'Graded', value: cGraded, color: '#10b981', icon: Award },
    { label: 'In progress', value: cProgress, color: '#f59e0b', icon: Hourglass },
    { label: 'To start', value: cToStart, color: '#3b82f6', icon: Sparkles },
  ];

  return (
    <div className="card sa-command-center p-5 mb-6 relative overflow-hidden">
      <div className="sa-command-glow" aria-hidden="true" />
      <div className="flex flex-col sm:flex-row items-center gap-6 relative">
        <div className="flex items-center gap-4 flex-shrink-0">
          <CompletionRing pct={completionPct} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Your progress</p>
            <p className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              {graded} of {total} completed
            </p>
            {avgPct != null && (
              <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: scoreColor(avgPct) }}>
                <Target className="w-3 h-3" /> {cAvg}% average score
              </p>
            )}
          </div>
        </div>

        <div className="hidden sm:block w-px self-stretch" style={{ background: 'var(--card-border)' }} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 w-full">
          {items.map((it, i) => (
            <div key={it.label} style={{ '--i': i }} className="sa-mini-stat assessment-stagger flex items-center gap-2.5 p-2.5 rounded-xl" >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${it.color}1f` }}>
                <it.icon className="w-4.5 h-4.5" style={{ color: it.color }} />
              </div>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-none" style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{it.value}</p>
                <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{it.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* "Up next" spotlight — surfaces the single most pressing assessment (an
   in-progress attempt, or the soonest-expiring startable one) with a live
   ticking countdown, so the student never has to hunt for what matters
   most right now. */
function SpotlightBanner({ item, onOpen }) {
  const { a, reason } = item;
  const target = reason === 'progress' ? null : a.expires_at;
  const remaining = useCountdown(target);
  const mColor = moduleColor(a.module_name);

  return (
    <button onClick={() => onOpen(a)} className="sa-spotlight w-full text-left mb-6 relative overflow-hidden">
      <span className="sa-spotlight-border" aria-hidden="true" />
      <div className="sa-spotlight-inner p-4 sm:p-5 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 relative" style={{ background: `linear-gradient(135deg, ${mColor}, ${mColor}99)` }}>
          {reason === 'progress' ? <Zap className="w-5.5 h-5.5 text-white" /> : <Flame className="w-5.5 h-5.5 text-white" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5" style={{ color: mColor }}>
            {reason === 'progress' ? <><Hourglass className="w-3 h-3" /> Continue where you left off</> : <><Flame className="w-3 h-3" /> Due soon — don't miss it</>}
          </p>
          <p className="font-display font-bold truncate" style={{ color: 'var(--text-primary)' }}>{a.title}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {a.module_name} · {a.duration_minutes} min
            {remaining != null && <> · <span className="font-semibold" style={{ color: remaining <= 3600000 ? '#ef4444' : mColor }}>{formatRemaining(remaining)} left</span></>}
          </p>
        </div>
        <span className="btn-primary assessment-cta text-sm flex items-center gap-2 flex-shrink-0">
          {reason === 'progress' ? <><PlayCircle className="w-4 h-4" /> Resume</> : <><Rocket className="w-4 h-4" /> View &amp; Start</>}
          <ChevronRight className="w-4 h-4" />
        </span>
      </div>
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
  { key: 'default', label: 'Recommended (by module)' },
  { key: 'deadline', label: 'Deadline — soonest first' },
  { key: 'az', label: 'Title — A to Z' },
];

function Toolbar({ query, setQuery, filter, setFilter, sort, setSort, view, setView, counts }) {
  return (
    <div className="card p-3 mb-6 flex flex-col lg:flex-row lg:items-center gap-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-secondary)' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search assessments, modules, teachers…"
          className="w-full pl-9 pr-8 py-2 rounded-xl text-sm outline-none transition-colors"
          style={{ background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-primary)' }}
        />
        {query && (
          <button onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-black/10">
            <X className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`sa-filter-chip ${filter === f.key ? 'sa-filter-chip-active' : ''}`}
          >
            <f.icon className="w-3.5 h-3.5" />
            {f.label}
            <span className="sa-filter-count">{counts[f.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <div className="relative">
          <ArrowUpDown className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-secondary)' }} />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="pl-7 pr-3 py-2 rounded-xl text-xs font-medium outline-none appearance-none cursor-pointer"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-primary)' }}
          >
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div className="sa-view-toggle">
          <button onClick={() => setView('grid')} className={view === 'grid' ? 'active' : ''} title="Grid view"><LayoutGrid className="w-4 h-4" /></button>
          <button onClick={() => setView('list')} className={view === 'list' ? 'active' : ''} title="List view"><Rows3 className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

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
  const [view, setView] = useState('grid');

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
    try {
      navigate(`/student/assessments/${instructionsFor.id}/attempt`);
    } finally {
      setStarting(false);
    }
  };

  const spotlight = useMemo(() => {
    const inProg = assessments.find(a => a.in_progress_attempt_id);
    if (inProg) return { a: inProg, reason: 'progress' };
    const candidates = assessments
      .filter(a => a.can_start && !a.expired && !a.not_yet_available && a.expires_at)
      .sort((x, y) => new Date(x.expires_at) - new Date(y.expires_at));
    const urgent = candidates[0];
    if (urgent) {
      const d = daysUntil(urgent.expires_at);
      if (d != null && d <= 3) return { a: urgent, reason: 'urgent' };
    }
    return null;
  }, [assessments]);

  const counts = useMemo(() => {
    const c = { all: assessments.length, todo: 0, progress: 0, graded: 0, expired: 0 };
    assessments.forEach(a => { c[bucketOf(a)] = (c[bucketOf(a)] || 0) + 1; });
    return c;
  }, [assessments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assessments.filter(a => {
      if (filter !== 'all' && bucketOf(a) !== filter) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q)
        || (a.module_name || '').toLowerCase().includes(q)
        || (a.teacher_name || '').toLowerCase().includes(q);
    });
  }, [assessments, filter, query]);

  const sorted = useMemo(() => {
    if (sort === 'deadline') {
      return [...filtered].sort((a, b) => {
        const ea = a.expires_at ? new Date(a.expires_at).getTime() : Infinity;
        const eb = b.expires_at ? new Date(b.expires_at).getTime() : Infinity;
        return ea - eb;
      });
    }
    if (sort === 'az') return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    return filtered;
  }, [filtered, sort]);

  // Group by module for the tidier "Recommended" view
  const grouped = useMemo(() => {
    if (sort !== 'default') return null;
    return sorted.reduce((acc, a) => {
      const key = a.module_name || 'Other';
      (acc[key] = acc[key] || []).push(a);
      return acc;
    }, {});
  }, [sorted, sort]);

  const gridCls = view === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3 assessment-stagger' : 'flex flex-col gap-2.5 assessment-stagger';

  const renderList = (list) => (
    <div className={gridCls}>
      {list.map((a, i) => <AssessmentCard key={a.id} a={a} i={i} onOpen={setInstructionsFor} onViewResult={setResultFor} layout={view} />)}
    </div>
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6 relative">
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #c2410c, #c2410c)' }}
        >
          <div className="absolute inset-0 opacity-40" style={{ background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.6), transparent 60%)' }} />
          <ClipboardCheck className="w-5 h-5 text-white assessment-icon-float relative" />
        </div>
        <div>
          <h1 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Assessments</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Online assessments shared by your teachers</p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} i={i} />)}
        </div>
      ) : assessments.length === 0 ? (
        <div className="card p-12 text-center relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 0%, rgba(194, 65, 12,0.08), transparent 60%)' }} />
          <div className="sa-empty-orbit" aria-hidden="true">
            <span /><span /><span />
          </div>
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 relative" style={{ background: 'rgba(194, 65, 12,0.1)' }}>
            <Inbox className="w-8 h-8 assessment-icon-float" style={{ color: '#c2410c' }} />
          </div>
          <p className="font-semibold mb-1 relative" style={{ color: 'var(--text-primary)' }}>Nothing here yet</p>
          <p className="text-sm relative" style={{ color: 'var(--text-secondary)' }}>No assessments have been shared with your class yet — check back once your teacher publishes one.</p>
        </div>
      ) : (
        <>
          <CommandCenter assessments={assessments} loaded={!loading} />
          {spotlight && <SpotlightBanner item={spotlight} onOpen={setInstructionsFor} />}
          <Toolbar
            query={query} setQuery={setQuery}
            filter={filter} setFilter={setFilter}
            sort={sort} setSort={setSort}
            view={view} setView={setView}
            counts={counts}
          />

          {sorted.length === 0 ? (
            <div className="card p-10 text-center">
              <Search className="w-7 h-7 mx-auto mb-3" style={{ color: 'var(--text-secondary)' }} />
              <p className="font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>No matches</p>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Try a different search term or clear the filter.</p>
            </div>
          ) : grouped ? (
            Object.entries(grouped).map(([module, list]) => (
              <div key={module} className="mb-7">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: moduleColor(module) }} />
                  <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>{module}</h2>
                  <span className="badge text-xs" style={{ background: 'var(--surface-100)', color: 'var(--text-secondary)' }}>{list.length}</span>
                </div>
                {renderList(list)}
              </div>
            ))
          ) : (
            <div className="mb-7">{renderList(sorted)}</div>
          )}
        </>
      )}

      {instructionsFor && (
        <InstructionsModal
          assessment={instructionsFor}
          onClose={() => setInstructionsFor(null)}
          onStart={handleStart}
          starting={starting}
        />
      )}

      {resultFor && (
        <StudentResultModal
          assessment={resultFor}
          onClose={() => setResultFor(null)}
        />
      )}
    </div>
  );
}