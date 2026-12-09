/**
 * TeacherAssessments.jsx
 *
 * VISUAL / UX PASS — same data flow, same API contract, same business rules.
 * Nothing about how assessments are created, validated, saved, or submitted
 * has changed. What changed:
 *
 * 1. Design system — a small "gradebook" token set (deep navy + warm gold
 *    "mastery" accent + teal/violet utility accents), Sora for display type,
 *    Inter for body, JetBrains Mono for marks/numbers.
 * 2. Signature element — a circular "mastery ring" used everywhere progress
 *    is shown (table rows + the marks modal), instead of a generic bar.
 * 3. The create/edit flow is now an explicit connected step-wizard with a
 *    fill-in progress rail, so "step 1 of 4" is something you can *see*.
 * 4. Table gains client-side search + sortable columns + class/status
 *    filter chips — additive, no backend changes, nothing here can produce
 *    a different server request than before.
 * 5. Micro-interactions throughout: staggered row entrance, hover lift,
 *    focus-visible rings, animated counters on the stat pills, a small
 *    "mastery" celebration state when every student has a mark.
 * 6. prefers-reduced-motion is respected — every animation collapses to an
 *    instant state change for people who've asked for that.
 */

import { createPortal } from 'react-dom';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import ConfirmModal from '../../components/common/ConfirmModal';
import AssessmentAttemptsModal from '../../components/common/AssessmentAttemptsModal';
import {
  Plus, Edit2, Trash2, X, BookOpen, FileText, Users,
  ChevronRight, Send, Save, Clock, CheckCircle, XCircle,
  AlertCircle, AlertTriangle, CheckCircle2, School, GraduationCap, RefreshCw,
  Download, Upload, TrendingUp, Search, ArrowUp, ArrowDown,
  ArrowUpDown, Sparkles, Filter, X as XSmall, Eraser,
  BarChart3, CalendarDays, Inbox, Lock,
  ArrowRight, Home, Layers, FileSpreadsheet, Info,
} from 'lucide-react';
import MarksReportModal, { MM_THEME_CSS } from '../../components/common/MarksReportModal';

/* ─────────── Constants ─────────── */
const TERMS = ['Term 1', 'Term 2', 'Term 3'];

const ASSESSMENT_TYPES = [
  { key: 'FA', label: 'Formative Assessment',     color: '#2563eb', desc: 'Ongoing evaluation during the learning process' },
  { key: 'IA', label: 'Integrated Assessment',    color: '#0d9488', desc: 'Holistic evaluation across multiple competencies' },
  { key: 'CA', label: 'Comprehensive Assessment', color: '#9a3412', desc: 'End-of-term summative evaluation' },
];

/* ─────────── Design tokens ("gradebook" system) ───────────
   Dark orange stays the anchor (it's the school brand), a warm gold
   "mastery" accent stands in for anything achievement/completion related
   (rings, celebration states), teal + violet stay as the two bulk-action
   accents already established by the download/upload buttons.          */
const T = {
  navyDeep:  '#2a0c03',
  navy:      '#7c2d12',
  blue:      '#9a3412',
  blueBright:'#c2410c',
  teal:      '#0d9488',
  tealBright:'#14b8a6',
  violet:    '#7e22ce',
  violetBright:'#a855f7',
  gold:      '#a16207',
  goldBright:'#eab308',
  green:     '#10b981',
  amber:     '#f59e0b',
  red:       '#ef4444',
};

/* ─────────── Class / module tile palette — cycled for visual variety
   across the drill-down cards, reusing the same design tokens as the
   rest of the page so nothing feels bolted on. ─────────── */
const TILE_PALETTE = [
  { grad: [T.navy, T.blueBright],     solid: T.blueBright,   soft: `${T.blueBright}16` },
  { grad: [T.teal, T.tealBright],     solid: T.tealBright,   soft: `${T.tealBright}16` },
  { grad: [T.violet, T.violetBright], solid: T.violetBright, soft: `${T.violetBright}16` },
  { grad: ['#854d0e', T.goldBright],  solid: T.goldBright,   soft: `${T.goldBright}1c` },
];

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap');`;

const GLOBAL_KEYFRAMES = `
  ${FONT_IMPORT}
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes scaleIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
  @keyframes popCheck { 0% { transform: scale(0); opacity: 0; } 60% { transform: scale(1.25); opacity: 1; } 100% { transform: scale(1); } }
  @keyframes shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  @keyframes ringDraw { from { stroke-dashoffset: var(--ring-start); } to { stroke-dashoffset: var(--ring-end); } }
  @keyframes pulseGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(201,145,10,0.35); } 50% { box-shadow: 0 0 0 8px rgba(201,145,10,0); } }
  @keyframes sparklePulse { 0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; } 50% { transform: scale(1.2) rotate(12deg); opacity: 0.7; } }
  @keyframes slideInRight { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: translateX(0); } }
  @keyframes floatIcon { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
  @keyframes underlineGrow { from { width: 0; } to { width: 100%; } }

  .ta-root, .ta-root * { font-family: 'Inter', system-ui, sans-serif; }
  .ta-display { font-family: 'Sora', 'Inter', system-ui, sans-serif; }
  .ta-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }

  .ta-row-enter { animation: fadeUp 0.45s cubic-bezier(0.16,1,0.3,1) both; }
  .ta-card-enter { animation: scaleIn 0.3s cubic-bezier(0.16,1,0.3,1) both; }
  .ta-step-enter { animation: fadeUp 0.28s cubic-bezier(0.16,1,0.3,1) both; }
  .ta-check-pop { animation: popCheck 0.35s cubic-bezier(0.34,1.56,0.64,1) both; }
  .ta-slide-in { animation: slideInRight 0.3s cubic-bezier(0.16,1,0.3,1) both; }

  .ta-btn { transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease, background 0.16s ease, border-color 0.16s ease, opacity 0.16s ease; }
  .ta-btn:hover:not(:disabled) { transform: translateY(-1.5px); filter: brightness(1.04); }
  .ta-btn:active:not(:disabled) { transform: translateY(0); filter: brightness(0.97); }

  .ta-row { transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease; }
  .ta-icon-btn { transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease; }
  .ta-icon-btn:hover:not(:disabled) { transform: translateY(-1px); }

  .ta-option-card { transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease; }
  .ta-option-card:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(15,23,42,0.08); }

  .ta-input-focus:focus { transform: translateY(-1px); }

  .ta-skel { background-image: linear-gradient(90deg, rgba(148,163,184,0.10) 0px, rgba(148,163,184,0.22) 40px, rgba(148,163,184,0.10) 80px); background-size: 600px 100%; animation: shimmer 1.5s infinite linear; }

  .ta-root *:focus-visible { outline: 2.5px solid #c2410c; outline-offset: 2px; border-radius: 6px; }

  .ta-mastery-badge { animation: pulseGlow 2.2s ease-in-out infinite; }
  .ta-sparkle { animation: sparklePulse 1.6s ease-in-out infinite; }

  /* ── NEW: drill-down tiles (classes → modules) — softer, smoother ── */
  @keyframes tileGlowIn { from { opacity: 0; transform: scale(0.94); } to { opacity: 0.22; transform: scale(1); } }
  .ta-tile { transition: transform 0.28s cubic-bezier(0.16,1,0.3,1), box-shadow 0.28s cubic-bezier(0.16,1,0.3,1), border-color 0.28s ease; cursor: pointer; text-align: left; }
  .ta-tile:hover { transform: translateY(-3px); box-shadow: 0 10px 26px rgba(15,23,42,0.10); }
  .ta-tile:active { transform: translateY(-1px); transition-duration: 0.12s; }
  .ta-tile-arrow { transition: transform 0.25s cubic-bezier(0.34,1.56,0.64,1); }
  .ta-tile:hover .ta-tile-arrow { transform: translateX(3px); }
  .ta-tile-glow {
    position: absolute; inset: 6px; border-radius: inherit; opacity: 0;
    filter: blur(26px); pointer-events: none; z-index: -1;
    transition: opacity 0.4s cubic-bezier(0.16,1,0.3,1);
  }
  .ta-tile:hover .ta-tile-glow { opacity: 0.22; animation: tileGlowIn 0.4s cubic-bezier(0.16,1,0.3,1) both; }

  /* ── NEW: term selector, next to the Academic Year badge ── */
  .ta-term-track { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 12px; }
  .ta-term-pill { transition: background 0.18s ease, color 0.18s ease, transform 0.15s ease, box-shadow 0.18s ease; cursor: pointer; white-space: nowrap; }
  .ta-term-pill:hover { transform: translateY(-1px); }
  .ta-term-pill:active { transform: translateY(0); }

  .ta-crumb { transition: color 0.15s ease, background 0.15s ease; cursor: pointer; }
  .ta-crumb:hover { color: inherit; }

  .ta-stat-card { transition: transform 0.18s cubic-bezier(.22,1,.36,1), box-shadow 0.18s ease, border-color 0.18s ease; }
  .ta-stat-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.14); }
  .ta-stat-card:active { transform: translateY(0) scale(0.98); }

  @media (prefers-reduced-motion: reduce) {
    .ta-root, .ta-root * { animation-duration: 0.001s !important; animation-iteration-count: 1 !important; transition-duration: 0.001s !important; }
  }
`;

/* ─────────── Tiny helpers ─────────── */
function pctColor(pct) {
  if (pct == null) return '#404040';
  if (pct >= 70) return T.green;
  if (pct >= 50) return T.amber;
  return T.red;
}

function ringColor(pct) {
  if (pct >= 100) return T.gold;
  if (pct >= 50) return T.blueBright;
  return '#94a3b8';
}

/* Animated count-up number — purely presentational, no data implications. */
function AnimatedNumber({ value, duration = 700 }) {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    const to = Number(value) || 0;
    if (from === to) { setDisplay(to); return; }
    let raf;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplay(current);
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{display}</>;
}

/* Signature element: circular "mastery ring" — used for per-row progress
   in the table and, larger, at the top of the marks modal.             */
const nameInitials = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const MM_CARD = { background: 'linear-gradient(145deg, var(--mm-card-a), var(--mm-card-b))', border: '1px solid var(--mm-line)', boxShadow: 'var(--mm-card-shadow)' };
const tintOf = (c, pct = 12) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

function ProgressRing({ pct = 0, size = 34, stroke = 4, color, dark, showLabel = false }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const ringCol = color || ringColor(clamped);
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? '#232a3d' : '#eef0f4'} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={ringCol} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c}
          style={{
            '--ring-start': c, '--ring-end': offset,
            strokeDashoffset: offset,
            animation: 'ringDraw 0.8s cubic-bezier(0.16,1,0.3,1) both',
            transition: 'stroke 0.3s ease',
          }}
        />
      </svg>
      {showLabel && (
        <div className="ta-mono" style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size > 60 ? 16 : 9.5, fontWeight: 700, color: dark ? '#e2e8f0' : '#2e2e2e',
        }}>
          {clamped}%
        </div>
      )}
    </div>
  );
}

function TypeBadge({ type }) {
  const found = ASSESSMENT_TYPES.find(t => t.key === type);
  const color = found?.color || '#9ca3af';
  return (
    <span title={found?.label || type} style={{
      fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
      background: color + '20', color, border: '1px solid ' + color + '40',
      letterSpacing: '0.03em',
    }}>{type}</span>
  );
}

function StatusBadge({ status }) {
  const map = {
    draft:     { label: 'Draft',     color: '#9ca3af', Icon: Clock },
    submitted: { label: 'Submitted', color: T.amber,   Icon: Clock },
    approved:  { label: 'Approved',  color: T.green,   Icon: CheckCircle },
    rejected:  { label: 'Rejected',  color: T.red,     Icon: XCircle },
  };
  const { label, color, Icon } = map[status] || map.draft;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 7,
      background: color + '18', color, border: `1px solid ${color}40`,
    }}>
      <Icon size={11} /> {label}
    </span>
  );
}

/* Skeleton row used while the table is loading — replaces the plain
   full-page spinner with something that mirrors the eventual layout. */
function SkeletonRow({ dark, i }) {
  const cellStyle = { padding: '13px 14px' };
  const bar = (w, h = 12) => (
    <div className="ta-skel" style={{ width: w, height: h, borderRadius: 6, background: dark ? '#1c2233' : '#eef0f4' }} />
  );
  return (
    <tr style={{ borderBottom: `1px solid ${dark ? '#262626' : '#f1f5f9'}`, opacity: 1 - i * 0.08 }}>
      <td style={cellStyle}>{bar(160)}</td>
      <td style={cellStyle}>{bar(70)}</td>
      <td style={cellStyle}>{bar(70)}</td>
      <td style={cellStyle}>{bar(120)}</td>
    </tr>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════ */
export default function TeacherAssessments() {
  const { dark } = useTheme();
  const { user } = useAuth();

  const [courses, setCourses]         = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading]         = useState(false);
  const [refreshSpin, setRefreshSpin] = useState(false);

  /* ── Academic Year: set by the School Manager, never by the teacher.
     Fetched once and used to stamp every new assessment automatically. ── */
  const [activeYear, setActiveYear] = useState(null); // { id, name }
  const currentYearName = activeYear?.name || '—';

  /* ── Unique classes derived from teacher's courses ── */
  /* Supports both new class_ids[] array and legacy class_id field.  */
  const teacherClasses = (() => {
    const seen = new Set();
    const result = [];
    courses.forEach(c => {
      const classEntries = [];
      if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
        c.class_ids.forEach(cls => { if (cls) classEntries.push(cls); });
      }
      if (c.class_id) {
        const legacyId = String(c.class_id._id || c.class_id);
        const alreadyCovered = classEntries.some(e => String(e._id || e) === legacyId);
        if (!alreadyCovered) classEntries.push(c.class_id);
      }
      classEntries.forEach(cls => {
        const id = String(cls._id || cls);
        if (!seen.has(id)) {
          seen.add(id);
          result.push({ _id: id, name: cls.name || 'Class' });
        }
      });
    });
    return result;
  })();

  /* ── Modal state ──
     Class, module, and term are always already known by the time this
     modal opens — class + module from the drill-down browser the teacher
     is standing in (or fixed, if editing an existing assessment), and
     term from the term selector up in the header. The modal itself only
     ever asks for the one thing that's genuinely still undecided: type. */
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [savingAssessment, setSavingAssessment] = useState(false);

  const [form, setForm] = useState({
    selectedClassId: '',
    course_id: '',
    type: '',
    term: '',
    academic_year: '',
    max_marks: '',
  });

  /* ── Marks summary report (all assessments of a module in a term) ── */
  const [summary, setSummary]           = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  // 'formative' = only the formative assessments + their average/%/decision;
  // 'complete'  = every formative, the integrated and the comprehensive.
  const [reportMode, setReportMode] = useState('complete');
  const [reportSort, setReportSort] = useState('performance'); // 'performance' | 'alphabetical' — also used by Print / PDF

  /* ── Marks modal state ── */
  const [marksModal, setMarksModal]   = useState(null);
  const [marksData, setMarksData]     = useState({});
  const [marksLoading, setMarksLoading]   = useState(false);
  const [marksSaving, setMarksSaving]     = useState(false);
  const [templateDownloading, setTemplateDownloading] = useState(false);
  const [marksUploading, setMarksUploading]           = useState(false);
  const [uploadReport, setUploadReport]               = useState(null);   // what the last marks file contained
  const [bulkOpen, setBulkOpen]                       = useState(false);  // the Bulk entry window (opened from the marks header)
  const [sortedByPerformance, setSortedByPerformance] = useState(false);
  const fileInputRef = useRef(null);

  /* ── Confirm modal ── */
  const [confirmModal, setConfirmModal] = useState({ open: false });

  /* ── Online-assessment (quiz) feature state ── */
  const [attemptsModal, setAttemptsModal]   = useState(null);

  /* ── NEW: table search / sort / filter (client-side only — the API
     request made by fetchData() never changes because of these). ── */
  const [searchQuery, setSearchQuery]   = useState('');
  const [classFilter, setClassFilter]   = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig]     = useState({ key: null, dir: 'asc' });

  /* ── NEW: drill-down navigation — Classes → Modules → Assessments —
     plus a global term filter (next to the Academic Year badge) that
     narrows the counts and lists at every level at once. Purely a
     client-side view layer: fetchData() and the API contract are
     completely unaffected by any of this. ── */
  const [navClassId, setNavClassId]   = useState(null);
  const [navCourseId, setNavCourseId] = useState(null);
  /* NEW: there's always exactly one active term now — everything below
     (drill-down counts, the assessments table, and what "New Assessment"
     creates) is scoped to it. Defaults to the first term and hops off a
     term the School Manager has disabled once we know which those are. */
  const [termFilter, setTermFilter]   = useState(TERMS[0]);

  useEffect(() => {
    const disabled = activeYear?.disabled_terms || [];
    if (disabled.includes(termFilter)) {
      const nextOpen = TERMS.find(t => !disabled.includes(t));
      if (nextOpen) setTermFilter(nextOpen);
    }
  }, [activeYear]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Styles ── */
  const card = {
    background: dark ? '#171717' : '#fff',
    border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`,
    borderRadius: 16, padding: 20,
  };
  const inp = {
    width: '100%', padding: '9px 12px', borderRadius: 10, boxSizing: 'border-box',
    border: `1px solid ${dark ? '#333333' : '#d1d5db'}`,
    background: dark ? '#1f1f1f' : '#f9fafb',
    color: dark ? '#e2e8f0' : '#131313', fontSize: 13, outline: 'none',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  };
  const lbl = {
    fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em',
    color: dark ? '#7b839a' : '#6b7280', marginBottom: 4, display: 'block',
  };

  function openConfirm(opts) { setConfirmModal({ open: true, loading: false, ...opts }); }
  function closeConfirm()    { setConfirmModal(prev => ({ ...prev, open: false, loading: false })); }

  /* ── Fetch ── */
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, aRes, yRes] = await Promise.all([
        api.get('/assessment/teacher/courses'),
        api.get('/assessment/teacher/assessments'),
        api.get('/academic-years/active').catch(() => null),
      ]);
      setCourses(cRes.data.courses || []);
      setAssessments(aRes.data.assessments || []);
      if (yRes?.data?.academicYear) setActiveYear(yRes.data.academicYear);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleRefreshClick() {
    setRefreshSpin(true);
    fetchData().finally(() => setTimeout(() => setRefreshSpin(false), 500));
  }

  /* ── Modules filtered by selected class ── */
  /* Checks both new class_ids[] array and legacy class_id field.    */
  const classModules = form.selectedClassId
    ? courses.filter(c => {
        const target = String(form.selectedClassId);
        if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
          if (c.class_ids.some(x => String(x._id || x) === target)) return true;
        }
        const cid = c.class_id?._id || c.class_id;
        return cid && String(cid) === target;
      })
    : [];

  /* ── NEW: generalized "modules assigned to a class" lookup, used by
     the drill-down browser below. Same matching rules as classModules
     above (new class_ids[] array or legacy class_id), just parameterized
     by an arbitrary class id instead of only the create-modal's form
     state, so browsing and the create wizard can't drift apart. ── */
  function modulesForClass(classId) {
    if (!classId) return [];
    const target = String(classId);
    return courses.filter(c => {
      if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
        if (c.class_ids.some(x => String(x._id || x) === target)) return true;
      }
      const cid = c.class_id?._id || c.class_id;
      return cid && String(cid) === target;
    });
  }

  /* ── NEW: term-filtered view of every assessment. 'all' means no
     narrowing — every level below falls back to showing everything. ── */
  const assessmentsInTerm = assessments.filter(a => a.term === termFilter);

  const navClass  = navClassId  ? teacherClasses.find(c => c._id === navClassId) || null : null;
  const navModules = navClassId ? modulesForClass(navClassId) : [];
  const navCourse = navCourseId ? navModules.find(c => String(c._id || c.id) === navCourseId) || null : null;

  /* ── Assessments scoped to whatever level of the drill-down we're
     currently at (class only, class + module, or neither = everything).
     This feeds the stat pills at every level and, once a module is
     selected, the search/sort/status table below. ── */
  const scopedAssessments = assessmentsInTerm.filter(a => {
    if (navClassId && String(a.class_id?._id || a.class_id) !== String(navClassId)) return false;
    if (navCourseId && String(a.course_id?._id || a.course_id) !== String(navCourseId)) return false;
    return true;
  });

  /* ── NEW: assessments for the current class + module across every
     term (ignores termFilter) — used only to tell "nothing has ever
     been created here" apart from "nothing in this particular term". ── */
  const moduleAssessmentsAllTerms = (navClassId && navCourseId)
    ? assessments.filter(a =>
        String(a.class_id?._id || a.class_id) === String(navClassId) &&
        String(a.course_id?._id || a.course_id) === String(navCourseId)
      )
    : [];

  /* ── Duplicate checker: returns true if this type is already used ──
     Checks course_id + class_id + type + term + academic_year, excluding
     the current editingId. A module assigned to several classes can have
     its own independent assessment per class, so the class is part of the
     duplicate check — an assessment created for one class never blocks the
     same type from being created for a different class. */
  function isTypeUsed(typeKey) {
    // Several formative / integrated assessments are allowed in one term;
    // only the comprehensive assessment is limited to one.
    if (typeKey !== 'CA') return false;
    if (!form.selectedClassId || !form.course_id || !form.term || !form.academic_year) return false;
    return assessments.some(a =>
      String(a.course_id?._id || a.course_id) === String(form.course_id) &&
      String(a.class_id?._id || a.class_id) === String(form.selectedClassId) &&
      a.type === typeKey &&
      a.term === form.term &&
      a.academic_year === form.academic_year &&
      (a._id || a.id) !== editingId
    );
  }

  /* ── Open create modal ──
     Only rendered/callable once the teacher has drilled into a class +
     module (the toolbar button doesn't exist otherwise), so both are
     always resolvable here. Term comes straight from the header's term
     selector — there is no per-assessment term choice anymore. */
  function openCreate() {
    setEditingId(null);
    setForm({
      selectedClassId: navClassId || '',
      course_id: navCourseId || '',
      type: '',
      term: termFilter,
      academic_year: currentYearName,
      max_marks: String(courses.find(c => String(c._id || c.id) === String(navCourseId))?.total_marks || 100),
    });
    setShowModal(true);
  }

  /* ── Open edit modal ── */
  function openEdit(a) {
    setEditingId(a._id || a.id);
    const classId = a.class_id?._id || a.class_id || '';
    setForm({
      selectedClassId: String(classId),
      course_id: String(a.course_id?._id || a.course_id || ''),
      type: a.type || '',
      term: a.term || termFilter,
      // The academic year an assessment was created under never changes —
      // this is display-only here, not something the teacher can edit.
      academic_year: a.academic_year || currentYearName,
      max_marks: String(a.max_marks || a.course_id?.total_marks || 100),
    });
    setShowModal(true);
  }

  /* ── Save assessment ── */
  async function saveAssessment() {
    if (savingAssessment) return; // guard against double-submit
    if (!form.selectedClassId) { toast.error('Please select a class'); return; }
    if (!form.course_id)      { toast.error('Please select a module'); return; }
    if (!form.type)           { toast.error('Please select an assessment type'); return; }
    if (!form.term)           { toast.error('Please select a term'); return; }
    if (!form.academic_year)  { toast.error('Please select an academic year'); return; }

    const maxNum = Number(form.max_marks);
    if (!form.max_marks || !Number.isFinite(maxNum) || maxNum <= 0) { toast.error('Enter the maximum marks of this assessment (more than 0)'); return; }

    /* ── Only ONE comprehensive assessment per module/class/term/year.
       Any number of formative / integrated assessments is fine. ── */
    if (form.type === 'CA') {
      const duplicate = assessments.find(a =>
        String(a.course_id?._id || a.course_id) === String(form.course_id) &&
        String(a.class_id?._id || a.class_id) === String(form.selectedClassId) &&
        a.type === 'CA' &&
        a.term === form.term &&
        a.academic_year === form.academic_year &&
        (a._id || a.id) !== editingId
      );
      if (duplicate) {
        toast.error(`A Comprehensive Assessment already exists for this module in ${form.term} ${form.academic_year}. Only one is allowed per term.`);
        return;
      }
    }

    const payload = {
      course_id: form.course_id,
      class_id: form.selectedClassId,
      type: form.type,
      term: form.term,
      academic_year: form.academic_year,
      max_marks: maxNum,
    };
    // Titles are numbered automatically by the server on create
    // ("Formative Assessment", "Formative Assessment 2", …). When editing,
    // keep the current title unless the type itself changed.
    if (editingId) {
      const current = assessments.find(a => (a._id || a.id) === editingId);
      if (current && current.type === form.type) payload.title = current.title;
    }

    setSavingAssessment(true);
    try {
      if (editingId) {
        await api.put('/assessment/teacher/assessments/' + editingId, payload);
        toast.success('Assessment updated');
      } else {
        await api.post('/assessment/teacher/assessments', payload);
        toast.success('Assessment created');
      }
      setShowModal(false);
      fetchData();
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving'); }
    finally { setSavingAssessment(false); }
  }

  /* ── Delete assessment ──
     Only safe to delete while nothing is at stake: not while submitted or
     approved, and not while any mark is still recorded. A REJECTED
     assessment becomes deletable as soon as all its marks are cleared
     (Marks → Clear All → Save Draft). */
  function hasRecordedMarks(a) {
    return (a.marked_count || 0) > 0 || ['submitted', 'approved'].includes(a.submission_status);
  }
  const deleteBlockedReason = (a) => (a.marked_count || 0) > 0
    ? (a.submission_status === 'rejected'
        ? 'Can\'t delete yet — clear all marks first (Marks → Clear All → Save Draft).'
        : 'Can\'t delete — marks have already been recorded for this assessment.')
    : 'Can\'t delete — this assessment has been submitted for review.';
  function confirmDelete(a) {
    if (hasRecordedMarks(a)) {
      toast.error(deleteBlockedReason(a));
      return;
    }
    openConfirm({
      variant: 'danger',
      title: 'Delete Assessment',
      message: `Delete "${a.title}"? This cannot be undone.`,
      confirmText: 'Yes, Delete',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        try {
          await api.delete('/assessment/teacher/assessments/' + (a._id || a.id));
          toast.success('Assessment deleted');
          fetchData();
          closeConfirm();
        } catch (e) {
          toast.error(e.response?.data?.message || 'Error deleting');
          setConfirmModal(prev => ({ ...prev, loading: false }));
        }
      },
    });
  }

  useEffect(() => {
    if (!bulkOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setBulkOpen(false); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [bulkOpen]);

  /* ── Open marks modal ── */
  async function openMarks(a) {
    setMarksLoading(true);
    setMarksModal(null);
    setSortedByPerformance(false);
    setBulkOpen(false);
    setUploadReport(null);
    try {
      const res = await api.get('/assessment/teacher/assessments/' + (a._id || a.id) + '/marks');
      const { assessment, students, submission } = res.data;
      const initMarks = {};
      students.forEach(s => { initMarks[s.student_id] = s.marks ?? ''; });
      setMarksData(initMarks);
      setMarksModal({ assessment, students, submission });
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to load marks'); }
    finally { setMarksLoading(false); }
  }

  /* What the report shows for the chosen mode — shared by the on-screen
     report and the printable copy so they can never disagree. */
  /* Whole-number display for marks: no decimal point, .5 and above rounds up
     (60.8 → 61, 65.6 → 66, 62.4 → 62). The tiny pre-round guards against
     float noise such as 62.4999999 for what is really 62.5. */
  function wholeMark(v) {
    if (v == null || v === '' || Number.isNaN(Number(v))) return '—';
    return String(Math.round(Math.round(Number(v) * 1e6) / 1e6));
  }

  function buildReportView(sm, mode, sortMode = 'performance') {
    const formativeOnly = mode === 'formative';
    // The Integrated assessment only exists in the report when one has been recorded
    // (created) for this module/class/term — otherwise it is not even mentioned.
    const hasIA = sm.assessments.some(a => a.type === 'IA');
    const pctOf = (st) => (formativeOnly ? st.fa_pct : st.result_pct);
    // Order by performance — highest % first, students with no result yet at
    // the bottom, ties broken alphabetically. Equal % share the same rank
    // (1, 2, 2, 4…).
    const byName = (a, b) => (a.name || '').localeCompare(b.name || '');
    const ordered = [...sm.students].sort((a, b) => {
      if (sortMode === 'alphabetical') return byName(a, b);
      const pa = pctOf(a), pb = pctOf(b);
      if (pa == null && pb == null) return byName(a, b);
      if (pa == null) return 1;
      if (pb == null) return -1;
      if (pb !== pa) return pb - pa;
      return byName(a, b);
    });
    // Rank on the exact % (shown with its decimal), so close scores get separate
    // ranks and only identical % share one. In alphabetical order the # column
    // is just the row number.
    const students = ordered.map((st, i) => {
      const p = pctOf(st);
      if (sortMode === 'alphabetical') return { st, rank: i + 1 };
      return { st, rank: p == null ? null : 1 + ordered.filter(o => pctOf(o) != null && pctOf(o) > p).length };
    });
    return {
      formativeOnly,
      hasIA,
      sortMode,
      students,
      label: formativeOnly ? 'Formative assessments only' : (hasIA ? 'Complete report (Formative + Integrated + Comprehensive)' : 'Complete report (Formative + Comprehensive)'),
      assessments: formativeOnly ? sm.assessments.filter(a => a.type === 'FA') : sm.assessments,
      stats: formativeOnly
        ? { class_average_pct: sm.stats.fa_class_average_pct, competent: sm.stats.fa_competent, not_yet_competent: sm.stats.fa_not_yet_competent }
        : { class_average_pct: sm.stats.class_average_pct, competent: sm.stats.competent, not_yet_competent: sm.stats.not_yet_competent },
      pctOf,
      decisionOf: (st) => (formativeOnly ? st.fa_decision : st.decision),
    };
  }

  /* Print / save as PDF: opens a clean printable copy of the report, in the
     mode currently selected (Formative only / Complete). */
  function printSummary() {
    if (!summary) return;
    const view = buildReportView(summary, reportMode, reportSort);
    const mw = summary.course.total_marks;
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const f = (v, d = 1) => (v == null ? '—' : Number(v).toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1'));
    const head = view.assessments.map(a => `<th>${esc(a.title)}<br><small>/${a.max_marks}</small></th>`).join('');
    const summaryCols = view.formativeOnly
      ? `<th>Formative avg<br><small>/${mw}</small></th><th>%</th><th>Decision</th>`
      : `<th>Formative avg<br><small>/${mw}</small></th>${view.hasIA ? `<th>Integrated avg<br><small>/${mw}</small></th>` : ''}<th>Comprehensive<br><small>/${mw}</small></th><th>Term %</th><th>Decision</th>`;
    const rows = view.students.map(({ st, rank }) => {
      const pc = view.pctOf(st);
      const dec = view.decisionOf(st);
      const decCls = dec === 'C' ? 'c' : dec === 'NYC' ? 'nyc' : '';
      const marks = view.assessments.map(a => `<td>${wholeMark(st.scores[a.id]?.marks)}</td>`).join('');
      const tail = view.formativeOnly
        ? `<td>${wholeMark(st.fa_avg)}</td><td><b>${pc == null ? '—' : f(pc) + '%'}</b></td><td class="${decCls}"><b>${dec || '—'}</b></td>`
        : `<td>${wholeMark(st.fa_avg)}</td>${view.hasIA ? `<td>${wholeMark(st.ia_avg)}</td>` : ''}<td>${wholeMark(st.ca)}</td><td><b>${pc == null ? '—' : f(pc) + '%'}</b></td><td class="${decCls}"><b>${dec || '—'}</b></td>`;
      return `<tr><td>${rank ?? '—'}</td><td class="l">${esc(st.name)}</td>${marks}${tail}</tr>`;
    }).join('');
    const note = view.formativeOnly
      ? `Formative avg = (sum of all formative marks × ${mw}) ÷ (sum of all formative maximums). % = Formative avg ÷ ${mw}. Marks are rounded to whole numbers (percentages keep their decimal so ranks stay separate); ${view.sortMode === 'alphabetical' ? 'students are listed alphabetically' : 'students are ranked by performance (highest first)'}.`
      : `Each type's mark = (sum of its marks × ${mw}) ÷ (sum of its maximums). Term % = ${view.hasIA ? `(Formative + Integrated + Comprehensive) ÷ (3 × ${mw})` : `(Formative + Comprehensive) ÷ (2 × ${mw})`}. Marks are rounded to whole numbers (percentages keep their decimal so ranks stay separate); ${view.sortMode === 'alphabetical' ? 'students are listed alphabetically' : 'students are ranked by performance (highest first)'}.`;
    const w = window.open('', '_blank');
    if (!w) { toast.error('Allow pop-ups to print the report'); return; }
    w.document.write(`<!doctype html><html><head><title>${esc(summary.course.name)} – ${esc(summary.term)} ${view.formativeOnly ? 'formative' : 'complete'} marks report</title><style>
      body{font-family:Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0 0 4px}.sub{color:#555;font-size:12px;margin-bottom:6px}
      .mode{display:inline-block;font-size:11px;font-weight:700;color:#1e3a8a;background:#eef2f7;border:1px solid #c7d2e6;border-radius:6px;padding:3px 9px;margin-bottom:12px}
      table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #bbb;padding:5px 6px;text-align:center}th{background:#eef2f7}td.l{text-align:left}
      td.c{color:#15803d}td.nyc{color:#b91c1c}
      small{font-weight:400;color:#555}.note{margin-top:12px;font-size:11px;color:#444;line-height:1.5}@media print{button{display:none}}
    </style></head><body>
      <h1>${esc(summary.course.name)} — Marks Report</h1>
      <div class="sub">${esc(summary.class.name)} · ${esc(summary.term)} · ${esc(summary.academic_year)} · Module weight ${mw} · Passing line ${summary.stats.passing_line}%${view.stats.class_average_pct != null ? ' · Class average ' + view.stats.class_average_pct + '%' : ''} · Competent ${view.stats.competent ?? 0} · Not yet competent ${view.stats.not_yet_competent ?? 0}</div>
      <div class="mode">${esc(view.label)} · ${view.sortMode === 'alphabetical' ? 'Sorted alphabetically' : 'Sorted by performance'}</div>
      <table><thead><tr><th>#</th><th>Student</th>${head}${summaryCols}</tr></thead><tbody>${rows}</tbody></table>
      <div class="note">${note}</div>
      <script>window.onload=function(){window.print()}<\/script></body></html>`);
    w.document.close();
  }

  async function openSummary() {
    if (!navClassId || !navCourseId) return;
    setSummaryLoading(true);
    try {
      const res = await api.get('/assessment/teacher/assessments/marks-summary', {
        params: { course_id: navCourseId, class_id: navClassId, term: termFilter },
      });
      setSummary(res.data);
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to load the marks report'); }
    finally { setSummaryLoading(false); }
  }

  const marksLocked = marksModal?.submission?.status === 'submitted' || marksModal?.submission?.status === 'approved';
  const reportView = summary ? buildReportView(summary, reportMode, reportSort) : null;

  /* ── Marking progress: how many of the loaded students currently have
     a non-blank mark entered in marksData. Drives the progress ring at
     the top of the marks modal and the save/submit guard below. ── */
  const markingProgress = (() => {
    const students = marksModal?.students || [];
    const total = students.length;
    const markedCount = students.filter(s => {
      const v = marksData[s.student_id];
      return v !== '' && v != null;
    }).length;
    const pct = total > 0 ? Math.round((markedCount / total) * 100) : 0;
    const missingStudents = students.filter(s => {
      const v = marksData[s.student_id];
      return v === '' || v == null;
    });
    return { total, markedCount, pct, missingStudents, complete: total > 0 && markedCount === total };
  })();

  /* ── Guard: blocks save/submit until every student has a mark.
     Shows an error modal (reusing ConfirmModal as a single-button alert)
     listing how many / which students are missing marks.
     Returns true if blocked (caller should stop), false if OK to proceed. ── */
  function blockIfIncomplete() {
    if (markingProgress.complete) return false;
    const names = markingProgress.missingStudents.map(s => s.name);
    const preview = names.slice(0, 6).join(', ') + (names.length > 6 ? `, and ${names.length - 6} more` : '');
    openConfirm({
      variant: 'danger',
      title: 'Marks Incomplete',
      message: `${markingProgress.missingStudents.length} of ${markingProgress.total} student${markingProgress.total === 1 ? '' : 's'} still need marks entered before you can submit for review: ${preview}.`,
      confirmText: 'Got it',
      onConfirm: closeConfirm,
    });
    return true;
  }

  /* ── Save marks as draft.
     Saving is always allowed — even with no marks recorded at all — so a
     teacher can clear marks back out (e.g. to delete the assessment, which
     requires zero marks recorded). Only Submit for Review requires every
     student to have a mark (see blockIfIncomplete() in submitMarks below). ── */
  async function saveDraft() {
    setMarksSaving(true);
    try {
      const marks = Object.entries(marksData).map(([student_id, marks]) => ({
        student_id, marks: marks === '' ? null : Math.round(Number(marks)),
      }));
      await api.post('/assessment/teacher/assessments/' + marksModal.assessment._id + '/marks', { marks });
      toast.success('Marks saved as draft');
      fetchData();
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving'); }
    finally { setMarksSaving(false); }
  }

  /* ── Clear all marks (with confirmation).
     Blanks out every student's mark in local state only — nothing is sent
     to the server until the teacher clicks Save Draft or Submit, exactly
     like typing over a mark by hand. Lets a teacher wipe a fully-filled
     sheet in one action instead of clearing each field individually. ── */
  function confirmClearAllMarks() {
    if (!marksModal) return;
    const total = markingProgress.total;
    const filledCount = markingProgress.markedCount;
    if (filledCount === 0) return;
    openConfirm({
      variant: 'danger',
      title: 'Clear All Marks',
      message: `This will clear all ${filledCount} entered mark${filledCount === 1 ? '' : 's'} out of ${total} student${total === 1 ? '' : 's'}. Nothing is saved until you click "Save Draft" afterward, but any unsaved marks currently on screen will be lost. Continue?`,
      confirmText: 'Yes, Clear All',
      onConfirm: () => {
        const cleared = {};
        (marksModal.students || []).forEach(s => { cleared[s.student_id] = ''; });
        setMarksData(cleared);
        toast.success('All marks cleared — click "Save Draft" to make this permanent');
        closeConfirm();
      },
    });
  }

  /* ── Download the fillable Excel template for this assessment.
     Students are listed ascending by name (server-side), with any marks
     already recorded pre-filled in. ── */
  async function downloadTemplate() {
    if (!marksModal?.assessment?._id) return;
    setTemplateDownloading(true);
    try {
      const res = await api.get(
        '/assessment/teacher/assessments/' + marksModal.assessment._id + '/marks/template',
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cls = (marksModal.assessment?.class_id?.name || 'class').replace(/[^a-z0-9]+/gi, '-');
      a.download = `marks-template-${marksModal.assessment.type}-${cls}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      // The blob response may contain a JSON error — try to read it.
      let message = 'Failed to download template';
      if (e.response?.data instanceof Blob) {
        try {
          const text = await e.response.data.text();
          message = JSON.parse(text)?.message || message;
        } catch { /* ignore parse failure, use default message */ }
      } else {
        message = e.response?.data?.message || message;
      }
      toast.error(message);
    } finally { setTemplateDownloading(false); }
  }

  /* ── Upload a filled-in Excel template. On success, the marks table is
     refilled with the uploaded values and re-sorted by performance (marks
     obtained, highest first) as required — the ascending-by-name order is
     only the default before marks are recorded. ── */
  async function handleUploadFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!marksModal?.assessment?._id) return;

    setMarksUploading(true);
    setUploadReport(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post(
        '/assessment/teacher/assessments/' + marksModal.assessment._id + '/marks/upload',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      const { students, updated, message, summary, warnings } = res.data;

      const newMarks = {};
      students.forEach(s => { newMarks[s.student_id] = s.marks ?? ''; });
      setMarksData(newMarks);
      setMarksModal(prev => ({ ...prev, students }));
      setSortedByPerformance(true);
      setUploadReport({ fileName: file.name, summary: summary || null, warnings: warnings || [] });
      toast.success(`${message} — ${updated} mark${updated === 1 ? '' : 's'} applied`);
    } catch (e2) {
      // Whole-file rejection (e.g. marks above the maximum, unknown
      // students): nothing was saved, so the on-screen table is left
      // untouched. Show exactly which rows caused the problem.
      const data = e2.response?.data;
      const baseMessage = e2.response?.status === 413
        ? 'This file is too large to upload (limit about 4 MB). Please compress it or upload a smaller file.'
        : (data?.message || 'Failed to upload marks');
      if (data?.errors?.length > 0) {
        toast.error(
          `${baseMessage}\n${data.errors.slice(0, 5).join('\n')}${data.errors.length > 5 ? `\n…and ${data.errors.length - 5} more` : ''}`,
          { duration: 9000, style: { whiteSpace: 'pre-line', textAlign: 'left' } }
        );
      } else {
        toast.error(baseMessage);
      }
    } finally {
      setMarksUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  /* ── Submit marks ── */
  async function submitMarks() {
    if (blockIfIncomplete()) return;
    openConfirm({
      variant: 'warning',
      title: 'Submit Marks for Review',
      message: 'Once submitted, marks will be locked until an admin reviews them. Are you sure?',
      confirmText: 'Submit for Review',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        try {
          const marks = Object.entries(marksData).map(([student_id, marks]) => ({
            student_id, marks: marks === '' ? null : Math.round(Number(marks)),
          }));
          await api.post('/assessment/teacher/assessments/' + marksModal.assessment._id + '/submit', { marks });
          toast.success('Marks submitted for review');
          closeConfirm();
          setMarksModal(null);
          fetchData();
        } catch (e) {
          toast.error(e.response?.data?.message || 'Error submitting');
          setConfirmModal(prev => ({ ...prev, loading: false }));
        }
      },
    });
  }

  /* ── NEW: derived, client-side-only table view. Search / class filter /
     status filter / column sort. This never touches the API — it only
     narrows or reorders what's already in `assessments`. ── */
  const visibleAssessments = useMemo(() => {
    let rows = [...scopedAssessments];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      rows = rows.filter(a =>
        (a.title || '').toLowerCase().includes(q) ||
        (a.course_id?.name || '').toLowerCase().includes(q) ||
        (a.class_id?.name || '').toLowerCase().includes(q) ||
        (a.type || '').toLowerCase().includes(q)
      );
    }
    if (classFilter !== 'all') {
      rows = rows.filter(a => String(a.class_id?._id || a.class_id) === classFilter);
    }
    if (statusFilter !== 'all') {
      rows = rows.filter(a => a.submission_status === statusFilter);
    }
    if (sortConfig.key) {
      const dir = sortConfig.dir === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        let av, bv;
        switch (sortConfig.key) {
          case 'title':    av = a.title || '';                 bv = b.title || ''; break;
          case 'class':    av = a.class_id?.name || '';         bv = b.class_id?.name || ''; break;
          case 'module':   av = a.course_id?.name || '';        bv = b.course_id?.name || ''; break;
          case 'type':     av = a.type || '';                   bv = b.type || ''; break;
          case 'term':     av = a.term || '';                   bv = b.term || ''; break;
          case 'year':     av = a.academic_year || '';          bv = b.academic_year || ''; break;
          case 'progress': av = a.student_count ? a.marked_count / a.student_count : 0;
                            bv = b.student_count ? b.marked_count / b.student_count : 0; break;
          case 'status':   av = a.submission_status || '';      bv = b.submission_status || ''; break;
          default: av = ''; bv = '';
        }
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }
    return rows;
  }, [assessments, courses, navClassId, navCourseId, termFilter, searchQuery, classFilter, statusFilter, sortConfig]);

  function toggleSort(key) {
    setSortConfig(prev => {
      if (prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return { key: null, dir: 'asc' };
    });
  }

  function SortHeader({ label, sortKey, align = 'left' }) {
    const active = sortConfig.key === sortKey;
    const Icon = !active ? ArrowUpDown : (sortConfig.dir === 'asc' ? ArrowUp : ArrowDown);
    return (
      <th
        onClick={() => toggleSort(sortKey)}
        tabIndex={0}
        role="button"
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') toggleSort(sortKey); }}
        style={{
          padding: '11px 14px', background: dark ? '#1f1f1f' : '#f9fafb',
          color: active ? T.blueBright : (dark ? '#7b839a' : '#6b7280'),
          fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
          textAlign: align, borderBottom: `1px solid ${dark ? '#262626' : '#e5e7eb'}`,
          cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {label} <Icon size={11} style={{ opacity: active ? 1 : 0.5 }} />
        </span>
      </th>
    );
  }

  /* ── NEW: Class tile — level 1 of the drill-down browser. Shows how
     many modules the teacher has in this class and a quick breakdown of
     assessment counts (term-aware via assessmentsInTerm), then opens
     the modules level on click. ── */
  function ClassTile({ cls, index }) {
    const stats = assessmentsInTerm.filter(a => String(a.class_id?._id || a.class_id) === String(cls._id));
    const moduleCount = modulesForClass(cls._id).length;
    const total = stats.length;
    const approved = stats.filter(a => a.submission_status === 'approved').length;
    const pending = stats.filter(a => a.submission_status === 'draft' || a.submission_status === 'submitted').length;
    const palette = TILE_PALETTE[index % TILE_PALETTE.length];
    return (
      <button
        type="button"
        className="ta-tile ta-card-enter"
        onClick={() => { setNavClassId(cls._id); setNavCourseId(null); }}
        style={{ animationDelay: `${index * 0.05}s`, position: 'relative', border: 'none', padding: 0, borderRadius: 18, background: 'transparent' }}
      >
        <div className="ta-tile-glow" style={{ background: `linear-gradient(135deg, ${palette.grad[0]}, ${palette.grad[1]})`, filter: 'blur(16px)' }} />
        <div style={{ position: 'relative', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, borderRadius: 18, overflow: 'hidden', background: dark ? '#171717' : '#fff' }}>
          <div style={{ padding: '18px 18px 14px', background: `linear-gradient(135deg, ${palette.grad[0]}, ${palette.grad[1]})`, position: 'relative', overflow: 'hidden' }}>
            <School size={68} color="rgba(255,255,255,0.13)" style={{ position: 'absolute', right: -12, bottom: -16, transform: 'rotate(-8deg)' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
              <div style={{ width: 38, height: 38, borderRadius: 11, flexShrink: 0, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <School size={18} color="#fff" />
              </div>
              <div style={{ minWidth: 0, textAlign: 'left' }}>
                <p className="ta-display" style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cls.name}</p>
                <p style={{ margin: '2px 0 0', fontSize: 11, color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>{moduleCount} module{moduleCount === 1 ? '' : 's'} assigned</p>
              </div>
            </div>
          </div>
          <div style={{ padding: '14px 18px 16px', textAlign: 'left' }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 7, background: palette.soft, color: palette.solid }}>{total} assessment{total === 1 ? '' : 's'}</span>
              {approved > 0 && <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 7, background: `${T.green}16`, color: T.green }}>{approved} approved</span>}
              {pending > 0 && <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 7, background: `${T.amber}16`, color: T.amber }}>{pending} pending</span>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: palette.solid }}>View modules</span>
              <ArrowRight size={14} className="ta-tile-arrow" color={palette.solid} />
            </div>
          </div>
        </div>
      </button>
    );
  }

  /* ── NEW: Module tile — level 2 of the drill-down browser. Shows a
     per-status breakdown of assessments in this module (term-aware),
     then opens the assessments table for this class + module. ── */
  function ModuleTile({ course, index }) {
    const courseId = String(course._id || course.id);
    const stats = assessmentsInTerm.filter(a =>
      String(a.class_id?._id || a.class_id) === String(navClassId) &&
      String(a.course_id?._id || a.course_id) === courseId
    );
    const total = stats.length;
    const draft = stats.filter(a => a.submission_status === 'draft').length;
    const submitted = stats.filter(a => a.submission_status === 'submitted').length;
    const approved = stats.filter(a => a.submission_status === 'approved').length;
    const rejected = stats.filter(a => a.submission_status === 'rejected').length;
    const palette = TILE_PALETTE[(index + 1) % TILE_PALETTE.length];
    return (
      <button
        type="button"
        className="ta-tile ta-card-enter"
        onClick={() => setNavCourseId(courseId)}
        style={{ animationDelay: `${index * 0.05}s`, position: 'relative', textAlign: 'left', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, borderRadius: 16, padding: 16, background: dark ? '#171717' : '#fff' }}
      >
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 11, flexShrink: 0, background: `linear-gradient(135deg, ${palette.grad[0]}, ${palette.grad[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <BookOpen size={17} color="#fff" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            {course.code && <div style={{ fontSize: 9.5, fontWeight: 800, color: palette.solid, letterSpacing: '0.06em', marginBottom: 2 }}>{course.code}</div>}
            <p className="ta-display" style={{ margin: 0, fontSize: 14, fontWeight: 800, color: dark ? '#e8ecf4' : '#131313', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{course.name}</p>
            <p style={{ margin: '2px 0 8px', fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>{course.category || 'Module'}</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: palette.soft, color: palette.solid }}>{total} total</span>
              {draft > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#9ca3af18', color: '#9ca3af' }}>{draft} draft</span>}
              {submitted > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: `${T.amber}16`, color: T.amber }}>{submitted} submitted</span>}
              {approved > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: `${T.green}16`, color: T.green }}>{approved} approved</span>}
              {rejected > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: `${T.red}16`, color: T.red }}>{rejected} rejected</span>}
            </div>
          </div>
          <ArrowRight size={15} className="ta-tile-arrow" color={dark ? '#5b6377' : '#9ca3af'} style={{ marginTop: 10, flexShrink: 0 }} />
        </div>
      </button>
    );
  }


  /* ══════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════ */
  return (
    <div className="ta-root">
      <style>{GLOBAL_KEYFRAMES}</style>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 13,
            background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: `0 6px 18px ${T.navy}55`,
            animation: 'floatIcon 4s ease-in-out infinite',
          }}>
            <FileText size={21} color="#fff" />
          </div>
          <div>
            <h1 className="ta-display" style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: '-0.01em', color: dark ? '#f1f5f9' : '#131313' }}>
              My Assessments
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: dark ? '#7b839a' : '#6b7280' }}>
              Create and manage assessments for your assigned modules
            </p>
          </div>
        </div>
        <div className="ta-toolbar" style={{
          display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap',
          padding: 5, borderRadius: 18,
          background: dark ? 'linear-gradient(180deg, #151926, #10131c)' : 'linear-gradient(180deg, #fff, #f8fafc)',
          border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`,
          boxShadow: dark ? 'inset 0 1px 0 rgba(255,255,255,0.03), 0 8px 24px rgba(0,0,0,0.25)' : '0 4px 14px rgba(15,23,42,0.05)',
        }}>
          {/* Academic year — fixed by the School Manager, shown for
              context only. */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 13,
            color: T.blueBright, fontSize: 12.5, fontWeight: 700, cursor: 'default',
          }}>
            <span style={{ width: 22, height: 22, borderRadius: 7, background: `${T.blueBright}1c`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Clock size={12} />
            </span>
            {currentYearName}
          </div>

          <div style={{ width: 1, alignSelf: 'stretch', margin: '6px 2px', background: dark ? '#232a3d' : '#e5e7eb' }} />

          {/* Term selector — the single source of truth for which term
              everything below (drill-down counts, table, new-assessment
              creation) is scoped to. */}
          <div className="ta-term-track" style={{ background: dark ? '#0d0f18' : '#f1f5f9', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
            {TERMS.map(t => {
              const active = termFilter === t;
              const closed = (activeYear?.disabled_terms || []).includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  className="ta-term-pill"
                  onClick={() => setTermFilter(t)}
                  disabled={closed}
                  style={{
                    border: 'none', padding: '7px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
                    background: active ? `linear-gradient(135deg, ${T.navy}, ${T.blueBright})` : 'transparent',
                    color: active ? '#fff' : closed ? (dark ? '#3d4256' : '#c7cbd4') : (dark ? '#8891a5' : '#6b7280'),
                    boxShadow: active ? `0 4px 14px ${T.navy}66, inset 0 1px 0 rgba(255,255,255,0.15)` : 'none',
                    display: 'flex', alignItems: 'center', gap: 6,
                    cursor: closed ? 'not-allowed' : 'pointer',
                    opacity: closed ? 0.55 : 1,
                    transform: active ? 'translateY(-0.5px)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <CalendarDays size={12} />
                  {t}
                </button>
              );
            })}
          </div>

          <div style={{ width: 1, alignSelf: 'stretch', margin: '6px 2px', background: dark ? '#232a3d' : '#e5e7eb' }} />

          {/* Refresh — icon-only, spins on click */}
          <button
            className="ta-btn ta-icon-btn"
            onClick={handleRefreshClick}
            title="Refresh"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36,
              borderRadius: 12, border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`, background: dark ? '#1a1a1a' : '#fff',
              color: dark ? '#8891a5' : '#6b7280', cursor: 'pointer', flexShrink: 0,
            }}
          >
            <RefreshCw size={14} style={{ animation: refreshSpin ? 'spin 0.6s linear' : 'none' }} />
          </button>

          {/* New Assessment — only exists once a module is actually
              open; there's nothing sensible to create otherwise, so it
              doesn't take up space until then. */}
          {navClassId && navCourseId && (
            <button
              className="ta-btn"
              onClick={openSummary}
              disabled={summaryLoading}
              title="All marks recorded for this module this term, with averages and percentages"
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 14px', borderRadius: 13, border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`, background: dark ? '#1a1a1a' : '#fff', color: dark ? '#e2e8f0' : '#404040', fontSize: 13, fontWeight: 700, cursor: summaryLoading ? 'default' : 'pointer', marginLeft: 2 }}
            >
              <BarChart3 size={14} /> {summaryLoading ? 'Loading…' : 'Marks Report'}
            </button>
          )}
          {navClassId && navCourseId && (
            <button
              className="ta-btn"
              onClick={openCreate}
              style={{
                position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 8,
                padding: '9px 18px 9px 8px', borderRadius: 13, border: 'none', marginLeft: 2,
                background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`,
                color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                boxShadow: `0 6px 18px ${T.navy}5c, inset 0 1px 0 rgba(255,255,255,0.18)`,
              }}
            >
              <span style={{ width: 24, height: 24, borderRadius: 8, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Plus size={14} />
              </span>
              New Assessment
            </button>
          )}
        </div>
      </div>

      {/* ── Breadcrumb — All Classes → [Class] → [Module] ── */}
      {navClassId && (
        <div className="ta-step-enter" style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 18, flexWrap: 'wrap', padding: 4, borderRadius: 13, background: dark ? '#12151f' : '#f8fafc', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, width: 'fit-content' }}>
          <button
            className="ta-btn ta-crumb"
            onClick={() => { setNavClassId(null); setNavCourseId(null); }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', padding: '7px 12px', borderRadius: 9, fontSize: 12, fontWeight: 700, color: dark ? '#8891a5' : '#6b7280', cursor: 'pointer' }}
          >
            <Home size={12} /> All Classes
          </button>
          <ChevronRight size={13} color={dark ? '#3a4258' : '#d1d5db'} />
          <button
            className="ta-btn ta-crumb"
            onClick={() => setNavCourseId(null)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, border: 'none', padding: '7px 12px', borderRadius: 9, fontSize: 12, fontWeight: 700, cursor: 'pointer',
              background: navCourseId ? 'transparent' : `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`,
              color: navCourseId ? (dark ? '#8891a5' : '#6b7280') : '#fff',
              boxShadow: navCourseId ? 'none' : `0 3px 10px ${T.navy}4c`,
            }}
          >
            <School size={12} /> {navClass?.name || 'Class'}
          </button>
          {navCourseId && (
            <>
              <ChevronRight size={13} color={dark ? '#3a4258' : '#d1d5db'} />
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, fontSize: 12, fontWeight: 700, background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`, color: '#fff', boxShadow: `0 3px 10px ${T.navy}4c` }}>
                <BookOpen size={12} /> {navCourse?.name || 'Module'}
              </span>
            </>
          )}
        </div>
      )}

      {/* ── Stat cards — scoped to whatever level of the drill-down you're
          currently at (and to the term filter above). Clicking one also
          jumps the status filter straight to it — a quick way to scan
          "how many are still pending review" without opening the dropdown. ── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 22 }}>
        {[
          { label: 'Total',     key: 'all',       val: scopedAssessments.length,                                                    color: T.navy,      Icon: FileText },
          { label: 'Draft',     key: 'draft',     val: scopedAssessments.filter(a => a.submission_status === 'draft').length,     color: '#9ca3af',   Icon: Edit2 },
          { label: 'Submitted', key: 'submitted', val: scopedAssessments.filter(a => a.submission_status === 'submitted').length, color: T.amber,     Icon: Send },
          { label: 'Approved',  key: 'approved',  val: scopedAssessments.filter(a => a.submission_status === 'approved').length,  color: T.green,     Icon: CheckCircle },
          { label: 'Rejected',  key: 'rejected',  val: scopedAssessments.filter(a => a.submission_status === 'rejected').length,  color: T.red,       Icon: XCircle },
        ].map((s, i) => {
          const active = statusFilter === s.key;
          return (
            <button
              key={s.label}
              type="button"
              className="ta-card-enter ta-stat-card"
              onClick={() => setStatusFilter(active ? 'all' : s.key)}
              style={{
                animationDelay: `${i * 0.05}s`, position: 'relative', overflow: 'hidden', textAlign: 'left',
                padding: '13px 18px 13px 16px', borderRadius: 14, minWidth: 118,
                background: active ? s.color + '14' : (dark ? '#171717' : '#fff'),
                border: `1.5px solid ${active ? s.color + '80' : (dark ? '#262626' : '#e5e7eb')}`,
                cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8,
              }}
            >
              <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: s.color, opacity: active ? 1 : 0.35 }} />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="ta-mono" style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}><AnimatedNumber value={s.val} /></span>
                <span style={{ width: 26, height: 26, borderRadius: 8, background: s.color + '1c', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <s.Icon size={13} color={s.color} />
                </span>
              </div>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: dark ? '#7b839a' : '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════
          LEVEL 1 — Classes
      ══════════════════════════════════════════════════════════ */}
      {!navClassId ? (
        loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 16 }}>
            {[0, 1, 2].map(i => (
              <div key={i} style={{ borderRadius: 18, overflow: 'hidden', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                <div className="ta-skel" style={{ height: 82, background: dark ? '#1c2233' : '#eef0f4' }} />
                <div style={{ padding: 16 }}>
                  <div className="ta-skel" style={{ height: 10, width: '60%', borderRadius: 6, marginBottom: 10, background: dark ? '#1c2233' : '#eef0f4' }} />
                  <div className="ta-skel" style={{ height: 10, width: '40%', borderRadius: 6, background: dark ? '#1c2233' : '#eef0f4' }} />
                </div>
              </div>
            ))}
          </div>
        ) : teacherClasses.length === 0 ? (
          <div className="ta-card-enter" style={{ ...card, textAlign: 'center', padding: 60 }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', animation: 'floatIcon 3.5s ease-in-out infinite' }}><School size={28} color="#fff" /></div>
            <p className="ta-display" style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 16, margin: '0 0 6px' }}>No Classes Assigned</p>
            <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: 0 }}>Ask your admin to assign you modules and classes to get started.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 16 }}>
            {teacherClasses.map((cls, i) => <ClassTile key={cls._id} cls={cls} index={i} />)}
          </div>
        )
      ) : !navCourseId ? (
        /* ══════════════════════════════════════════════════════════
            LEVEL 2 — Modules in the selected class
        ══════════════════════════════════════════════════════════ */
        navModules.length === 0 ? (
          <div className="ta-card-enter" style={{ ...card, textAlign: 'center', padding: 60 }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: `linear-gradient(135deg, ${T.teal}, ${T.tealBright})`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}><BookOpen size={28} color="#fff" /></div>
            <p className="ta-display" style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 16, margin: '0 0 6px' }}>No Modules Here</p>
            <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: 0 }}>You have no modules assigned for {navClass?.name || 'this class'}.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 14 }}>
            {navModules.map((c, i) => <ModuleTile key={c._id || c.id} course={c} index={i} />)}
          </div>
        )
      ) : (
        /* ══════════════════════════════════════════════════════════
            LEVEL 3 — Assessments in the selected class + module
        ══════════════════════════════════════════════════════════ */
        <>
          {/* ── Search + status filter — unified toolbar ── */}
          {!loading && moduleAssessmentsAllTerms.length > 0 && (
            <div style={{
              display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16,
              padding: 8, borderRadius: 15, background: dark ? '#12151f' : '#f8fafc', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`,
            }}>
              <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 200, maxWidth: 320 }}>
                <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: dark ? '#5b6377' : '#9ca3af' }} />
                <input
                  className="ta-input-focus"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search title, type…"
                  style={{ ...inp, background: dark ? '#0d0f18' : '#fff', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, paddingLeft: 34, paddingRight: searchQuery ? 30 : 12 }}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', color: dark ? '#7b839a' : '#9ca3af', display: 'flex' }}>
                    <XSmall size={14} />
                  </button>
                )}
              </div>

              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ ...inp, width: 'auto', minWidth: 140, background: dark ? '#0d0f18' : '#fff', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>

              {(searchQuery.trim() || statusFilter !== 'all') && (
                <button
                  onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                  className="ta-btn"
                  style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '9px 13px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#0d0f18' : '#fff', color: dark ? '#7b839a' : '#6b7280', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Filter size={12} /> Clear filters
                </button>
              )}

              <span style={{ fontSize: 11.5, fontWeight: 700, color: dark ? '#5b6377' : '#9ca3af', marginLeft: 'auto', padding: '0 6px' }}>
                {visibleAssessments.length} of {scopedAssessments.length}
              </span>
            </div>
          )}

          {loading ? (
            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['Assessment', 'Progress', 'Status', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#7b839a' : '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'left', borderBottom: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[0, 1, 2].map(i => <SkeletonRow key={i} dark={dark} i={i} />)}
                  </tbody>
                </table>
              </div>
            </div>
          ) : moduleAssessmentsAllTerms.length === 0 ? (
            <div className="ta-card-enter" style={{ ...card, textAlign: 'center', padding: 60 }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', animation: 'floatIcon 3.5s ease-in-out infinite' }}><FileText size={28} color="#fff" /></div>
              <p className="ta-display" style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 16, margin: '0 0 6px' }}>No Assessments Yet</p>
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 0 20px' }}>Create the first assessment for {navCourse?.name || 'this module'} in {navClass?.name || 'this class'}.</p>
              <button className="ta-btn" onClick={openCreate} style={{ padding: '9px 20px', borderRadius: 10, border: 'none', background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                <Plus size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />New Assessment
              </button>
            </div>
          ) : scopedAssessments.length === 0 ? (
            /* ── Nothing for this module in the selected term. ── */
            <div className="ta-card-enter" style={{ ...card, textAlign: 'center', padding: '56px 40px' }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: dark ? '#1f1f1f' : '#f3f4f6', border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}><Inbox size={26} color={dark ? '#5b6377' : '#9ca3af'} /></div>
              <p className="ta-display" style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 16, margin: '0 0 6px' }}>No assessment created in this term</p>
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 0 24px' }}>Nothing exists yet for {navCourse?.name || 'this module'} in <strong style={{ color: dark ? '#c4c9d4' : '#404040' }}>{termFilter}</strong>.</p>
              <button
                className="ta-btn"
                onClick={openCreate}
                style={{
                  position: 'relative', overflow: 'hidden', display: 'inline-flex', alignItems: 'center', gap: 9,
                  padding: '13px 28px', borderRadius: 14, border: 'none',
                  background: `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`,
                  color: '#fff', fontSize: 14, fontWeight: 800, cursor: 'pointer',
                  boxShadow: `0 10px 28px ${T.navy}66`,
                }}
              >
                <span style={{ width: 24, height: 24, borderRadius: 8, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Plus size={14} />
                </span>
                New Assessment
              </button>
            </div>
          ) : visibleAssessments.length === 0 ? (
            <div className="ta-card-enter" style={{ ...card, textAlign: 'center', padding: 50 }}>
              <Search size={30} color={dark ? '#3a4258' : '#d1d5db'} style={{ marginBottom: 12 }} />
              <p style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 700, fontSize: 15, margin: '0 0 4px' }}>No matches</p>
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 0 16px', fontSize: 13 }}>Try a different search term or clear your filters.</p>
              <button onClick={() => { setSearchQuery(''); setStatusFilter('all'); }} className="ta-btn" style={{ padding: '8px 16px', borderRadius: 9, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: 'transparent', color: dark ? '#e2e8f0' : '#404040', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Clear filters
              </button>
            </div>
          ) : (
            <div style={{ ...card, padding: 0, overflow: 'hidden', borderRadius: 18, boxShadow: dark ? '0 12px 32px rgba(0,0,0,0.28)' : '0 8px 24px rgba(15,23,42,0.06)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <SortHeader label="Assessment" sortKey="title" />
                      <SortHeader label="Progress" sortKey="progress" />
                      <SortHeader label="Status" sortKey="status" />
                      <th style={{ padding: '11px 14px', background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#7b839a' : '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'left', borderBottom: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAssessments.map((a, i) => {
                      const isLocked = a.submission_status === 'submitted' || a.submission_status === 'approved';
                      const progressPct = a.student_count > 0 ? Math.round((a.marked_count / a.student_count) * 100) : 0;
                      const typeMeta = ASSESSMENT_TYPES.find(t => t.key === a.type);
                      const statusAccent = { draft: '#9ca3af', submitted: T.amber, approved: T.green, rejected: T.red }[a.submission_status] || '#9ca3af';
                      return (
                        <tr
                          key={a._id || a.id}
                          className="ta-row-enter ta-row"
                          style={{ animationDelay: `${Math.min(i, 10) * 0.035}s`, position: 'relative', background: i % 2 === 0 ? 'transparent' : (dark ? '#ffffff04' : '#fafafa'), borderBottom: `1px solid ${dark ? '#262626' : '#f1f5f9'}` }}
                          onMouseEnter={e => { e.currentTarget.style.background = dark ? '#1f1f1f88' : '#f4f7ff'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : (dark ? '#ffffff04' : '#fafafa'); }}
                        >
                          <td style={{ padding: '12px 14px 12px 18px', position: 'relative' }}>
                            <div style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 3, borderRadius: 2, background: statusAccent, opacity: 0.7 }} />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              {typeMeta && (
                                <span title={typeMeta.label} style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 9, background: `${typeMeta.color}18`, border: `1px solid ${typeMeta.color}35`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, color: typeMeta.color }}>
                                  {a.type}
                                </span>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, color: dark ? '#e8ecf4' : '#131313' }}>{a.title} <span className="ta-mono" style={{ fontWeight: 600, fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>· out of {a.max_marks}</span></div>
                                {a.review_note && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, padding: '3px 8px', borderRadius: 6, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
                                    <AlertCircle size={10} color={T.red} />
                                    <span style={{ fontSize: 11, color: T.red }}>{a.review_note}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '11px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                              <ProgressRing pct={progressPct} size={30} stroke={3.5} dark={dark} />
                              <span className="ta-mono" style={{ fontSize: 11, fontWeight: 600, color: dark ? '#7b839a' : '#6b7280', whiteSpace: 'nowrap' }}>{a.marked_count}/{a.student_count}</span>
                              {progressPct === 100 && <Sparkles size={12} color={T.gold} className="ta-sparkle" />}
                            </div>
                          </td>
                          <td style={{ padding: '11px 14px' }}><StatusBadge status={a.submission_status} /></td>
                          <td style={{ padding: '11px 14px' }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button className="ta-btn ta-icon-btn" onClick={() => openMarks(a)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 8, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#404040', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                <Users size={11} /> Marks
                              </button>
                              {a.is_shared && (
                                <button className="ta-btn ta-icon-btn" onClick={() => setAttemptsModal(a)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 8, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#404040', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                  <BarChart3 size={11} /> Results
                                </button>
                              )}
                              {!isLocked && (
                                <>
                                  <button className="ta-btn ta-icon-btn" onClick={() => openEdit(a)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 8, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#404040', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                    <Edit2 size={11} /> Edit
                                  </button>
                                  {hasRecordedMarks(a) ? (
                                    <button
                                      disabled
                                      title={deleteBlockedReason(a)}
                                      className="ta-icon-btn"
                                      style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 8, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1a1a1a' : '#f3f4f6', color: dark ? '#4a5568' : '#9ca3af', fontSize: 11, fontWeight: 600, cursor: 'not-allowed' }}
                                    >
                                      <Lock size={11} /> Delete
                                    </button>
                                  ) : (
                                    <button className="ta-btn ta-icon-btn" onClick={() => confirmDelete(a)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 11px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.07)', color: T.red, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                      <Trash2 size={11} /> Delete
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════════
          CREATE / EDIT ASSESSMENT MODAL — step wizard
          Class + module are resolved *before* this modal opens (drill-down
          browser, or the assessment being edited) — so by default the
          wizard only asks what's actually still undecided: Term → Type.
          The class/module picker is kept, just collapsed behind a
          "Change" action, for the rare case neither was pre-selected.
      ══════════════════════════════════════════════════════════ */}
      {/* ── Marks report: themed cards, pass-rate donut, class chart and ranking table ── */}
      {summary && reportView && (
        <MarksReportModal summary={summary} reportView={reportView} mode={reportMode} setMode={setReportMode}
          sort={reportSort} setSort={setReportSort} onPrint={printSummary} onClose={() => setSummary(null)} />
      )}

      {showModal && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setShowModal(false); }}
          style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(8,11,20,0.75)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, animation: 'fadeIn 0.18s ease' }}
        >
          <div className="ta-card-enter" style={{ width: 540, borderRadius: 24, background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`, padding: 0, boxShadow: `0 40px 90px rgba(6,10,20,0.5), 0 0 0 1px ${T.navy}14`, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

            {/* Modal header — gradient banner */}
            <div style={{
              position: 'relative', padding: '26px 28px 20px', flexShrink: 0, overflow: 'hidden',
              background: `linear-gradient(135deg, ${T.navyDeep}, ${T.navy} 55%, ${T.blueBright})`,
            }}>
              <div style={{ position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14), transparent 70%)' }} />
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 13 }}>
                <div style={{ width: 44, height: 44, borderRadius: 13, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, backdropFilter: 'blur(6px)' }}>
                  <FileText size={19} color="#fff" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 className="ta-display" style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>
                    {editingId ? 'Edit Assessment' : 'New Assessment'}
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'rgba(255,255,255,0.72)' }}>
                    {editingId ? 'Update the assessment type' : `Creating for ${form.term || 'the selected term'} — just pick a type`}
                  </p>
                </div>
                {form.academic_year && (
                  <div title="Current academic year — set by your School Manager" style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, flexShrink: 0,
                    background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.22)', backdropFilter: 'blur(6px)',
                  }}>
                    <CalendarDays size={12} color="#fff" />
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', whiteSpace: 'nowrap' }}>{form.academic_year}</span>
                  </div>
                )}
                <button className="ta-btn" onClick={() => setShowModal(false)} style={{ border: 'none', background: 'rgba(255,255,255,0.14)', borderRadius: 9, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <X size={16} color="#fff" />
                </button>
              </div>
            </div>

            <div style={{ padding: '24px 28px 28px', overflowY: 'auto' }}>

              {/* ── Context strip — class, module, and term are all
                  already decided by this point (drill-down browser +
                  the term selected up in the header), so they're shown
                  as read-only context, never re-picked in here. ── */}
              {(() => {
                const selClass  = teacherClasses.find(c => c._id === form.selectedClassId);
                const selModule = classModules.find(c => String(c._id || c.id) === form.course_id);
                if (!selClass || !selModule) return null;
                return (
                  <div className="ta-step-enter" style={{
                    display: 'flex', alignItems: 'stretch', marginBottom: 22, borderRadius: 14,
                    border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`, background: dark ? '#171b28' : '#f8fafc',
                    overflow: 'hidden',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '13px 14px', flex: 1.1, minWidth: 0 }}>
                      <div style={{ width: 30, height: 30, borderRadius: 9, background: `${T.blueBright}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <School size={14} color={T.blueBright} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: dark ? '#5b6377' : '#9ca3af' }}>Class</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: dark ? '#e2e8f0' : '#131313', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selClass.name}</div>
                      </div>
                    </div>
                    <div style={{ width: 1, background: dark ? '#232a3d' : '#e5e7eb', flexShrink: 0 }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '13px 14px', flex: 1.6, minWidth: 0 }}>
                      <div style={{ width: 30, height: 30, borderRadius: 9, background: `${T.tealBright}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <BookOpen size={14} color={T.tealBright} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: dark ? '#5b6377' : '#9ca3af' }}>Module</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: dark ? '#e2e8f0' : '#131313', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {selModule.name} <span className="ta-mono" style={{ fontWeight: 500, color: dark ? '#7b839a' : '#9ca3af' }}>· {selModule.total_marks || 100} marks</span>
                        </div>
                      </div>
                    </div>
                    <div style={{ width: 1, background: dark ? '#232a3d' : '#e5e7eb', flexShrink: 0 }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '13px 14px', flex: 0.8, minWidth: 0 }}>
                      <div style={{ width: 30, height: 30, borderRadius: 9, background: `${T.goldBright}1c`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <CalendarDays size={14} color={T.gold} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: dark ? '#5b6377' : '#9ca3af' }}>Term</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: dark ? '#e2e8f0' : '#131313', whiteSpace: 'nowrap' }}>{form.term}</div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* ── Assessment type — the one thing left to decide.
                  Duplicate guard still checks against class + module +
                  term + academic year under the hood, just nothing here
                  is user-editable anymore. ── */}
              <div className="ta-step-enter">
                <label style={lbl}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <FileText size={11} /> Assessment Type *
                    <span style={{ fontSize: 10, fontStyle: 'italic', textTransform: 'none', letterSpacing: 0 }}>(sets title automatically)</span>
                  </span>
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {ASSESSMENT_TYPES.map(t => {
                    const selected   = form.type === t.key;
                    const alreadyUsed = isTypeUsed(t.key);
                    return (
                      <button
                        key={t.key}
                        type="button"
                        className="ta-option-card"
                        onClick={() => !alreadyUsed && setForm(f => ({ ...f, type: t.key }))}
                        disabled={alreadyUsed}
                        style={{
                          padding: '12px 14px', borderRadius: 11,
                          cursor: alreadyUsed ? 'not-allowed' : 'pointer',
                          textAlign: 'left',
                          border: `2px solid ${selected ? t.color : (dark ? '#333333' : '#e5e7eb')}`,
                          background: selected ? t.color + '12' : alreadyUsed ? (dark ? '#0f0f0f' : '#f3f4f6') : 'transparent',
                          display: 'flex', alignItems: 'center', gap: 12,
                          opacity: alreadyUsed ? 0.55 : 1,
                        }}
                      >
                        <span style={{ minWidth: 30, textAlign: 'center', fontSize: 10, fontWeight: 800, padding: '3px 7px', borderRadius: 6, background: t.color + '20', color: t.color, border: `1px solid ${t.color}40`, flexShrink: 0 }}>{t.key}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: selected ? 800 : 500, color: selected ? t.color : (dark ? '#e2e8f0' : '#404040') }}>{t.label}</div>
                          <div style={{ fontSize: 11, color: alreadyUsed ? T.red : (dark ? '#7b839a' : '#9ca3af'), marginTop: 1 }}>
                            {alreadyUsed
                              ? `⚠ Only one per term — already created · ${form.term} · ${form.academic_year}`
                              : t.desc}
                          </div>
                        </div>
                        {selected    && <CheckCircle size={16} color={t.color} className="ta-check-pop" style={{ flexShrink: 0 }} />}
                        {alreadyUsed && <span style={{ fontSize: 10, fontWeight: 800, color: T.red, flexShrink: 0, whiteSpace: 'nowrap' }}>Used</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Maximum marks — the teacher decides what this assessment is
                    out of; the system converts it onto the module weight. */}
                {form.type && (() => {
                  const mw = Number(classModules.find(c => String(c._id || c.id) === form.course_id)?.total_marks || 100);
                  const mx = Number(form.max_marks);
                  return (
                    <div className="ta-step-enter" style={{ marginTop: 14 }}>
                      <label style={lbl}>Maximum marks of this assessment *</label>
                      <input
                        type="number" min="1" step="any" inputMode="decimal"
                        value={form.max_marks}
                        onChange={e => setForm(f => ({ ...f, max_marks: e.target.value }))}
                        placeholder="e.g. 20, 50, 100"
                        style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 10, fontSize: 14, fontWeight: 700, border: `1.5px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1a1a1a' : '#fff', color: dark ? '#e2e8f0' : '#131313', outline: 'none' }}
                      />
                      <div style={{ marginTop: 6, fontSize: 11.5, color: dark ? '#7b839a' : '#6b7280', lineHeight: 1.5 }}>
                        {mx > 0
                          ? <>Marks are entered out of <strong>{mx}</strong> and converted to the module weight (<strong>{mw}</strong>). Several {form.type === 'CA' ? '' : 'assessments of this type can be recorded in one term — their marks are combined: (total marks × module weight) ÷ total maximum.'}{form.type === 'CA' ? 'Only one comprehensive assessment is allowed per term.' : ''}</>
                          : 'Enter what this assessment is marked out of.'}
                      </div>
                    </div>
                  );
                })()}

                {/* Auto-title preview */}
                {form.type && (
                  <div className="ta-step-enter" style={{ marginTop: 10, padding: '9px 12px', borderRadius: 10, background: dark ? '#1f1f1f' : '#f0f9ff', border: `1px solid ${dark ? '#333333' : '#bae6fd'}`, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <FileText size={12} color="#0369a1" />
                    <span style={{ fontSize: 12, color: dark ? '#7b839a' : '#0369a1' }}>
                      Title: <strong style={{ color: dark ? '#e2e8f0' : '#0c4a6e' }}>{ASSESSMENT_TYPES.find(t => t.key === form.type)?.label}</strong> <span style={{ opacity: 0.75 }}>(numbered automatically if you add more)</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Modal footer */}
              <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
                <button className="ta-btn" onClick={() => setShowModal(false)} disabled={savingAssessment} style={{ flex: 1, padding: '11px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#94a3b8' : '#6b7280', fontSize: 13, fontWeight: 600, cursor: savingAssessment ? 'default' : 'pointer', opacity: savingAssessment ? 0.6 : 1 }}>
                  Cancel
                </button>
                <button
                  className="ta-btn"
                  onClick={saveAssessment}
                  disabled={!form.course_id || !form.type || !form.term || !form.max_marks || savingAssessment}
                  style={{
                    flex: 2, padding: '11px', borderRadius: 10, border: 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    background: (!form.course_id || !form.type || !form.term || !form.max_marks || savingAssessment)
                      ? (dark ? '#333333' : '#e5e7eb')
                      : `linear-gradient(135deg, ${T.navy}, ${T.blueBright})`,
                    color: (!form.course_id || !form.type || !form.term)
                      ? (dark ? '#4a5568' : '#9ca3af')
                      : savingAssessment ? '#fff' : '#fff',
                    fontSize: 13, fontWeight: 700,
                    cursor: (!form.course_id || !form.type || !form.term || savingAssessment) ? 'not-allowed' : 'pointer',
                    boxShadow: (!form.course_id || !form.type || !form.term || savingAssessment) ? 'none' : `0 4px 14px ${T.navy}59`,
                  }}
                >
                  {savingAssessment && <RefreshCw size={14} style={{ animation: 'spin 0.6s linear infinite' }} />}
                  {savingAssessment
                    ? (editingId ? 'Saving…' : 'Creating…')
                    : (editingId ? 'Save Changes' : 'Create Assessment')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          MARKS MODAL
      ══════════════════════════════════════════════════════════ */}
      {(marksModal || marksLoading) && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setMarksModal(null); }}
          style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(8,11,20,0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, animation: 'fadeIn 0.18s ease' }}
        >
          <div className="mm-root ta-card-enter" style={{ width: 760, maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', borderRadius: 28, background: 'var(--mm-modal)', color: 'var(--mm-ink)', border: '1px solid var(--mm-line)', boxShadow: 'var(--mm-modal-shadow)', overflow: 'hidden' }}>
            <style>{MM_THEME_CSS}</style>
            {marksLoading ? (
              <div style={{ textAlign: 'center', padding: 60 }}>
                <div style={{ width: 36, height: 36, border: `3px solid ${T.navy}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
                <p style={{ color: dark ? '#7b839a' : '#9ca3af' }}>Loading marks…</p>
              </div>
            ) : (
              <>
                {/* ── Fixed top section: title/ring, bulk-entry, marking
                    progress. Stays in place while the roster below scrolls,
                    so you never lose track of who's still missing a mark. ── */}
                <div style={{ flexShrink: 0, padding: '22px 28px 14px', borderBottom: '1px solid var(--mm-line)', background: 'var(--mm-page)', position: 'relative', zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
                    {!marksLocked && (
                      <ProgressRing pct={markingProgress.pct} size={56} stroke={5} dark={dark} showLabel />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <h3 className="ta-display" style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--mm-ink)' }}>{marksModal.assessment?.title}</h3>
                      <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, color: 'var(--mm-muted)' }}>Module: <strong style={{ color: 'var(--mm-ink)' }}>{marksModal.assessment?.course_id?.name}</strong></span>
                        <span style={{ fontSize: 12, color: 'var(--mm-muted)' }}>{marksModal.assessment?.term} · {marksModal.assessment?.academic_year}</span>
                        <span style={{ fontSize: 12, color: 'var(--mm-muted)' }}>Max: <strong style={{ color: 'var(--mm-ink)' }}>{marksModal.assessment?.max_marks}</strong></span>
                        <StatusBadge status={marksModal.submission?.status} />
                      </div>
                      {marksModal.submission?.review_note && (
                        <div style={{ marginTop: 8, padding: '7px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                          <AlertCircle size={13} color={T.red} style={{ flexShrink: 0, marginTop: 1 }} />
                          <span style={{ fontSize: 12, color: T.red }}><strong>Admin note:</strong> {marksModal.submission.review_note}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {!marksLocked && (
                      <button className="ta-btn" onClick={() => setBulkOpen(true)} title="Upload a marks file (Excel, PDF or Word)"
                        style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 7, padding: '9px 14px', borderRadius: 14, border: 'none', background: 'linear-gradient(135deg, #ea580c, #c2410c)', color: '#fff', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', boxShadow: '0 12px 22px -12px #ea580c' }}>
                        <FileSpreadsheet size={15} /> Bulk entry
                        {uploadReport?.summary && (uploadReport.summary.unmatched?.length > 0 || uploadReport.summary.zeroed?.length > 0 || uploadReport.summary.noMark?.length > 0) && (
                          <span title="The last upload has notes to review" style={{ position: 'absolute', top: -4, right: -4, width: 12, height: 12, borderRadius: '50%', background: '#f59e0b', border: '2px solid var(--mm-page)' }} />
                        )}
                      </button>
                    )}
                    <button className="ta-btn" onClick={() => setMarksModal(null)} aria-label="Close" style={{ border: '1px solid var(--mm-line)', background: 'var(--mm-soft2)', borderRadius: '50%', width: 38, height: 38, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--mm-ink)' }}>
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* ── Marking progress (one slim row, so the roster keeps the space) ── */}
                {!marksLocked && (
                  <div className={markingProgress.complete ? 'ta-mastery-badge' : ''}
                    title={markingProgress.complete ? 'Every student has a mark' : `${markingProgress.total - markingProgress.markedCount} student(s) still need a mark before you can submit for review. You can still save a draft.`}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 14px', borderRadius: 16, ...MM_CARD, ...(markingProgress.complete ? { border: `1px solid ${tintOf('var(--mm-ok)', 45)}` } : {}) }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 800, color: markingProgress.complete ? 'var(--mm-ok)' : 'var(--mm-ink)', whiteSpace: 'nowrap' }}>
                      {markingProgress.complete ? <Sparkles size={14} className="ta-sparkle" /> : <Users size={14} style={{ color: '#ea580c' }} />}
                      {markingProgress.complete ? 'All marked' : 'Progress'}
                    </span>
                    <div style={{ flex: 1, height: 8, borderRadius: 6, background: 'var(--mm-track)', overflow: 'hidden', minWidth: 40 }}>
                      <div style={{ height: '100%', width: markingProgress.pct + '%', background: markingProgress.complete ? 'var(--mm-ok)' : 'linear-gradient(90deg, #ea580c, #fb923c)', borderRadius: 6, transition: 'width 0.4s' }} />
                    </div>
                    <span className="ta-mono" style={{ fontSize: 12, fontWeight: 800, color: markingProgress.complete ? 'var(--mm-ok)' : 'var(--mm-ink)', whiteSpace: 'nowrap' }}>
                      {markingProgress.markedCount}/{markingProgress.total} · {markingProgress.pct}%
                    </span>
                    <button className="ta-btn" onClick={confirmClearAllMarks} disabled={markingProgress.markedCount === 0}
                      title="Clear every mark entered for this assessment"
                      style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 10,
                        border: `1px solid ${markingProgress.markedCount === 0 ? 'var(--mm-line)' : tintOf('var(--mm-bad)', 40)}`,
                        background: markingProgress.markedCount === 0 ? 'transparent' : tintOf('var(--mm-bad)', 10),
                        color: markingProgress.markedCount === 0 ? 'var(--mm-muted)' : 'var(--mm-bad)',
                        fontSize: 11, fontWeight: 700, cursor: markingProgress.markedCount === 0 ? 'not-allowed' : 'pointer', opacity: markingProgress.markedCount === 0 ? 0.5 : 1 }}>
                      <Eraser size={12} /> Clear
                    </button>
                  </div>
                )}

                {marksLocked && (
                  <div style={{ marginBottom: 0, padding: '10px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertCircle size={14} color={T.amber} />
                    <span style={{ fontSize: 12, color: T.amber, fontWeight: 600 }}>
                      Marks are locked — this assessment has been {marksModal.submission?.status}. Contact admin to unlock.
                    </span>
                  </div>
                )}
                </div>

                {/* ── Scrollable middle section: only the roster scrolls.
                    Everything above (title, ring, bulk entry, progress)
                    and everything below (Save/Submit) stays fixed in view. ── */}
                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 28px', background: 'var(--mm-page)' }}>
                {sortedByPerformance && (
                  <div className="ta-slide-in" style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 12,
                    padding: '4px 10px', borderRadius: 999,
                    fontSize: 11, fontWeight: 700, color: 'var(--mm-accent-text)',
                    background: tintOf('#ea580c', 12), border: `1px solid ${tintOf('#ea580c', 30)}`,
                  }}>
                    <TrendingUp size={13} /> Sorted by performance (highest marks first) after upload
                  </div>
                )}

                <div style={{ overflowX: 'auto', borderRadius: 20, ...MM_CARD }}>
                  <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                    <thead>
                      <tr>
                        {['#', 'Student', 'Marks', `Out of ${marksModal.assessment?.max_marks}`, 'Result'].map(h => (
                          <th key={h} style={{ padding: '11px 14px', background: 'var(--mm-soft2)', color: 'var(--mm-muted)', fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', textAlign: 'left', borderBottom: '1px solid var(--mm-line)', position: 'sticky', top: 0, zIndex: 1 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(marksModal.students || []).map((s, i) => {
                        const raw = marksData[s.student_id];
                        const num = raw === '' || raw == null ? null : Number(raw);
                        const max = marksModal.assessment?.max_marks || 100;
                        const pct = num != null ? Math.min(Math.round((num / max) * 100), 100) : null;
                        const missing = raw === '' || raw == null;
                        const over = num != null && num > max;
                        const cell = { padding: '10px 14px', borderBottom: '1px solid var(--mm-line)' };
                        const stat = pct == null ? 'var(--mm-muted)' : pct >= 70 ? 'var(--mm-ok)' : pct >= 50 ? 'var(--mm-warn)' : 'var(--mm-bad)';
                        return (
                          <tr key={s.student_id} className="mr-row ta-row">
                            <td style={{ ...cell, fontSize: 12, fontWeight: 700, color: 'var(--mm-muted)', width: 40 }}>{i + 1}</td>
                            <td style={{ ...cell }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span style={{ width: 32, height: 32, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: 'var(--mm-accent-text)', background: 'rgba(234,88,12,0.12)', flexShrink: 0 }}>{nameInitials(s.name)}</span>
                                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--mm-ink)' }}>{s.name}</span>
                                {!marksLocked && missing && (
                                  <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--mm-bad)', background: tintOf('var(--mm-bad)', 12), border: `1px solid ${tintOf('var(--mm-bad)', 32)}`, padding: '2px 7px', borderRadius: 999 }}>Missing</span>
                                )}
                              </div>
                            </td>
                            <td style={cell}>
                              <input
                                className="ta-input-focus ta-mono"
                                type="number"
                                min={0}
                                max={max}
                                step={1}
                                value={raw ?? ''}
                                disabled={marksLocked}
                                onChange={e => setMarksData(prev => ({ ...prev, [s.student_id]: e.target.value }))}
                                onBlur={e => {
                                  // Marks are whole numbers: .5 and above rounds up.
                                  const v = e.target.value;
                                  if (v === '' || Number.isNaN(Number(v))) return;
                                  const rounded = String(Math.round(Number(v)));
                                  if (rounded !== v) setMarksData(prev => ({ ...prev, [s.student_id]: rounded }));
                                }}
                                style={{
                                  width: 88, padding: '7px 11px', borderRadius: 12,
                                  border: `1.5px solid ${over ? 'var(--mm-bad)' : (missing && !marksLocked ? 'var(--mm-warn)' : 'var(--mm-line)')}`,
                                  background: 'var(--mm-soft)',
                                  color: 'var(--mm-ink)', fontSize: 13.5, fontWeight: 700, outline: 'none',
                                  opacity: marksLocked ? 0.6 : 1,
                                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                                }}
                              />
                            </td>
                            <td style={{ ...cell, fontSize: 12, color: 'var(--mm-muted)' }}>{max}</td>
                            <td style={{ ...cell, minWidth: 130 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                <div style={{ flex: 1, height: 7, borderRadius: 4, background: 'var(--mm-track)', overflow: 'hidden', minWidth: 54 }}>
                                  <div style={{ height: '100%', width: `${pct || 0}%`, background: stat, borderRadius: 4, transition: 'width 0.25s' }} />
                                </div>
                                <span className="ta-mono" style={{ fontSize: 12.5, fontWeight: 800, color: stat, width: 40, textAlign: 'right' }}>{pct != null ? pct + '%' : '—'}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </div>

                {/* ── Fixed bottom section: Save/Submit always reachable,
                    never pushed off-screen by a long roster. ── */}
                {!marksLocked && (
                  <div style={{ flexShrink: 0, display: 'flex', gap: 10, padding: '16px 28px 24px', borderTop: '1px solid var(--mm-line)', background: 'var(--mm-page)' }}>
                    <button className="ta-btn" onClick={saveDraft} disabled={marksSaving}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px', borderRadius: 16, border: '1px solid var(--mm-line)', background: 'var(--mm-soft2)', color: 'var(--mm-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      <Save size={15} /> {marksSaving ? 'Saving…' : 'Save draft'}
                    </button>
                    <button className="ta-btn" onClick={submitMarks} disabled={marksSaving}
                      style={{ flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px', borderRadius: 16, border: 'none', background: 'linear-gradient(135deg, #ea580c, #c2410c)', color: '#fff', fontSize: 13.5, fontWeight: 800, cursor: 'pointer', boxShadow: '0 14px 28px -14px #ea580c' }}>
                      <Send size={15} /> Submit for review
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          BULK ENTRY — opened from the marks header so the roster keeps the room
      ══════════════════════════════════════════════════════════ */}
      {marksModal && bulkOpen && !marksLocked && createPortal(
        <div className="mm-root" onMouseDown={e => { if (e.target === e.currentTarget) setBulkOpen(false); }}
          style={{ position: 'fixed', inset: 0, zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.62)', backdropFilter: 'blur(4px)' }}>
          <style>{MM_THEME_CSS}</style>
          <div role="dialog" aria-modal="true" aria-label="Bulk entry"
            style={{ width: 600, maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', borderRadius: 28, background: 'var(--mm-modal)', color: 'var(--mm-ink)', border: '1px solid var(--mm-line)', boxShadow: 'var(--mm-modal-shadow)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 22px 14px', borderBottom: '1px solid var(--mm-line)', background: 'var(--mm-page)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #ea580c, #c2410c)', boxShadow: '0 10px 20px -10px #ea580c', color: '#fff', flexShrink: 0 }}>
                <FileSpreadsheet size={21} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 className="ta-display" style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Bulk entry</h3>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--mm-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {marksModal.assessment?.title} · out of {marksModal.assessment?.max_marks}
                </p>
              </div>
              <button className="ta-btn" onClick={() => setBulkOpen(false)} aria-label="Close bulk entry"
                style={{ border: '1px solid var(--mm-line)', background: 'var(--mm-soft2)', borderRadius: '50%', width: 36, height: 36, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--mm-ink)', flexShrink: 0 }}>
                <X size={15} />
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 22px', background: 'var(--mm-page)', display: 'grid', gap: 14, alignContent: 'start' }}>
              <div style={{ padding: '16px', borderRadius: 20, ...MM_CARD }}>
                <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--mm-muted)' }}>
                  Upload a marks list in <strong style={{ color: 'var(--mm-ink)' }}>any layout</strong> — Excel, PDF or Word. Names are matched automatically, in any order.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                  <button className="ta-btn" onClick={() => fileInputRef.current?.click()} disabled={marksUploading}
                    style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px 18px', borderRadius: 16, border: 'none', background: marksUploading ? 'var(--mm-track)' : 'linear-gradient(135deg, #ea580c, #c2410c)', color: marksUploading ? 'var(--mm-muted)' : '#fff', fontSize: 13.5, fontWeight: 800, cursor: marksUploading ? 'default' : 'pointer', boxShadow: marksUploading ? 'none' : '0 14px 26px -14px #ea580c' }}>
                    <Upload size={16} /> {marksUploading ? 'Reading file…' : 'Upload marks file'}
                  </button>
                  <button className="ta-btn" onClick={downloadTemplate} disabled={templateDownloading}
                    style={{ flex: '1 1 160px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px 16px', borderRadius: 16, background: 'var(--mm-soft2)', border: '1px solid var(--mm-line)', color: 'var(--mm-ink)', fontSize: 13, fontWeight: 700, cursor: templateDownloading ? 'default' : 'pointer', opacity: templateDownloading ? 0.6 : 1 }}>
                    <Download size={15} /> {templateDownloading ? 'Preparing…' : 'Excel template'}
                  </button>
                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv,.pdf,.docx,.doc" onChange={handleUploadFile} style={{ display: 'none' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                  {['XLSX', 'XLS', 'CSV', 'PDF', 'DOCX'].map(t => (
                    <span key={t} style={{ fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 8, background: 'var(--mm-soft2)', color: 'var(--mm-muted)' }}>{t}</span>
                  ))}
                  <span style={{ fontSize: 11, color: 'var(--mm-muted)' }}>· up to about 4 MB</span>
                </div>
              </div>

              <div style={{ padding: '14px 16px', borderRadius: 20, ...MM_CARD, display: 'grid', gap: 9 }}>
                <p style={{ margin: 0, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--mm-muted)' }}>How it works</p>
                {[
                  ['Names are searched in the file, in any order, next to their marks.', 'var(--mm-ok)', CheckCircle2],
                  ['A student not found in the file is recorded as 0.', 'var(--mm-bad)', AlertCircle],
                  ['A name that matches nobody is reported — everyone else is still uploaded.', 'var(--mm-warn)', AlertTriangle],
                  [`A mark above ${marksModal.assessment?.max_marks} stops the upload — nothing is saved.`, 'var(--mm-bad)', AlertCircle],
                  ['With several marks columns, the one with the same maximum is used.', 'var(--mm-fa)', Info],
                ].map(([text, color, Icon]) => (
                  <div key={text} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--mm-ink)' }}>
                    <Icon size={14} style={{ color, flexShrink: 0, marginTop: 2 }} /> <span>{text}</span>
                  </div>
                ))}
              </div>

                {uploadReport && uploadReport.summary && (() => {
                  const sm = uploadReport.summary;
                  const list = (arr, n = 8) => arr.slice(0, n).join(', ') + (arr.length > n ? ` and ${arr.length - n} more` : '');
                  const row = (color, Icon, title, body) => (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '9px 12px', borderRadius: 14, background: tintOf(color, 11), border: `1px solid ${tintOf(color, 30)}` }}>
                      <Icon size={15} style={{ color, flexShrink: 0, marginTop: 2 }} />
                      <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--mm-ink)' }}>
                        <strong style={{ color }}>{title}</strong> {body}
                      </div>
                    </div>
                  );
                  const allGood = !sm.unmatched?.length && !sm.zeroed?.length && !sm.noMark?.length && !sm.duplicates?.length;
                  return (
                    <div className="ta-slide-in" style={{ padding: '14px 16px', borderRadius: 20, ...MM_CARD }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, fontWeight: 800, color: 'var(--mm-ink)', minWidth: 0 }}>
                          <span style={{ width: 30, height: 30, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--mm-ok)', background: tintOf('var(--mm-ok)', 14), flexShrink: 0 }}><CheckCircle2 size={16} /></span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block' }}>{sm.matched} of {sm.total} students found</span>
                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--mm-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{uploadReport.fileName}</span>
                          </span>
                        </span>
                        <button className="ta-btn" onClick={() => setUploadReport(null)} aria-label="Dismiss"
                          style={{ border: '1px solid var(--mm-line)', background: 'var(--mm-soft2)', cursor: 'pointer', color: 'var(--mm-ink)', width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <X size={13} />
                        </button>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {sm.column && row('var(--mm-fa)', Info, `Marks column used: out of ${sm.column.max}.`,
                          sm.column.ignored?.length
                            ? `The file also has ${sm.column.ignored.length === 1 ? 'a column' : 'columns'} out of ${sm.column.ignored.join(', ')} — ignored, because this assessment is out of ${sm.column.max}.`
                            : 'It matches this assessment.')}
                        {sm.column?.ambiguous && row('var(--mm-warn)', AlertTriangle, 'Several columns are out of ' + sm.column.max + '.', 'The first one was used — check the marks below.')}
                        {sm.unmatched?.length > 0 && row('var(--mm-warn)', AlertTriangle, `Names of ${list(sm.unmatched.map(u => u.name), 6)} not match`,
                          'any student of this class — those rows were not uploaded. Check the spelling, then upload again.')}
                        {sm.zeroed?.length > 0 && row('var(--mm-bad)', AlertCircle, `${sm.zeroed.length} student${sm.zeroed.length === 1 ? '' : 's'} not found in the file — recorded as 0:`, list(sm.zeroed))}
                        {sm.noMark?.length > 0 && row('var(--mm-bad)', AlertCircle, 'No readable mark for', `${list(sm.noMark)} — recorded as 0.`)}
                        {sm.duplicates?.length > 0 && row('var(--mm-ia)', Info, 'Listed more than once (first mark used):', list(sm.duplicates))}
                        {allGood && !sm.column && (
                          <span style={{ fontSize: 12, color: 'var(--mm-ok)', fontWeight: 700 }}>Every student was found and their marks were filled in.</span>
                        )}
                      </div>
                    </div>
                  );
                })()}

            </div>

            <div style={{ padding: '14px 22px 20px', borderTop: '1px solid var(--mm-line)', background: 'var(--mm-page)' }}>
              <button className="ta-btn" onClick={() => setBulkOpen(false)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px', borderRadius: 16, border: 'none', background: uploadReport ? 'linear-gradient(135deg, #ea580c, #c2410c)' : 'var(--mm-soft2)', color: uploadReport ? '#fff' : 'var(--mm-ink)', fontSize: 13.5, fontWeight: 800, cursor: 'pointer', boxShadow: uploadReport ? '0 14px 26px -14px #ea580c' : 'none' }}>
                {uploadReport ? 'View the marks' : 'Close'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <ConfirmModal
        open={confirmModal.open}
        onClose={closeConfirm}
        onConfirm={confirmModal.onConfirm}
        loading={confirmModal.loading}
        variant={confirmModal.variant}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText="Cancel"
      />

      {attemptsModal && (
        <AssessmentAttemptsModal
          assessment={attemptsModal}
          onClose={() => setAttemptsModal(null)}
        />
      )}
    </div>
  );
}