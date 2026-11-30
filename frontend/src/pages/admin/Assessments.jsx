import { useState, useEffect, useLayoutEffect, useCallback, useRef, Fragment } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import ConfirmModal from '../../components/common/ConfirmModal';
import AdminDisciplinePanel from '../../components/admin/AdminDisciplinePanel';
import {
  BookOpen, Plus, Edit2, Trash2, UserCheck, BarChart2, X, Search,
  GraduationCap, FileText, Users, Printer, ChevronRight, ChevronDown, Award,
  TrendingUp, Hash, School, User2, Calendar, Target, Settings,
  Save, Image, AlignLeft, Phone, Mail, Globe, MapPin, Building2,
  CheckCircle2, Sparkles, Download, Eye, RefreshCw, ClipboardCheck,
  CheckCircle, XCircle, Clock, Filter, UploadCloud, Lock, Unlock, ShieldCheck,
} from 'lucide-react';

/* ─────────── Constants ─────────── */
const TERMS = ['Term 1', 'Term 2', 'Term 3'];
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [
  `${CURRENT_YEAR - 1}-${CURRENT_YEAR}`,
  `${CURRENT_YEAR}-${CURRENT_YEAR + 1}`,
  `${CURRENT_YEAR + 1}-${CURRENT_YEAR + 2}`,
];

const MODULE_CATEGORIES     = ['Complementary modules', 'General modules', 'Specific modules'];
const ALL_MODULE_CATEGORIES = ['Complementary modules', 'General modules', 'Specific modules', 'Elective Non Examinable'];

const ASSESSMENT_TYPES = [
  { key: 'FA', label: 'Formative Assessment',     short: 'FA', color: '#3b82f6' },
  { key: 'IA', label: 'Integrated Assessment',    short: 'IA', color: '#10b981' },
  { key: 'CA', label: 'Comprehensive Assessment', short: 'CA', color: '#c2410c' },
];

// Synthetic bucket id for courses with no teacher_id assigned yet (Course.teacher_id
// can be null) — see teachersForClassId/modulesForClassTeacher below.
const UNASSIGNED_TEACHER_ID = '__unassigned__';

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const DEFAULT_REPORT_CONFIG = {
  schoolName: 'EDUPLA Academy',
  schoolMotto: 'Excellence Through Knowledge',
  schoolAddress: 'KG 123 Street, Kigali, Rwanda',
  schoolPhone: '+250 788 000 000',
  schoolEmail: 'info@edupla.ac.rw',
  schoolWebsite: 'www.edupla.ac.rw',
  schoolLogoUrl: '',
  managerName: 'School Manager',
  managerTitle: 'School Principal',
  footerNote: "Module Weight = Module's learning hours = Credit × 10. Passing Line: 70% for Specific modules; 50% for General and Complementary modules. Module Annual Average: (Average of Integrated A + Average of Comprehensive A) / number of assessed terms.",
  primaryColor: '#c2410c',
  accentColor:  '#7c2d12',
  termLabel:    '2nd TERM',
  academicYear: `${CURRENT_YEAR}-${CURRENT_YEAR + 1}`,
  republic:  'REPUBLIC OF RWANDA',
  ministry:  'MINISTRY OF EDUCATION',
  district:  'DISTRICT RUHANGO',
};

/* ─────────── Helpers ─────────── */
function pctColor(pct) {
  if (pct == null) return '#404040';
  if (pct >= 70)   return '#059669';
  if (pct >= 50)   return '#b45309';
  return '#dc2626';
}

function calcPct(obtained, max) {
  if (max == null || max <= 0 || obtained == null) return null;
  return Math.min(Math.round((obtained / max) * 100), 100);
}

function getGrade(obtained, max) {
  const pct = Math.min((obtained / max) * 100, 100);
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  return 'F';
}

// Rwandan TVET RTQF passing lines: Specific modules require 70% to be
// Competent; General and Complementary modules (and anything else, e.g.
// Elective Non Examinable) require 50%.
function passingLineForCategory(category) {
  return category === 'Specific modules' ? 70 : 50;
}

function getRwandanDecision(pct, category) {
  if (pct == null) return '—';
  return pct >= passingLineForCategory(category) ? 'C' : 'NYC';
}

/* ─────────── ID helper ───────────
 * Normalizes an id that might arrive as a raw string, a Mongo ObjectId
 * (already a string once JSON-serialized, but sometimes still wrapped),
 * or a populated object ({ _id, id, ... }). Every id comparison in this
 * file should go through this so string/object mismatches never silently
 * break a lookup (this was the root cause of class rosters looking empty
 * even when students existed). */
function idStr(x) {
  if (x == null) return null;
  if (typeof x === 'object') return String(x._id || x.id || '') || null;
  return String(x);
}

/* ─────────── Responsive helper ───────────
 * Inline styles (used everywhere in this file) always win over external CSS,
 * so we can't rely on plain @media queries to reflow grids/columns. Instead,
 * components read the viewport width via this hook and switch their layout
 * (grid columns, sidebar stacking, etc.) in JS. */
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= breakpoint : false));
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [breakpoint]);
  return isMobile;
}

function GradeBadge({ grade }) {
  const color =
    grade === 'A+' || grade === 'A' ? '#10b981'
    : grade === 'B' ? '#3b82f6'
    : grade === 'C' ? '#f59e0b'
    : grade === 'D' ? '#c2410c'
    : grade === 'F' ? '#ef4444'
    : '#9ca3af';
  return (
    <span style={{
      fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 7,
      background: color + '22', color, border: '1px solid ' + color + '44',
    }}>{grade}</span>
  );
}

function TypeBadge({ type }) {
  const found = ASSESSMENT_TYPES.find(t => t.key === type);
  const color = found?.color || '#9ca3af';
  const label = found?.label || type;
  return (
    <span title={label} style={{
      fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
      background: color + '20', color, border: '1px solid ' + color + '40',
    }}>{type}</span>
  );
}

/* Small pill used on the class/teacher drill-down cards to surface a status
 * count at a glance. Renders nothing for a zero count so cards don't get
 * cluttered with "0 Rejected" style noise. */
function StatPill({ color, label, value, icon: Icon }) {
  if (!value) return null;
  return (
    <span className="msub-stat-pill" style={{ '--pill-color': color }}>
      <span className="msub-stat-pill-dot" />
      {Icon && <Icon size={10} />}
      <span style={{ fontWeight: 800 }}>{value}</span> {label}
    </span>
  );
}

/* ─────────── Scope selector (Academic Year / Term) header card ───────────
 * A fully custom dropdown rather than a native <select> — native option
 * lists render with the OS/browser's own colors (typically dark text on a
 * near-white background) which we can't reliably restyle cross-browser, so
 * on a dark theme like this one the popup ends up looking washed-out and
 * barely readable. Building our own floating menu gives full control over
 * colors, hover states, and the selected-item highlight, and keeps the
 * "this is clickable" affordance (gradient fill + chevron) consistent with
 * the closed state. */
function ScopeSelectorCard({ icon: Icon, colorFrom, colorTo, value, displayValue, onChange, options, label, title, dark }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onDocPointerDown(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    function onKeyDown(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onDocPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="assess-scope-card"
        style={{
          position: 'relative', padding: '9px 18px', borderRadius: 14, cursor: 'pointer',
          background: `linear-gradient(135deg, ${colorFrom}, ${colorTo})`,
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: open ? `0 10px 22px ${colorFrom}66` : `0 6px 16px ${colorFrom}4d`,
          display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 128,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {Icon && <Icon size={13} color="rgba(255,255,255,0.9)" />}
          <span style={{ fontSize: 14, fontWeight: 800, color: '#fff', lineHeight: 1.2, whiteSpace: 'nowrap' }}>{displayValue}</span>
          <ChevronDown size={13} color="rgba(255,255,255,0.85)" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease' }} />
        </div>
        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.85)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 2 }}>
          {label}
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="assess-scope-menu"
          style={{
            position: 'absolute', top: 'calc(100% + 8px)', left: 0, minWidth: 180, zIndex: 50,
            background: dark ? '#1a1a1a' : '#ffffff',
            border: `1px solid ${dark ? '#2f3650' : '#e5e7eb'}`,
            borderRadius: 12, boxShadow: '0 16px 34px rgba(0,0,0,0.4)', overflow: 'hidden',
            padding: 5,
          }}
        >
          {options.map(opt => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`assess-scope-menu-item${selected ? '' : ' assess-scope-menu-item--idle'}`}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                  width: '100%', padding: '9px 12px', borderRadius: 8, marginBottom: 2,
                  fontSize: 13, fontWeight: selected ? 800 : 600, textAlign: 'left', whiteSpace: 'nowrap',
                  background: selected ? `linear-gradient(135deg, ${colorFrom}, ${colorTo})` : 'transparent',
                  color: selected ? '#fff' : (dark ? '#dbe1ee' : '#2e2e2e'),
                  border: 'none', cursor: 'pointer',
                }}
              >
                {opt.label}
                {selected && <CheckCircle2 size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─────────── Report Config Storage ───────────
 * The report header (school name, address, manager, etc) is stored server-side
 * per admin account, so it's shared across devices/browsers instead of living
 * only in this one browser's localStorage. */
async function fetchReportConfig() {
  try {
    const res = await api.get('/admin/report-config');
    return { ...DEFAULT_REPORT_CONFIG, ...res.data.reportConfig };
  } catch {
    return { ...DEFAULT_REPORT_CONFIG };
  }
}
async function persistReportConfig(cfg) {
  const res = await api.put('/admin/report-config', cfg);
  return { ...DEFAULT_REPORT_CONFIG, ...res.data.reportConfig };
}

/* ─────────── Category helpers ─────────── */
function catBadge(cat, dark = false) {
  // Light surfaces get deep, saturated tones; dark surfaces get lighter tones
  // of the same hues so the badge text, dot and border stay readable on both.
  const light = {
    'Complementary modules':   { bg: '#f9731618', border: '#f9731640', text: '#c2410c', dot: '#c2410c' },
    'General modules':         { bg: '#05966918', border: '#05966940', text: '#065f46', dot: '#059669' },
    'Specific modules':        { bg: '#2563eb18', border: '#2563eb40', text: '#1d4ed8', dot: '#2563eb' },
    'Elective Non Examinable': { bg: '#a21caf18', border: '#a21caf40', text: '#86198f', dot: '#a21caf' },
  };
  const night = {
    'Complementary modules':   { bg: '#fb923c24', border: '#fb923c66', text: '#fdba74', dot: '#fb923c' },
    'General modules':         { bg: '#34d39922', border: '#34d39966', text: '#6ee7b7', dot: '#34d399' },
    'Specific modules':        { bg: '#60a5fa26', border: '#60a5fa70', text: '#93c5fd', dot: '#60a5fa' },
    'Elective Non Examinable': { bg: '#e879f922', border: '#e879f966', text: '#f0abfc', dot: '#e879f9' },
  };
  const set = dark ? night : light;
  return set[cat] || set['Complementary modules'];
}

/* ══════════════════════════════════════════════════════════════════════
   MULTI-CLASS PICKER — tag-style pill selector used in the course modal
══════════════════════════════════════════════════════════════════════ */
function MultiClassPicker({ classes, selectedIds, onChange, dark }) {
  const inputSt = {
    width: '100%', padding: '9px 12px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#d1d5db'}`,
    background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#131313', fontSize: 13, outline: 'none', boxSizing: 'border-box',
  };

  const available = classes.filter(c => !selectedIds.includes(c._id || c.id));

  function add(id) {
    if (id && !selectedIds.includes(id)) onChange([...selectedIds, id]);
  }
  function remove(id) {
    onChange(selectedIds.filter(x => x !== id));
  }

  return (
    <div>
      {/* Selected pills */}
      {selectedIds.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {selectedIds.map(id => {
            const cls = classes.find(c => (c._id || c.id) === id);
            if (!cls) return null;
            return (
              <span key={id} style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                padding: '4px 10px', borderRadius: 20,
                background: 'rgba(194, 65, 12,0.10)', border: '1px solid rgba(194, 65, 12,0.30)',
                fontSize: 12, fontWeight: 700, color: '#c2410c',
              }}>
                <School size={11} />
                {cls.name}
                <button
                  type="button"
                  onClick={() => remove(id)}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '0 0 0 2px', color: '#c2410c', display: 'flex', alignItems: 'center', lineHeight: 1 }}
                  title={`Remove ${cls.name}`}
                >
                  <X size={11} />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={() => onChange([])}
            style={{ padding: '4px 10px', borderRadius: 20, border: '1px solid rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.06)', fontSize: 11, fontWeight: 600, color: '#ef4444', cursor: 'pointer' }}
          >
            Clear all
          </button>
        </div>
      )}

      {/* Dropdown to add more */}
      <select
        value=""
        onChange={e => { add(e.target.value); e.target.value = ''; }}
        style={inputSt}
      >
        <option value="">
          {available.length === 0
            ? selectedIds.length > 0 ? 'All classes assigned' : 'No classes available'
            : `Add a class… (${available.length} remaining)`}
        </option>
        {available.map(c => (
          <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>
        ))}
      </select>

      {selectedIds.length === 0 && (
        <p style={{ margin: '5px 0 0', fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>
          No classes assigned. Use the dropdown above to assign one or more.
        </p>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   STUDENT SEARCH BOX — type-to-filter student picker used across Reports.
   Works in two modes:
     - "single": picks exactly one student (Single Student report)
     - "multi" : picks one at a time and hands each pick to onSelect,
                 letting the caller keep its own selected-list state
                 (Class Report → optional per-student filter)
   `students` should already be pre-scoped (e.g. only the selected class),
   so search always happens *within* whatever class is currently active.
══════════════════════════════════════════════════════════════════════ */
function StudentSearchBox({
  students, mode = 'single', value = '', onSelect, onClear,
  excludeIds = [], showAllOption = false, onSelectAll,
  placeholder = 'Search student by name…', dark, disabled = false,
}) {
  const [query, setQuery]   = useState('');
  const [open, setOpen]     = useState(false);
  const wrapRef  = useRef(null);
  const inputRef = useRef(null);

  const selected = mode === 'single' ? students.find(s => (s._id || s.id) === value) : null;

  useEffect(() => {
    function onClickOutside(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const pool = mode === 'multi' ? students.filter(s => !excludeIds.includes(s._id || s.id)) : students;
  const q = query.trim().toLowerCase();
  const filtered = q ? pool.filter(s => (s.name || '').toLowerCase().includes(q)) : pool;

  function pick(id) {
    onSelect(id);
    if (mode === 'single') setOpen(false);
    setQuery('');
    if (mode === 'multi') inputRef.current?.focus();
  }

  const displayValue = mode === 'single' && selected && !open ? selected.name : query;

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 10,
        border: `1.5px solid ${open ? '#c2410c' : (dark ? '#333333' : '#d1d5db')}`,
        background: disabled ? (dark ? '#161a24' : '#f1f5f9') : (dark ? '#1f1f1f' : '#f9fafb'),
        boxShadow: open ? '0 0 0 3px rgba(194, 65, 12,0.12)' : 'none', transition: 'all 0.15s',
      }}>
        <Search size={13} color={open ? '#c2410c' : (dark ? '#7b839a' : '#9ca3af')} style={{ flexShrink: 0 }} />
        <input
          ref={inputRef}
          disabled={disabled}
          value={displayValue}
          onFocus={() => { setOpen(true); if (mode === 'single' && selected) setQuery(''); }}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          placeholder={placeholder}
          style={{
            flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent',
            fontSize: 13, fontWeight: selected ? 700 : 500,
            color: disabled ? (dark ? '#4a5168' : '#9ca3af') : (dark ? '#e2e8f0' : '#131313'),
            cursor: disabled ? 'not-allowed' : 'text',
          }}
        />
        {mode === 'single' && selected && (
          <button type="button" onClick={() => { onClear ? onClear() : onSelect(''); setQuery(''); }} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 2, color: dark ? '#7b839a' : '#9ca3af', display: 'flex', flexShrink: 0 }}>
            <X size={13} />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, zIndex: 60,
          background: dark ? '#161a24' : '#fff', border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`,
          borderRadius: 12, boxShadow: '0 16px 40px rgba(0,0,0,0.2)', overflow: 'hidden',
          animation: 'fadeUp 0.12s ease',
        }}>
          <div style={{ maxHeight: 240, overflowY: 'auto', padding: 4 }}>
            {showAllOption && (
              <div
                onClick={() => { onSelectAll?.(); setOpen(false); setQuery(''); }}
                style={{ padding: '8px 10px', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#c2410c', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 7 }}
                onMouseEnter={e => e.currentTarget.style.background = dark ? '#1d2233' : '#f0f4f8'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <Users size={12} /> — Add All Students —
              </div>
            )}
            {filtered.length === 0 ? (
              <div style={{ padding: '16px 12px', textAlign: 'center', fontSize: 12, color: dark ? '#7b839a' : '#9ca3af' }}>
                No student matches “{query}”
              </div>
            ) : filtered.map((s) => {
              const id = s._id || s.id;
              const isSel = mode === 'single' && id === value;
              return (
                <div
                  key={id}
                  onClick={() => pick(id)}
                  onMouseEnter={e => { e.currentTarget.style.background = dark ? '#1d2233' : '#f0f4f8'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = isSel ? 'rgba(194, 65, 12,0.08)' : 'transparent'; }}
                  style={{
                    padding: '8px 10px', cursor: 'pointer', fontSize: 13, borderRadius: 8,
                    fontWeight: isSel ? 800 : 500, color: isSel ? '#c2410c' : (dark ? '#e2e8f0' : '#404040'),
                    background: isSel ? 'rgba(194, 65, 12,0.08)' : 'transparent',
                    display: 'flex', alignItems: 'center', gap: 8,
                  }}
                >
                  <div style={{ width: 20, height: 20, borderRadius: '50%', background: isSel ? '#c2410c' : (dark ? '#333333' : '#e5e7eb'), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <User2 size={11} color={isSel ? '#fff' : (dark ? '#7b839a' : '#9ca3af')} />
                  </div>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                  {isSel && <CheckCircle2 size={13} color="#c2410c" style={{ marginLeft: 'auto', flexShrink: 0 }} />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   REPORT CONFIG PANEL  — removed: Programme/Qualification, Brand Colors
══════════════════════════════════════════════════════════════════════ */
/* ─────────── Logo Uploader (drag & drop or click to browse) ───────────
 * Uploading a file goes straight to the server (POST /admin/report-config/logo)
 * and is saved immediately — no need to press "Save" afterwards — because it's
 * a single, self-contained action. Removing it (or pasting a URL manually)
 * still goes through the normal draft/Save flow like every other field. */
function LogoUploader({ value, onUploaded, onRemove, dark }) {
  const [dragOver, setDragOver]   = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
      toast.error('Please choose a PNG, JPG, WEBP, or SVG image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Logo must be smaller than 5MB.');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const res = await api.post('/admin/report-config/logo', formData);
      onUploaded(res.data.reportConfig);
      toast.success('Logo uploaded!');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error uploading logo');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      onClick={() => !uploading && inputRef.current?.click()}
      onDragOver={e => { e.preventDefault(); if (!uploading) setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => {
        e.preventDefault();
        setDragOver(false);
        if (uploading) return;
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
      style={{
        display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 12,
        cursor: uploading ? 'wait' : 'pointer',
        border: `2px dashed ${dragOver ? '#c2410c' : (dark ? '#333333' : '#d1d5db')}`,
        background: dragOver ? (dark ? 'rgba(194, 65, 12,0.15)' : 'rgba(194, 65, 12,0.05)') : (dark ? '#1f1f1f' : '#f9fafb'),
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }}
      />
      <div style={{
        width: 56, height: 56, borderRadius: 12, flexShrink: 0, overflow: 'hidden',
        background: dark ? '#0f0f0f' : '#fff', border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {value
          ? <img src={value} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={e => e.target.style.display = 'none'} />
          : <UploadCloud size={20} color={dark ? '#4a5168' : '#9ca3af'} />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: dark ? '#e2e8f0' : '#131313' }}>
          {uploading ? 'Uploading…' : value ? 'Click or drop to replace logo' : 'Click or drag & drop to upload logo'}
        </p>
        <p style={{ margin: '2px 0 0', fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>
          PNG, JPG, WEBP or SVG · up to 5MB · appears on every printed report
        </p>
      </div>
      {value && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onRemove(); }}
          title="Remove logo"
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: dark ? '#7b839a' : '#9ca3af', padding: 4, flexShrink: 0 }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function ReportConfigPanel({ config, onChange, dark, scopeYear = '' }) {
  const [draft, setDraft] = useState({ ...config });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const isMobile = useIsMobile(640);

  useEffect(() => { setDraft({ ...config }); }, [config]);

  const labelSt = {
    fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
    color: dark ? '#7b839a' : '#6b7280', display: 'block', marginBottom: 4,
  };
  const inputSt = {
    width: '100%', padding: '9px 12px', borderRadius: 10, boxSizing: 'border-box',
    border: `1px solid ${dark ? '#333333' : '#d1d5db'}`,
    background: dark ? '#1f1f1f' : '#f9fafb',
    color: dark ? '#e2e8f0' : '#131313', fontSize: 13, outline: 'none',
  };
  const cardSt = {
    background: dark ? '#171717' : '#fff',
    border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`,
    borderRadius: 14, padding: 20,
  };

  const field = (label, key, type = 'text', placeholder = '') => (
    <div>
      {label && <label style={labelSt}>{label}</label>}
      {type === 'textarea'
        ? <textarea value={draft[key] || ''} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} rows={3} placeholder={placeholder} style={{ ...inputSt, resize: 'vertical' }} />
        : <input type={type} value={draft[key] || ''} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} placeholder={placeholder} style={inputSt} />
      }
    </div>
  );

  async function handleSave() {
    setSaving(true);
    try {
      const saved_ = await persistReportConfig(draft);
      onChange(saved_);
      setDraft(saved_);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      toast.success('Report configuration saved!');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error saving report configuration');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={cardSt}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Globe size={15} color="#fff" />
          </div>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: dark ? '#f1f5f9' : '#131313' }}>Government / Authority Header</p>
            <p style={{ margin: 0, fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>Shown top-left of the report</p>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
          <div style={{ gridColumn: '1/-1' }}>{field('Republic / Country', 'republic', 'text', 'REPUBLIC OF RWANDA')}</div>
          <div style={{ gridColumn: '1/-1' }}>{field('Ministry', 'ministry', 'text', 'MINISTRY OF EDUCATION')}</div>
          {field('District', 'district', 'text', 'DISTRICT ...')}
          <div>
            <label style={labelSt}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                Academic Year
                {/* ── Quick-sync with the top header's Academic Year card —
                    this letterhead field is a static print value (an admin
                    might deliberately want it to lag behind for reprints of
                    an older report), so it's a one-click opt-in rather than
                    something that silently overwrites itself. ── */}
                {scopeYear && draft.academicYear !== scopeYear && (
                  <button
                    type="button"
                    onClick={() => setDraft(d => ({ ...d, academicYear: scopeYear }))}
                    title={`Set to "${scopeYear}", the year currently selected at the top of the page`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3, border: 'none', background: 'none', color: '#c2410c', fontSize: 10, fontWeight: 700, textTransform: 'none', letterSpacing: 0, cursor: 'pointer', padding: 0 }}
                  >
                    <RefreshCw size={10} /> Use {scopeYear}
                  </button>
                )}
              </span>
            </label>
            <input type="text" value={draft.academicYear || ''} onChange={e => setDraft(d => ({ ...d, academicYear: e.target.value }))} placeholder={scopeYear || '2025-2026'} style={inputSt} />
          </div>
          <div style={{ gridColumn: '1/-1' }}>{field('School / Lycée Name', 'schoolName', 'text', 'Lycée de Ruhango Ikirezi ...')}</div>
          <div style={{ gridColumn: '1/-1' }}>{field('School Motto / Tagline', 'schoolMotto', 'text', 'Excellence Through Knowledge')}</div>
          <div style={{ gridColumn: '1/-1' }}>
            <label style={labelSt}>School Logo</label>
            <LogoUploader
              value={draft.schoolLogoUrl}
              dark={dark}
              onUploaded={(serverCfg) => { setDraft(d => ({ ...d, schoolLogoUrl: serverCfg.schoolLogoUrl })); onChange(serverCfg); }}
              onRemove={() => setDraft(d => ({ ...d, schoolLogoUrl: '' }))}
            />
            <p style={{ margin: '8px 0 4px', fontSize: 10.5, color: dark ? '#5b6377' : '#9ca3af' }}>
              Or paste an image URL directly (remember to press Save below):
            </p>
            {field('', 'schoolLogoUrl', 'text', 'https://…')}
          </div>
        </div>
      </div>

      <div style={cardSt}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#10b981,#059669)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={15} color="#fff" />
          </div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: dark ? '#f1f5f9' : '#131313' }}>Contact Information</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
          <div style={{ gridColumn: '1/-1' }}>{field('Address', 'schoolAddress')}</div>
          {field('Phone / Tel', 'schoolPhone')}
          {field('Email', 'schoolEmail', 'email')}
          <div style={{ gridColumn: '1/-1' }}>{field('Website', 'schoolWebsite')}</div>
        </div>
      </div>

      <div style={cardSt}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#f59e0b,#d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <User2 size={15} color="#fff" />
          </div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: dark ? '#f1f5f9' : '#131313' }}>Report Signatory</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
          {field('Principal / Director Name', 'managerName', 'text', 'Full Name')}
          {field('Title / Role', 'managerTitle', 'text', 'School Principal')}
        </div>
      </div>

      <div style={cardSt}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#06b6d4,#0891b2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlignLeft size={15} color="#fff" />
          </div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: dark ? '#f1f5f9' : '#131313' }}>Footer Legend / Note</p>
        </div>
        {field('Legend text (shown below the marks table)', 'footerNote', 'textarea')}
      </div>

      <button onClick={handleSave} disabled={saving} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        padding: '12px 24px', borderRadius: 12, border: 'none',
        background: saved ? 'linear-gradient(135deg,#10b981,#059669)' : 'linear-gradient(135deg,#c2410c,#7c2d12)',
        color: '#fff', fontSize: 14, fontWeight: 700, cursor: saving ? 'wait' : 'pointer',
        boxShadow: '0 4px 20px rgba(194, 65, 12,0.35)', transition: 'all 0.3s', opacity: saving ? 0.75 : 1,
      }}>
        {saved ? <CheckCircle2 size={16} /> : <Save size={16} />}
        {saving ? 'Saving…' : saved ? 'Saved Successfully!' : 'Save Report Configuration'}
      </button>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════════════════════════ */
export default function AdminAssessments() {
  const { dark } = useTheme();
  const { user } = useAuth();
  const isMobile = useIsMobile(760);

  const [tab, setTab]                   = useState('courses');
  const [reportType, setReportType]     = useState('class');
  const [reportConfig, setReportConfig] = useState({ ...DEFAULT_REPORT_CONFIG });

  /* ── Animated sliding tab indicator ──
   * Measures the active tab button's position/width relative to the tab
   * bar so a single pill/underline can glide + resize between tabs instead
   * of each tab drawing its own static border. Recomputed whenever the
   * active tab changes, on resize (the bar is responsive), and once after
   * mount/fonts settle so the very first render lands in the right spot. */
  const tabBarRef    = useRef(null);
  const tabButtonRefs = useRef({});
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });

  const measureTabIndicator = useCallback(() => {
    const btn = tabButtonRefs.current[tab];
    const bar = tabBarRef.current;
    if (!btn || !bar) return;
    const btnRect = btn.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    setTabIndicator({ left: btnRect.left - barRect.left + bar.scrollLeft, width: btnRect.width });
  }, [tab]);

  useLayoutEffect(() => { measureTabIndicator(); }, [measureTabIndicator, isMobile]);
  useEffect(() => {
    window.addEventListener('resize', measureTabIndicator);
    return () => window.removeEventListener('resize', measureTabIndicator);
  }, [measureTabIndicator]);

  const [courses,     setCourses]     = useState([]);
  const [teachers,    setTeachers]    = useState([]);
  const [classes,     setClasses]     = useState([]);
  const [students,    setStudents]    = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading,     setLoading]     = useState(false);

  /* ── Academic Year management ── */
  const [academicYears,        setAcademicYears]        = useState([]);
  const [academicYearsLoading, setAcademicYearsLoading] = useState(false);
  const [newYearName,          setNewYearName]           = useState('');
  const [academicYearBusy,     setAcademicYearBusy]      = useState(false);
  const [showYearModal,        setShowYearModal]         = useState(false);
  const activeAcademicYear = academicYears.find(y => y.is_active) || null;

  /* ── Course tab filters + view mode ── */
  const [courseView,           setCourseView]           = useState('cards');
  const [courseFilterTeacher,  setCourseFilterTeacher]  = useState('');
  const [courseFilterCategory, setCourseFilterCategory] = useState('');
  const [courseFilterClass,    setCourseFilterClass]    = useState('');

  /* ── Report state ── */
  const [reportFilter,  setReportFilter]  = useState({ term: '', year: '', studentId: '', studentIds: [], assessmentId: '', classId: '' });
  const [reportData,    setReportData]    = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  /* ── Submissions state ── */
  const [submissions,              setSubmissions]              = useState([]);
  const [submissionsLoading,       setSubmissionsLoading]       = useState(false);
  const [submissionFilter,         setSubmissionFilter]         = useState('');
  const [submissionTeacherFilter,  setSubmissionTeacherFilter]  = useState('');
  const [submissionCourseFilter,   setSubmissionCourseFilter]   = useState(''); // course/module id — truthy means the Module Assessment Modal is open
  const [submissionClassFilter,    setSubmissionClassFilter]    = useState('');
  const [submissionTypeFilter,     setSubmissionTypeFilter]     = useState(''); // FA / IA / CA — the active tab inside the Module Assessment Modal
  const [submissionAssessmentId,    setSubmissionAssessmentId]   = useState(''); // which assessment of that type is open (a type can hold several, e.g. Formative 1, 2, 3)
  const [submissionYearFilter,     setSubmissionYearFilter]     = useState(''); // Academic year scope, selected via the header card
  const [submissionTermFilter,     setSubmissionTermFilter]     = useState(''); // Term scope ('' = all terms of the selected year), selected via the header card
  const [viewingSubmission,        setViewingSubmission]        = useState(null);
  const [viewingSubmissionLoading, setViewingSubmissionLoading] = useState(false);
  // ── NEW: cache full submission payloads by assessment id, keyed for the
  // lifetime of this page. Switching between the Formative/Comprehensive/…
  // tabs inside the Module Assessment Modal re-points at a *different*
  // assessment id each time, which previously always meant a fresh network
  // round trip + full "Loading submission…" spinner even for a tab you'd
  // already opened seconds ago. A cache hit now renders instantly (no
  // spinner, no delay) while a lightweight revalidation fetch still runs
  // in the background to keep it fresh — the visible content just doesn't
  // wait on it. Approve/Reject explicitly invalidate their entry so a
  // status change is never served stale from cache.
  const submissionCacheRef = useRef({});
  const [rejectingId,              setRejectingId]              = useState(null);
  const [rejectNote,               setRejectNote]               = useState('');
  const [submissionActionLoading,  setSubmissionActionLoading]  = useState(false);
  // ── NEW: sort state for the student marks table inside the submission
  // preview — works the same whether the submission is pending review,
  // already approved, or rejected, since it's purely a client-side sort
  // over whatever `viewingSubmission.students` currently holds. Defaults
  // to marks-descending (best performance first) so it's visibly sorted
  // the moment a submission opens, not just after a click.
  const [submissionSortKey, setSubmissionSortKey] = useState('marks'); // 'marks' | 'percentage' | 'name' | null
  const [submissionSortDir, setSubmissionSortDir] = useState('desc'); // 'asc' | 'desc'
  function toggleSubmissionSort(key) {
    if (submissionSortKey !== key) { setSubmissionSortKey(key); setSubmissionSortDir('desc'); }
    else if (submissionSortDir === 'desc') { setSubmissionSortDir('asc'); }
    else { setSubmissionSortKey(null); } // third click clears back to original/roster order
  }

  /* ── Course modal ── */
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [editingCourse,   setEditingCourse]   = useState(null);

  /*
   * class_ids: string[]  — array of class IDs (replaces single class_id)
   * We still send class_id (first entry) to the API for backwards compat,
   * plus class_ids for the new multi-class endpoint.
   */
  const [courseForm, setCourseForm] = useState({
    name: '', code: '', description: '', total_marks: 100,
    class_ids: [],          // ← NEW: multiple classes
    teacher_id: '', category: 'Complementary modules',
  });

  const [confirmModal, setConfirmModal] = useState({
    open: false, variant: 'warning', title: '', message: '', onConfirm: null, loading: false, confirmText: 'Confirm',
  });

  const card       = { background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, borderRadius: 16, padding: 20 };
  const inputStyle = { width: '100%', padding: '9px 12px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#d1d5db'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#131313', fontSize: 13, outline: 'none', boxSizing: 'border-box' };
  const labelStyle = { fontSize: 11, fontWeight: 600, color: dark ? '#7b839a' : '#6b7280', marginBottom: 4, display: 'block', textTransform: 'uppercase', letterSpacing: '0.06em' };

  function openConfirm(opts) { setConfirmModal({ open: true, loading: false, confirmText: 'Confirm', cancelText: 'Cancel', ...opts }); }
  function closeConfirm()    { setConfirmModal(prev => ({ ...prev, open: false, loading: false })); }

  /* ── Data fetch ── */
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes, clRes, sRes, aRes] = await Promise.all([
        api.get('/assessment/admin/courses'),
        api.get('/admin/teachers'),
        api.get('/admin/classes'),
        // This page needs EVERY student (to compute accurate per-class
        // rosters/counts across the whole school), not the paginated
        // default (12/page) that /admin/students returns when called
        // bare — that silently truncated the roster to whichever 12
        // students happened to be newest school-wide, making classes with
        // older students look almost empty. A large explicit limit opts
        // out of pagination here, same fix already used in Classes.jsx.
        api.get('/admin/students?limit=10000'),
        api.get('/assessment/admin/assessments'),
      ]);
      setCourses(cRes.data.courses || []);
      setTeachers(tRes.data.teachers || []);
      setClasses(clRes.data.classes || []);
      setStudents(sRes.data.students || []);
      setAssessments(aRes.data.assessments || []);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => { fetchReportConfig().then(setReportConfig); }, []);

  /* ── Academic Year fetch + actions ──
     Activate / term-toggle / delete all update `academicYears` locally the
     instant the admin acts (optimistic UI) so the tab never shows a full
     "Loading…" flash for what's a small, targeted change — the network
     call happens in the background and only the affected row rolls back
     if it actually fails. `fetchAcademicYears` (loading-flagged) is only
     used for the tab's first load; `syncAcademicYears` is the same fetch
     without the loading flag, used to quietly reconcile server state
     after a mutation. */
  const fetchAcademicYears = useCallback(async () => {
    setAcademicYearsLoading(true);
    try {
      const { data } = await api.get('/academic-years/admin');
      setAcademicYears(data.academicYears || []);
    } catch { toast.error('Failed to load academic years'); }
    finally { setAcademicYearsLoading(false); }
  }, []);
  useEffect(() => { fetchAcademicYears(); }, [fetchAcademicYears]);

  const syncAcademicYears = useCallback(async () => {
    try {
      const { data } = await api.get('/academic-years/admin');
      setAcademicYears(data.academicYears || []);
    } catch { /* silent — next real fetch or action will reconcile */ }
  }, []);

  // ── NEW: the header's Academic Year / Term scope cards are now the
  // single source of truth for "which term, within which year" the whole
  // page is looking at — Mark Submissions already followed them; Reports
  // now does too, so switching the header instantly re-scopes whichever
  // report is showing (no separate Term/Year pickers to keep in sync by
  // hand inside the Reports tab anymore).
  useEffect(() => {
    setReportFilter(f => (
      f.year === submissionYearFilter && f.term === submissionTermFilter
        ? f
        : { ...f, year: submissionYearFilter, term: submissionTermFilter }
    ));
  }, [submissionYearFilter, submissionTermFilter]);

  // Default the header's Academic Year card (and therefore Reports too,
  // via the sync above) to the active academic year once it's known, but
  // only if the admin hasn't already picked one themselves.
  useEffect(() => {
    if (activeAcademicYear && !submissionYearFilter) {
      setSubmissionYearFilter(activeAcademicYear.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAcademicYear]);

  async function createAcademicYear() {
    const name = newYearName.trim();
    if (!name) { toast.error('Enter an academic year, e.g. 2027-2028'); return; }
    if (!/^\d{4}-\d{4}$/.test(name) || Number(name.split('-')[1]) !== Number(name.split('-')[0]) + 1) {
      toast.error('Format must be two consecutive years, e.g. 2027-2028'); return;
    }
    if (academicYears.some(y => y.name === name)) {
      toast.error(`${name} already exists`); return;
    }
    setAcademicYearBusy(true);
    try {
      await api.post('/academic-years/admin', { name });
      toast.success(`Academic year ${name} created`);
      setNewYearName('');
      setShowYearModal(false);
      syncAcademicYears();
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to create academic year'); }
    finally { setAcademicYearBusy(false); }
  }

  function activateAcademicYear(id, name) {
    openConfirm({
      title: 'Set active academic year?',
      message: `"${name}" will become the active academic year. From this moment, all new mark-recording activity by teachers automatically belongs to "${name}" — existing assessments and marks stay exactly where they are.`,
      variant: 'approve',
      confirmText: 'Set Active',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        // Optimistic: flip the active flag locally right away so the row
        // visually updates the instant the admin confirms, instead of
        // waiting on a round trip + full-list refetch.
        const prevYears = academicYears;
        setAcademicYears(ys => ys.map(y => ({ ...y, is_active: (y.id || y._id) === id })));
        try {
          await api.post(`/academic-years/admin/${id}/activate`);
          toast.success(`${name} is now the active academic year`);
          closeConfirm();
          syncAcademicYears();
        } catch (e) {
          setAcademicYears(prevYears); // roll back
          toast.error(e.response?.data?.message || 'Failed to activate academic year');
          setConfirmModal(prev => ({ ...prev, loading: false }));
        }
      },
    });
  }

  // Tracks which specific term is mid-toggle (rather than one busy flag for
  // the whole tab) so clicking one term's pill doesn't visually freeze the
  // others while the request is in flight.
  const [termToggleBusyKey, setTermToggleBusyKey] = useState('');
  async function setTermStatus(yearId, yearName, term, open) {
    const key = `${yearId}:${term}`;
    setTermToggleBusyKey(key);
    const prevYears = academicYears;
    // Optimistic: toggle the pill immediately — this is a small, reversible
    // per-term flag, not worth a "Loading…" flash on the whole tab.
    setAcademicYears(ys => ys.map(y => {
      if ((y.id || y._id) !== yearId) return y;
      const current = y.disabled_terms || [];
      const disabled_terms = open ? current.filter(t => t !== term) : [...new Set([...current, term])];
      return { ...y, disabled_terms };
    }));
    try {
      await api.post(`/academic-years/admin/${yearId}/terms/${encodeURIComponent(term)}/status`, { open });
      toast.success(`${term} is now ${open ? 'open' : 'closed'} for ${yearName}`);
      syncAcademicYears();
    } catch (e) {
      setAcademicYears(prevYears); // roll back
      toast.error(e.response?.data?.message || `Failed to update ${term}`);
    } finally {
      setTermToggleBusyKey('');
    }
  }

  function deleteAcademicYear(id, name) {
    openConfirm({
      title: 'Delete academic year?',
      message: `This only works if "${name}" isn't the active year and has no assessments/marks recorded against it yet.`,
      variant: 'danger',
      confirmText: 'Delete',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        const prevYears = academicYears;
        // Optimistic removal — reappears instantly via rollback if the
        // server rejects it (e.g. it turned out to have marks recorded).
        setAcademicYears(ys => ys.filter(y => (y.id || y._id) !== id));
        try {
          await api.delete(`/academic-years/admin/${id}`);
          toast.success('Academic year deleted');
          closeConfirm();
          syncAcademicYears();
        } catch (e) {
          setAcademicYears(prevYears); // roll back
          toast.error(e.response?.data?.message || 'Failed to delete academic year');
          setConfirmModal(prev => ({ ...prev, loading: false }));
        }
      },
    });
  }


  const fetchSubmissions = useCallback(async () => {
    setSubmissionsLoading(true);
    try {
      const res = await api.get('/assessment/admin/submissions', { params: submissionFilter ? { status: submissionFilter } : {} });
      setSubmissions(res.data.assessments || []);
    } catch { toast.error('Failed to load submissions'); }
    finally { setSubmissionsLoading(false); }
  }, [submissionFilter]);

  useEffect(() => { if (tab === 'submissions') fetchSubmissions(); }, [tab, fetchSubmissions]);

  async function viewSubmission(assessmentId) {
    const cached = submissionCacheRef.current[assessmentId];
    if (cached) {
      // Instant — already have it, no spinner, no waiting.
      setViewingSubmission(cached);
      setViewingSubmissionLoading(false);
    } else {
      setViewingSubmissionLoading(true);
      setViewingSubmission(null);
    }
    try {
      const res = await api.get('/assessment/admin/submissions/' + assessmentId);
      submissionCacheRef.current[assessmentId] = res.data;
      setViewingSubmission(res.data);
    } catch (e) {
      if (!cached) toast.error(e.response?.data?.message || 'Failed to load submission');
    } finally {
      setViewingSubmissionLoading(false);
    }
  }

  // Silent, fire-and-forget — warms the cache for a tab the admin hasn't
  // clicked into yet, without touching any loading/visible state.
  function prefetchSubmission(assessmentId) {
    if (!assessmentId || submissionCacheRef.current[assessmentId]) return;
    api.get('/assessment/admin/submissions/' + assessmentId)
      .then(res => { submissionCacheRef.current[assessmentId] = res.data; })
      .catch(() => {});
  }

  async function approveSubmission(assessmentId) {
    openConfirm({
      variant: 'approve', title: 'Approve Submission',
      message: 'Approving this submission will update all reports. This action cannot be undone.',
      confirmText: 'Approve & Publish',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true, confirmText: 'Approving…' }));
        try {
          await api.post('/assessment/admin/submissions/' + assessmentId + '/approve');
          delete submissionCacheRef.current[assessmentId]; // status changed — don't serve stale
          toast.success('Assessment approved');
          setViewingSubmission(null);
          fetchSubmissions();
          closeConfirm();
        } catch (e) {
          toast.error(e.response?.data?.message || 'Error approving');
          setConfirmModal(prev => ({ ...prev, loading: false, confirmText: 'Approve & Publish' }));
        }
      },
    });
  }

  async function rejectSubmission(assessmentId) {
    setSubmissionActionLoading(true);
    setConfirmModal(prev => ({ ...prev, loading: true, confirmText: 'Rejecting…' }));
    try {
      await api.post('/assessment/admin/submissions/' + assessmentId + '/reject', { note: rejectNote });
      delete submissionCacheRef.current[assessmentId]; // status changed — don't serve stale
      toast.success('Assessment rejected — teacher can edit again');
      setRejectingId(null); setRejectNote('');
      setViewingSubmission(null);
      fetchSubmissions();
      closeConfirm();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error rejecting');
      setConfirmModal(prev => ({ ...prev, loading: false, confirmText: 'Reject & Send Back' }));
    }
    finally { setSubmissionActionLoading(false); }
  }

  function openRejectModal(assessmentId) {
    setRejectNote('');
    setRejectingId(assessmentId);
    openConfirm({
      variant: 'reject', title: 'Reject Submission',
      message: 'The teacher will regain edit access to fix the marks.',
      confirmText: 'Reject & Send Back',
      onConfirm: () => rejectSubmission(assessmentId),
    });
  }

  /*
   * Returns the students that belong to a given class. This checks BOTH
   * directions so a stale/partial `class.students` array on the class side
   * never hides students whose own record correctly points at the class:
   *   1. class-side:   cls.students includes this student's id
   *   2. student-side: student.class_id / classId / class / classes
   *                     (single value or array) references this class
   * All ids are normalized through idStr() first, since populated API
   * responses mix raw string ids with populated {_id,...} objects, and a
   * strict includes() on mismatched types (ObjectId vs string) is exactly
   * the kind of bug that makes a roster of many students collapse to one.
   */
  const classStudents = useCallback((classId) => {
    if (!classId) return students;
    const targetId = idStr(classId);
    const cls = classes.find(c => idStr(c._id || c.id) === targetId);

    const fromClassSide = new Set(
      (cls?.students || []).map(idStr).filter(Boolean)
    );

    function matchesFromStudentSide(s) {
      const raw = [s.class_id, s.classId, s.class, s.classes].filter(v => v != null);
      const candidates = raw.flatMap(v => (Array.isArray(v) ? v : [v])).map(idStr).filter(Boolean);
      return candidates.includes(targetId);
    }

    return students.filter(s => {
      const sid = idStr(s._id || s.id);
      return (sid && fromClassSide.has(sid)) || matchesFromStudentSide(s);
    });
  }, [students, classes]);

  /* ── Course CRUD ── */
  function openCreateCourse() {
    setEditingCourse(null);
    setCourseForm({
      name: '', code: '', description: '', total_marks: 100,
      class_ids: [], teacher_id: '', category: 'Complementary modules',
    });
    setShowCourseModal(true);
  }

  function openEditCourse(c) {
    setEditingCourse(c);
    /*
     * Support both old (single class_id) and new (class_ids array) shapes
     * coming back from the API.
     */
    let class_ids = [];
    if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
      class_ids = c.class_ids.map(id => (typeof id === 'object' ? id._id || id.id : id));
    } else if (c.class_id) {
      const single = typeof c.class_id === 'object' ? c.class_id._id || c.class_id.id : c.class_id;
      if (single) class_ids = [single];
    }
    setCourseForm({
      name: c.name || '', code: c.code || '', description: c.description || '',
      total_marks: c.total_marks || 100,
      class_ids,
      teacher_id: c.teacher_id?._id || c.teacher_id || '',
      category: c.category || 'Complementary modules',
    });
    setShowCourseModal(true);
  }

  async function saveCourse() {
    if (!courseForm.name.trim()) { toast.error('Course name is required'); return; }
    /*
     * Send both class_ids (new) and class_id (first entry, backward compat)
     * so older API versions continue to work.
     */
    const payload = {
      ...courseForm,
      class_ids: courseForm.class_ids,
      class_id: courseForm.class_ids[0] || '',
    };
    try {
      if (editingCourse) {
        await api.put('/assessment/admin/courses/' + editingCourse._id, payload);
        toast.success('Module updated');
      } else {
        await api.post('/assessment/admin/courses', payload);
        toast.success('Module created');
      }
      setShowCourseModal(false); fetchAll();
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving module'); }
  }

  async function deleteCourse(id) {
    openConfirm({
      variant: 'danger', title: 'Delete Module',
      message: 'This will permanently delete the module and all its assessments.',
      confirmText: 'Yes, Delete Module',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        try {
          await api.delete('/assessment/admin/courses/' + id);
          toast.success('Module deleted');
          fetchAll();
          closeConfirm();
        } catch (e) {
          toast.error(e.response?.data?.message || 'Error');
          setConfirmModal(prev => ({ ...prev, loading: false }));
        }
      },
    });
  }

  /* ── Report ── */
  const fetchReport = useCallback(async (filter = reportFilter, type = reportType) => {
    if (type === 'student'    && !filter.studentId)    { setReportData(null); return; }
    if (type === 'assessment' && !filter.assessmentId) { setReportData(null); return; }
    if (type === 'class'      && !filter.classId)      { setReportData(null); return; }
    setReportLoading(true); setReportData(null);
    try {
      let res;
      if (type === 'student') {
        res = await api.get('/assessment/admin/reports/student/' + filter.studentId, { params: { term: filter.term || undefined, year: filter.year || undefined } });
      } else if (type === 'assessment') {
        res = await api.get('/assessment/admin/reports/assessment/' + filter.assessmentId);
      } else {
        const sIds = filter.studentIds.length > 0 ? filter.studentIds.join(',') : undefined;
        res = await api.get('/assessment/admin/reports/class/' + filter.classId, { params: { term: filter.term || undefined, year: filter.year || undefined, studentIds: sIds } });
      }
      setReportData({ type, ...res.data });
    } catch (e) { toast.error(e.response?.data?.message || 'Error loading report'); }
    finally { setReportLoading(false); }
  }, [reportFilter, reportType]);

  const reportDebounceRef = useRef(null);
  useEffect(() => {
    if (tab !== 'reports') return;
    clearTimeout(reportDebounceRef.current);
    reportDebounceRef.current = setTimeout(() => fetchReport(reportFilter, reportType), 400);
    return () => clearTimeout(reportDebounceRef.current);
  }, [reportFilter, reportType, tab]); // eslint-disable-line

  const selectedClassStudents = classStudents(reportFilter.classId);

  /* Export gives the printed/saved-as-PDF file a clean, descriptive name
     (browsers name a "Save as PDF" output after document.title), while
     Print leaves the page title untouched for a normal print job. */
  const handleExportPdf = () => {
    const prevTitle = document.title;
    let label = 'Report';
    if (reportType === 'class') {
      const cls = classes.find(c => (c._id || c.id) === reportFilter.classId);
      label = `ClassReport_${(cls?.name || 'Class').replace(/\s+/g, '_')}`;
    } else if (reportType === 'student') {
      const st = students.find(s => (s._id || s.id) === reportFilter.studentId);
      label = `StudentReport_${(st?.name || 'Student').replace(/\s+/g, '_')}`;
    } else if (reportType === 'assessment') {
      const asmt = assessments.find(a => (a._id || a.id) === reportFilter.assessmentId);
      label = `AssessmentResults_${(asmt?.title || 'Assessment').replace(/\s+/g, '_')}`;
    }
    document.title = label;
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 1000);
  };

  /* ── Derived: courses belonging to selected class (submissions tab) ── */
  const coursesForSubmissionClass = submissionClassFilter
    ? coursesForClassId(submissionClassFilter)
    : courses;

  const tabs = [
    { key: 'courses',     label: 'Courses & Modules', icon: BookOpen },
    { key: 'academicYear',label: 'Academic Year',     icon: Calendar },
    { key: 'submissions', label: 'Mark Submissions',  icon: ClipboardCheck },
    { key: 'discipline',  label: 'Discipline Marks',  icon: ShieldCheck },
    { key: 'reports',     label: 'Reports',           icon: BarChart2 },
    { key: 'config',      label: 'Report Settings',   icon: Settings },
  ];

  /* ── Filtered courses (Courses tab) ── */
  const filteredCourses = courses.filter(c => {
    if (courseFilterTeacher) {
      const tid = c.teacher_id?._id || c.teacher_id;
      if (tid !== courseFilterTeacher) return false;
    }
    if (courseFilterCategory && (c.category || 'Complementary modules') !== courseFilterCategory) return false;
    if (courseFilterClass) {
      // A course matches if it's assigned to this class (single or multi)
      const ids = Array.isArray(c.class_ids) && c.class_ids.length > 0
        ? c.class_ids.map(x => typeof x === 'object' ? x._id || x.id : x)
        : [c.class_id?._id || c.class_id].filter(Boolean);
      if (!ids.includes(courseFilterClass)) return false;
    }
    return true;
  });
  const hasActiveCourseFilter = courseFilterTeacher || courseFilterCategory || courseFilterClass;

  /* ── Submissions scoped to the header's Academic Year / Term cards ──
   * Everything the Mark Submissions drill-down shows (class cards, teacher
   * cards, module cards, assessment-type cards, and the final table) is
   * derived from this instead of the raw `submissions` list, so picking a
   * year and/or term up in the header narrows the whole drill-down to it. */
  const scopedSubmissions = submissions.filter(a => {
    if (submissionYearFilter && a.academic_year !== submissionYearFilter) return false;
    if (submissionTermFilter && a.term !== submissionTermFilter) return false;
    return true;
  });

  /* Same year/term scoping applied to the header's "Assessments" count, so
   * that stat stays consistent with whatever the Academic Year / Term cards
   * currently have selected — AND with what the Mark Submissions drill-down
   * below can actually show. Online quiz assessments (mode: 'quiz') never
   * go through the submit-for-review workflow and have no presence
   * anywhere in this page's class/teacher/module drill-down, so counting
   * them here would inflate this number past anything the admin could
   * actually click into and reconcile against the cards below. */
  const scopedAssessmentsCount = assessments.filter(a => {
    if (a.mode === 'quiz') return false;
    if (submissionYearFilter && a.academic_year !== submissionYearFilter) return false;
    if (submissionTermFilter && a.term !== submissionTermFilter) return false;
    return true;
  }).length;

  /* ═══════════ Mark Submissions drill-down helpers ═══════════
   * Classes → Teachers → Assessments. These derive purely from data already
   * fetched (courses/teachers/classes/submissions), so no extra API calls
   * are needed to power the drill-down cards. */
  function coursesForClassId(classId) {
    const target = idStr(classId);
    return courses.filter(c => {
      const ids = Array.isArray(c.class_ids) && c.class_ids.length > 0
        ? c.class_ids.map(idStr)
        : [idStr(c.class_id)].filter(Boolean);
      return ids.includes(target);
    });
  }

  /* Submissions/assessments that were actually CREATED for this specific
   * class — matched on the assessment's own `class_id`, not on whether its
   * course happens to also be assigned to this class. A course shared
   * across multiple classes (e.g. one module taught to both L3SOD A and
   * L3SOD B) would otherwise leak every assessment recorded for EITHER
   * class into BOTH classes' counts here, inflating and cross-contaminating
   * the per-class totals shown on the drill-down cards below. */
  function submissionsForClassId(classId) {
    const target = idStr(classId);
    return scopedSubmissions.filter(a => idStr(a.class_id) === target);
  }

  function statusCounts(list) {
    return {
      total:    list.length,
      pending:  list.filter(a => a.submission_status === 'submitted').length,
      approved: list.filter(a => a.submission_status === 'approved').length,
      rejected: list.filter(a => a.submission_status === 'rejected').length,
      draft:    list.filter(a => a.submission_status === 'draft').length,
    };
  }

  /* One summary card per class: teacher/course/student counts + a live
   * breakdown of how many of that class's assessments are pending, approved,
   * rejected, or still drafts. */
  const classSubmissionCards = classes
    .map(cls => {
      const classId = cls._id || cls.id;
      const clsCourses     = coursesForClassId(classId);
      const clsSubmissions = submissionsForClassId(classId);
      const teacherIds = new Set();
      clsCourses.forEach(c => { const tid = c.teacher_id?._id || c.teacher_id; if (tid) teacherIds.add(tid); });
      clsSubmissions.forEach(a => { const tid = a.teacher_id?._id || a.teacher_id; if (tid) teacherIds.add(tid); });
      return {
        cls, classId,
        courseCount:  clsCourses.length,
        teacherCount: teacherIds.size,
        studentCount: classStudents(classId).length,
        ...statusCounts(clsSubmissions),
      };
    })
    .sort((a, b) => (a.cls.name || '').localeCompare(b.cls.name || ''));

  /* Which assessment types are even meaningful for the currently-selected
   * Term scope. Integrated Assessment (IA) only happens in Term 3, but its
   * record is reviewed alongside everything else once Term 3 (the
   * end-of-year view) is selected — so IA shows for Term 3 and for "All
   * Terms", and is hidden while Term 1 or Term 2 is the active header
   * scope. Shared by the module-card type dots, the modal's tabs, and the
   * initial-tab picker so all three always agree. */
  const visibleAssessmentTypes = ASSESSMENT_TYPES.filter(t =>
    t.key !== 'IA' || submissionTermFilter === 'Term 3' || !submissionTermFilter
  );

  /* Every teacher who teaches a course in this class, or who has a
   * submission recorded against it — with per-teacher status counts.
   * Courses with no teacher assigned yet (Course.teacher_id can be null)
   * are grouped into a synthetic "Unassigned" bucket rather than silently
   * dropped, so every course counted in the class card up above is always
   * reachable somewhere in this drill-down — otherwise the class card's
   * "X courses" total would never match what you find after opening it. */
  function teachersForClassId(classId) {
    const clsCourses     = coursesForClassId(classId);
    const clsSubmissions = submissionsForClassId(classId);
    const teacherIds = new Set();
    let hasUnassigned = false;
    clsCourses.forEach(c => { const tid = idStr(c.teacher_id); if (tid) teacherIds.add(tid); else hasUnassigned = true; });
    clsSubmissions.forEach(a => { const tid = idStr(a.teacher_id); if (tid) teacherIds.add(tid); });
    const list = Array.from(teacherIds).map(tid => {
      const teacherObj = teachers.find(t => idStr(t._id || t.id) === tid);
      const tSubs    = clsSubmissions.filter(a => idStr(a.teacher_id) === tid);
      const tCourses = clsCourses.filter(c => idStr(c.teacher_id) === tid);
      return {
        id: tid,
        name: teacherObj?.name || 'Unknown Teacher',
        courseNames: tCourses.map(c => c.name),
        ...statusCounts(tSubs),
      };
    }).sort((a, b) => a.name.localeCompare(b.name));

    if (hasUnassigned) {
      const tCourses = clsCourses.filter(c => !idStr(c.teacher_id));
      list.push({
        id: UNASSIGNED_TEACHER_ID,
        name: 'Unassigned',
        courseNames: tCourses.map(c => c.name),
        ...statusCounts([]), // an assessment always requires a teacher_id, so an unassigned course can never have one
        unassigned: true,
      });
    }
    return list;
  }

  /* Every module (course) a given teacher teaches within a given class, plus
   * a per-type (FA/IA/CA) breakdown of how many assessments of each type
   * they've recorded for it. Powers the "modules taught" drill-down level.
   * `teacherId === UNASSIGNED_TEACHER_ID` pulls in courses with no
   * teacher_id at all — see teachersForClassId above. */
  function modulesForClassTeacher(classId, teacherId) {
    const clsCourses     = coursesForClassId(classId);
    const clsSubmissions = submissionsForClassId(classId);
    const isUnassigned = teacherId === UNASSIGNED_TEACHER_ID;
    const courseIds = new Set();
    clsCourses.forEach(c => {
      const tid = idStr(c.teacher_id);
      if (isUnassigned ? !tid : tid === teacherId) courseIds.add(idStr(c._id || c.id));
    });
    if (!isUnassigned) {
      clsSubmissions.forEach(a => {
        const tid = idStr(a.teacher_id);
        if (tid === teacherId) {
          const cid = idStr(a.course_id);
          if (cid) courseIds.add(cid);
        }
      });
    }
    return Array.from(courseIds).map(cid => {
      const courseObj = clsCourses.find(c => idStr(c._id || c.id) === cid) || courses.find(c => idStr(c._id || c.id) === cid);
      const cSubs = isUnassigned ? [] : clsSubmissions.filter(a =>
        idStr(a.course_id) === cid && idStr(a.teacher_id) === teacherId
      );
      return {
        id: cid,
        course: courseObj,
        ...statusCounts(cSubs),
        types: visibleAssessmentTypes.map(t => ({ ...t, count: cSubs.filter(a => a.type === t.key).length })),
      };
    }).sort((a, b) => (a.course?.name || '').localeCompare(b.course?.name || ''));
  }

  const moduleModalTabs = visibleAssessmentTypes;

  /* Every submission recorded for a given module + teacher + assessment
   * type, already narrowed to whatever the header's Year/Term cards have
   * selected (via scopedSubmissions) AND to the class currently being
   * drilled into. The class check matters whenever the same teacher
   * teaches the same course to more than one class — without it, opening
   * this module from Class A could pull in an assessment actually created
   * for Class B of that same shared course. Normally 0 or 1 entries after
   * that; can be more than 1 only when "All Terms" is selected and the
   * teacher has submitted that type in more than one term. */
  function submissionsForModuleType(courseId, teacherId, type) {
    const classTarget = idStr(submissionClassFilter);
    return scopedSubmissions.filter(a =>
      idStr(a.course_id) === idStr(courseId) &&
      idStr(a.teacher_id) === idStr(teacherId) &&
      a.type === type &&
      (!classTarget || idStr(a.class_id) === classTarget)
    );
  }

  const TERM_RANK = { 'Term 3': 3, 'Term 2': 2, 'Term 1': 1 };
  /* When more than one submission matches (only possible with "All Terms"
   * selected), the most recent term's submission is treated as the primary
   * one shown in the modal. */
  function primarySubmissionFor(courseId, teacherId, type) {
    const list = submissionsForModuleType(courseId, teacherId, type);
    if (list.length === 0) return null;
    if (list.length === 1) return list[0];
    // The one the admin picked (several assessments of one type are allowed).
    const chosen = submissionAssessmentId && list.find(a => idStr(a._id || a.id) === idStr(submissionAssessmentId));
    if (chosen) return chosen;
    // Default: whatever is waiting for review first, then latest term, then newest.
    return [...list].sort((a, b) => {
      const pa = a.submission_status === 'submitted' ? 1 : 0;
      const pb = b.submission_status === 'submitted' ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const tr = (TERM_RANK[b.term] || 0) - (TERM_RANK[a.term] || 0);
      if (tr) return tr;
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    })[0];
  }

  /* Opens the Module Assessment Modal for a given course, defaulting to its
   * first available tab (respecting the Term-based IA gating above), and
   * warms the cache for the OTHER tabs in the background so switching to
   * them is instant instead of showing another full loading spinner. */
  function openModuleModal(courseId) {
    setSubmissionCourseFilter(courseId);
    const firstType = visibleAssessmentTypes[0]?.key || 'FA';
    setSubmissionTypeFilter(firstType);
    setSubmissionAssessmentId('');
    visibleAssessmentTypes.forEach(t => {
      if (t.key === firstType) return; // that one's about to fetch normally
      const primary = primarySubmissionFor(courseId, submissionTeacherFilter, t.key);
      if (primary) prefetchSubmission(primary._id || primary.id);
    });
  }
  function closeModuleModal() {
    setSubmissionCourseFilter('');
    setSubmissionTypeFilter('');
    setSubmissionAssessmentId('');
    setViewingSubmission(null);
  }

  const selectedSubmissionClass   = classes.find(c => (c._id || c.id) === submissionClassFilter) || null;
  const selectedSubmissionTeacher = submissionTeacherFilter === UNASSIGNED_TEACHER_ID
    ? { id: UNASSIGNED_TEACHER_ID, name: 'Unassigned', unassigned: true }
    : teachers.find(t => (t._id || t.id) === submissionTeacherFilter) || null;
  const selectedSubmissionCourse  = courses.find(c => (c._id || c.id) === submissionCourseFilter) || null;

  /* Keeps the modal's embedded preview (viewingSubmission) in sync with
   * whichever assessment the open tab currently points at — including after
   * an Approve/Reject refreshes `submissions`, or when the tab changes. */
  useEffect(() => {
    if (!submissionCourseFilter || !submissionTypeFilter) return;
    const primary = primarySubmissionFor(submissionCourseFilter, submissionTeacherFilter, submissionTypeFilter);
    const currentId = viewingSubmission?.assessment?._id || viewingSubmission?.assessment?.id;
    if (primary) {
      if (primary._id !== currentId) viewSubmission(primary._id);
    } else if (viewingSubmission) {
      setViewingSubmission(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionCourseFilter, submissionTeacherFilter, submissionTypeFilter, submissionAssessmentId, submissions]);

  /* ── Helper: resolve class names for a course (multi or single) ── */
  function getCourseClassNames(c) {
    if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
      return c.class_ids.map(x => {
        if (typeof x === 'object') return x.name || x._id || x.id;
        const found = classes.find(cl => (cl._id || cl.id) === x);
        return found ? found.name : x;
      });
    }
    if (c.class_id) {
      const name = typeof c.class_id === 'object' ? c.class_id.name : null;
      return [name || c.class_id];
    }
    return [];
  }

  /* ── shared select style ── */
  const filterSelect = (active) => ({
    padding: '7px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600,
    cursor: 'pointer', outline: 'none', minWidth: 160,
    border: `1px solid ${active ? '#c2410c' : (dark ? '#333333' : '#e5e7eb')}`,
    background: active ? 'rgba(194, 65, 12,0.08)' : (dark ? '#1f1f1f' : '#f9fafb'),
    color: active ? '#c2410c' : (dark ? '#e2e8f0' : '#404040'),
  });

  return (
    <div>
      <style>{`
        @keyframes spin  { to { transform: rotate(360deg); } }
        @keyframes fadeUp{ from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @media print {
          .no-print  { display: none !important; }
          body       { background: white !important; }
          .print-area{ padding: 0 !important; }
        }
        .course-card:hover { transform: translateY(-2px); box-shadow: 0 8px 30px rgba(194, 65, 12,0.18) !important; }
        .course-card       { transition: all 0.2s ease; }
        .assess-tabbar { scrollbar-width: none; -ms-overflow-style: none; }
        .assess-tabbar::-webkit-scrollbar { display: none; }

        /* ── Top nav tabs (Courses & Modules / Mark Submissions / Reports / Report Settings) ── */
        .assess-tab-btn {
          transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, transform 0.15s ease;
        }
        .assess-tab-btn:hover  { background: rgba(194, 65, 12,0.07); color: #c2410c; }
        .assess-tab-btn:active { transform: scale(0.97); }
        .assess-tab-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px rgba(194, 65, 12,0.35); }
        .assess-tab-icon { transition: transform 0.25s cubic-bezier(.22,1,.36,1); }
        .assess-tab-btn:hover .assess-tab-icon { transform: scale(1.15) rotate(-6deg); }
        .assess-tab-indicator {
          box-shadow: 0 1px 6px rgba(194, 65, 12,0.4);
          transition: transform 0.35s cubic-bezier(.22,1,.36,1), width 0.35s cubic-bezier(.22,1,.36,1);
        }
        @media (max-width: 640px) {
          .assess-page-title { font-size: 18px !important; }
        }

        /* ── Report type selector cards ── */
        .rt-card {
          position: relative;
          transition: transform 0.22s cubic-bezier(.22,1,.36,1), box-shadow 0.22s ease, border-color 0.22s ease, background 0.22s ease;
        }
        .rt-card:hover  { transform: translateY(-3px); }
        .rt-card:active { transform: translateY(-1px) scale(0.99); }
        .rt-card:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(194, 65, 12,0.32), 0 6px 18px rgba(194, 65, 12,0.18); }
        .rt-card:hover .rt-icon { transform: scale(1.08) rotate(-4deg); }
        .rt-icon { transition: transform 0.28s cubic-bezier(.22,1,.36,1); }
        @keyframes rtCheckPop {
          0%   { opacity: 0; transform: scale(0.4) rotate(-25deg); }
          60%  { opacity: 1; transform: scale(1.18) rotate(6deg); }
          100% { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        .rt-check { animation: rtCheckPop 0.4s cubic-bezier(.34,1.56,.64,1); }

        /* ── Filter selects (Reports tab) ── */
        .filter-select {
          transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .filter-select:hover  { border-color: #94a3b8 !important; }
        .filter-select:focus  { border-color: #c2410c !important; box-shadow: 0 0 0 3px rgba(194, 65, 12,0.14); outline: none; }

        /* ── Reports tab action buttons ── */
        .btn-print { transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, color 0.18s ease; }
        .btn-print:hover  { border-color: #c2410c !important; color: #c2410c !important; transform: translateY(-2px); box-shadow: 0 6px 16px rgba(194, 65, 12,0.14); }
        .btn-print:active { transform: translateY(0); }

        .btn-export-pdf { position: relative; overflow: hidden; transition: transform 0.18s ease, box-shadow 0.18s ease; }
        .btn-export-pdf:hover  { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(194, 65, 12,0.4) !important; }
        .btn-export-pdf:active { transform: translateY(0) scale(0.98); }
        .btn-export-pdf::after {
          content: ''; position: absolute; top: 0; left: -60%; width: 40%; height: 100%;
          background: linear-gradient(120deg, transparent, rgba(255,255,255,0.35), transparent);
          transform: skewX(-20deg); pointer-events: none;
        }
        .btn-export-pdf:hover::after { animation: rtShine 0.85s ease; }
        @keyframes rtShine { from { left: -60%; } to { left: 130%; } }

        .btn-clear { transition: all 0.18s ease; }
        .btn-clear:hover { border-color: #ef4444 !important; color: #ef4444 !important; background: rgba(239,68,68,0.05) !important; }

        .badge-ready .pulse-dot { position: relative; display: inline-flex; }
        .badge-ready .pulse-dot::after {
          content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 1.5px solid #10b981;
          opacity: 0.6; animation: rtPulseRing 1.7s ease-out infinite;
        }
        @keyframes rtPulseRing { 0% { transform: scale(0.6); opacity: 0.7; } 100% { transform: scale(1.9); opacity: 0; } }

        /* ── Mark Submissions drill-down: breadcrumb, stat chips, pending badge ──
           Reuses the indigo-only .aop-* card system (grid stagger, class/teacher
           cards, empty states, arrow chip) defined globally in index.css, so this
           tab now shares one visual language with Online Assessment Performance —
           no more per-card rainbow, just depth and motion carrying the brand hue. */
        .msub-crumb-bar {
          display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 18px;
          padding: 8px 10px; border-radius: 13px;
          background: color-mix(in srgb, #c2410c 5%, var(--card-bg));
          border: 1px solid color-mix(in srgb, #c2410c 14%, var(--card-border));
        }
        .msub-crumb-btn {
          display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 9px; cursor: pointer;
          border: 1px solid transparent; background: transparent; color: var(--text-secondary);
          font-size: 12.5px; font-weight: 700;
          transition: background 0.18s ease, color 0.18s ease, transform 0.15s ease, border-color 0.18s ease;
        }
        .msub-crumb-btn:hover:not(:disabled) { transform: translateY(-1px); background: color-mix(in srgb, #c2410c 8%, transparent); }
        .msub-crumb-btn:active:not(:disabled) { transform: translateY(0) scale(0.98); }
        .msub-crumb-btn--active {
          color: #c2410c; background: color-mix(in srgb, #c2410c 12%, transparent);
          border-color: color-mix(in srgb, #c2410c 30%, transparent);
        }
        .msub-crumb-sep { color: var(--text-secondary); opacity: 0.55; flex-shrink: 0; }
        .msub-refresh-btn {
          margin-left: auto; display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 9px;
          border: 1px solid var(--card-border); background: transparent; color: var(--text-secondary);
          font-size: 12px; font-weight: 700; cursor: pointer;
          transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
        }
        .msub-refresh-btn:hover { background: color-mix(in srgb, #c2410c 8%, transparent); color: #c2410c; border-color: color-mix(in srgb, #c2410c 30%, transparent); }

        .msub-pending-chip {
          position: absolute; top: 12px; right: 14px; z-index: 2;
          display: flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 800;
          padding: 3px 9px; border-radius: 20px; color: #fff;
          background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3);
          backdrop-filter: blur(4px);
        }

        .msub-stat-pill {
          display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 700;
          padding: 4px 10px 4px 8px; border-radius: 999px; white-space: nowrap;
          background: color-mix(in srgb, var(--pill-color) 12%, var(--card-bg));
          border: 1px solid color-mix(in srgb, var(--pill-color) 32%, var(--card-border));
          color: var(--pill-color);
          transition: transform 0.15s ease;
        }
        .msub-stat-pill:hover { transform: translateY(-1px); }
        .msub-stat-pill-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--pill-color); flex-shrink: 0; }

        /* ── Academic Year / Term scope selector cards ── */
        .assess-scope-card { transition: transform 0.2s cubic-bezier(.22,1,.36,1), box-shadow 0.2s ease; }
        .assess-scope-card:hover { transform: translateY(-2px); box-shadow: 0 10px 22px rgba(0,0,0,0.28); filter: brightness(1.08); }
        .assess-scope-card:active { transform: translateY(0) scale(0.98); }
        .assess-scope-card:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(255,255,255,0.35), 0 10px 22px rgba(0,0,0,0.28); }
        .assess-scope-menu { animation: assessScopeMenuIn 0.16s ease; }
        @keyframes assessScopeMenuIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
        .assess-scope-menu-item--idle:hover { background: ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.045)'} !important; }

        /* ── Approve / Reject action buttons (Module Assessment Modal) ── */
        .subm-action-btn {
          flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px;
          padding: 13px; border-radius: 13px; font-size: 14px; font-weight: 800;
          border: none; cursor: pointer;
          transition: transform 0.16s cubic-bezier(.22,1,.36,1), box-shadow 0.16s ease, filter 0.16s ease, background 0.16s ease;
        }
        .subm-action-btn:disabled { cursor: default; opacity: 0.55; }
        .subm-action-btn:not(:disabled):hover { transform: translateY(-2px); }
        .subm-action-btn:not(:disabled):active { transform: translateY(0) scale(0.98); }
        .subm-action-icon {
          display: flex; align-items: center; justify-content: center;
          width: 26px; height: 26px; border-radius: 50%; flex-shrink: 0;
        }
        .subm-action-btn--reject {
          background: ${dark ? 'rgba(239,68,68,0.1)' : 'rgba(239,68,68,0.08)'};
          color: #ef4444; border: 1.5px solid rgba(239,68,68,0.35);
        }
        .subm-action-btn--reject:not(:disabled):hover {
          background: rgba(239,68,68,0.16);
          box-shadow: 0 10px 22px rgba(239,68,68,0.18);
          border-color: rgba(239,68,68,0.5);
        }
        .subm-action-icon--reject { border: 1.5px solid rgba(239,68,68,0.45); }
        .subm-action-btn--approve {
          background: linear-gradient(135deg, #c2410c, #7c2d12);
          color: #fff;
          box-shadow: 0 6px 18px rgba(194, 65, 12,0.35);
        }
        .subm-action-btn--approve:not(:disabled):hover {
          box-shadow: 0 12px 28px rgba(194, 65, 12,0.5);
          filter: brightness(1.08);
        }
        .subm-action-icon--approve { border: 1.5px solid rgba(255,255,255,0.55); }

        /* ── Academic Year tab ── */
        .ay-year-card {
          position: relative; overflow: hidden;
          transition: transform 0.22s cubic-bezier(.22,1,.36,1), box-shadow 0.22s ease, border-color 0.22s ease;
        }
        .ay-year-card:hover { transform: translateY(-3px); box-shadow: 0 14px 30px rgba(0,0,0,0.22); }
        .ay-year-card--active { box-shadow: 0 10px 28px rgba(194, 65, 12,0.16); }
        .ay-icon-btn { transition: transform 0.16s cubic-bezier(.22,1,.36,1), box-shadow 0.16s ease, background 0.16s ease, color 0.16s ease; }
        .ay-icon-btn:not(:disabled):hover { transform: translateY(-1px); }
        .ay-icon-btn:not(:disabled):active { transform: translateY(0) scale(0.95); }
        .ay-icon-btn:disabled { cursor: default; opacity: 0.5; }
        .ay-new-btn { position: relative; overflow: hidden; transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease; }
        .ay-new-btn:hover  { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(194, 65, 12,0.45) !important; filter: brightness(1.06); }
        .ay-new-btn:active { transform: translateY(0) scale(0.98); }
        .ay-new-btn::after {
          content: ''; position: absolute; top: 0; left: -60%; width: 40%; height: 100%;
          background: linear-gradient(120deg, transparent, rgba(255,255,255,0.35), transparent);
          transform: skewX(-20deg); pointer-events: none;
        }
        .ay-new-btn:hover::after { animation: rtShine 0.85s ease; }
        @keyframes ayModalIn { from { opacity: 0; transform: translateY(14px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes ayOverlayIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes ayPop { 0% { opacity: 0; transform: scale(0.5); } 60% { opacity: 1; transform: scale(1.15); } 100% { transform: scale(1); } }
        .ay-format-ok { animation: ayPop 0.32s cubic-bezier(.34,1.56,.64,1); }
        .ay-modal-input { transition: border-color 0.18s ease, box-shadow 0.18s ease; }
        .ay-modal-input:focus { border-color: #c2410c !important; box-shadow: 0 0 0 4px rgba(194, 65, 12,0.15); outline: none; }

        /* ── Term open/closed toggle switch ──
           Each term gets its own little glass capsule with a lock/unlock
           icon, the term label, and a true sliding switch (not a plain
           pill) — green-glass/indigo glow when open, warm red-glass when
           closed, with a bouncy thumb and a soft pulsing ring while it's
           in its "on" (open) state so the row reads at a glance. */
        .ay-term-switch-card {
          display: flex; align-items: center; gap: 8px;
          padding: 7px 10px 7px 12px; border-radius: 999px;
          border: 1px solid ${dark ? '#333333' : '#e5e7eb'};
          background: ${dark ? '#1a1a1a' : '#f9fafb'};
          transition: transform 0.2s cubic-bezier(.22,1,.36,1), box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease;
        }
        .ay-term-switch-card:hover { transform: translateY(-1px); }
        .ay-term-switch-card--open {
          border-color: rgba(194, 65, 12,0.35);
          background: ${dark ? 'linear-gradient(135deg, rgba(194, 65, 12,0.14), rgba(194, 65, 12,0.03))' : 'linear-gradient(135deg, #fed7aa, #f9fafb)'};
        }
        .ay-term-switch-card--open:hover { box-shadow: 0 8px 18px rgba(194, 65, 12,0.18); }
        .ay-term-switch-card--closed {
          border-color: rgba(220,38,38,0.28);
          background: ${dark ? 'linear-gradient(135deg, rgba(220,38,38,0.10), rgba(220,38,38,0.02))' : 'linear-gradient(135deg, #fef2f2, #f9fafb)'};
        }
        .ay-term-switch-card--closed:hover { box-shadow: 0 8px 18px rgba(220,38,38,0.14); }
        .ay-term-switch-card--busy { opacity: 0.85; }
        .ay-term-switch-icon {
          display: flex; align-items: center; justify-content: center;
          width: 18px; height: 18px; border-radius: 999px; flex-shrink: 0;
          transition: background 0.2s ease, color 0.2s ease, transform 0.25s cubic-bezier(.34,1.56,.64,1);
        }
        .ay-term-switch-card--open .ay-term-switch-icon { background: rgba(194, 65, 12,0.16); color: #c2410c; }
        .ay-term-switch-card--closed .ay-term-switch-icon { background: rgba(220,38,38,0.14); color: #dc2626; transform: rotate(-8deg); }
        .ay-term-switch-label {
          font-size: 11.5px; font-weight: 800; letter-spacing: 0.01em;
          color: ${dark ? '#c7ccdb' : '#404040'};
        }
        .ay-term-switch-card--closed .ay-term-switch-label { color: #dc2626; }

        .ay-term-switch-track {
          position: relative; flex-shrink: 0;
          width: 38px; height: 21px; padding: 0; border-radius: 999px; border: none; cursor: pointer;
          background: ${dark ? '#333333' : '#d1d5db'};
          transition: background 0.28s ease, box-shadow 0.28s ease;
        }
        .ay-term-switch-track:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(194, 65, 12,0.35); }
        .ay-term-switch-track--on {
          background: linear-gradient(135deg, #c2410c, #7c2d12);
          box-shadow: 0 0 0 1px rgba(194, 65, 12,0.25), 0 2px 8px rgba(194, 65, 12,0.4);
        }
        .ay-term-switch-track--on::after {
          content: ''; position: absolute; inset: -3px; border-radius: 999px;
          border: 1.5px solid rgba(194, 65, 12,0.55); opacity: 0.7;
          animation: aySwitchGlow 2.2s ease-out infinite;
        }
        .ay-term-switch-track--busy { cursor: default; opacity: 0.75; }
        .ay-term-switch-track:not(:disabled):active .ay-term-switch-thumb { width: 19px; }

        .ay-term-switch-thumb {
          position: absolute; top: 2.5px; left: 3px; width: 16px; height: 16px; border-radius: 50%;
          background: #fff; display: flex; align-items: center; justify-content: center;
          box-shadow: 0 1px 3px rgba(0,0,0,0.35);
          transition: transform 0.32s cubic-bezier(.34,1.56,.64,1), width 0.18s ease;
          color: #c2410c;
        }
        .ay-term-switch-track--on .ay-term-switch-thumb { transform: translateX(17px); }
        .ay-term-switch-spin { animation: spin 0.7s linear infinite; }
        @keyframes aySwitchGlow {
          0%   { transform: scale(0.9); opacity: 0.65; }
          70%  { transform: scale(1.25); opacity: 0; }
          100% { transform: scale(1.25); opacity: 0; }
        }
      `}</style>

      {/* ── Page Header ── */}
      <div className="no-print" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <GraduationCap size={20} color="#fff" />
              </div>
              <h1 className="assess-page-title" style={{ fontSize: 22, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313', margin: 0, fontFamily: "'Sora',sans-serif" }}>
                Modules, Submissions and Report Management
              </h1>
            </div>
            <p style={{ fontSize: 13, color: dark ? '#7b839a' : '#6b7280', margin: '0 0 0 50px' }}>
              Manage TVET modules, mark submissions and generate official assessment reports
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <ScopeSelectorCard
              icon={Calendar}
              colorFrom="#c2410c"
              colorTo="#7c2d12"
              value={submissionYearFilter}
              displayValue={submissionYearFilter || 'All Years'}
              onChange={val => setSubmissionYearFilter(val)}
              label="Academic Year"
              title="Scopes Mark Submissions and Reports to this academic year — click to change"
              dark={dark}
              options={(academicYears.length > 0 ? academicYears.map(y => y.name) : YEARS).map(y => ({ value: y, label: y }))}
            />
            <ScopeSelectorCard
              icon={Clock}
              colorFrom="#0ea5e9"
              colorTo="#0369a1"
              value={submissionTermFilter}
              displayValue={submissionTermFilter || 'All Terms'}
              onChange={val => setSubmissionTermFilter(val)}
              label="Term"
              title="Scopes Mark Submissions and Reports to this term — click to change"
              dark={dark}
              options={[{ value: '', label: 'All Terms' }, ...TERMS.map(t => ({ value: t, label: t }))]}
            />
            {[
              { label: 'Courses',     val: courses.length,     color: '#c2410c' },
              { label: 'Assessments', val: scopedAssessmentsCount, color: '#c2410c' },
              { label: 'Students',    val: students.length,    color: '#10b981' },
            ].map(s => (
              <div key={s.label} style={{ padding: '8px 16px', borderRadius: 12, background: s.color + '18', border: '1px solid ' + s.color + '33', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span style={{ fontSize: 18, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.val}</span>
                <span style={{ fontSize: 10, color: dark ? '#7b839a' : '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="assess-tabbar" ref={tabBarRef} style={{ position: 'relative', display: 'flex', gap: 4, marginTop: 20, borderBottom: `2px solid ${dark ? '#262626' : '#e5e7eb'}`, overflowX: 'auto' }}>
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              ref={el => { tabButtonRefs.current[key] = el; }}
              className="assess-tab-btn"
              onClick={() => setTab(key)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px',
                border: 'none', borderRadius: '10px 10px 0 0', flexShrink: 0, whiteSpace: 'nowrap',
                background: tab === key ? (dark ? '#1d2235' : '#fff') : 'transparent',
                color: tab === key ? '#c2410c' : (dark ? '#7b839a' : '#6b7280'),
                fontWeight: tab === key ? 700 : 500, fontSize: 13, cursor: 'pointer',
                marginBottom: -2, position: 'relative',
                boxShadow: tab === key ? '0 -2px 10px rgba(194, 65, 12,0.08)' : 'none',
              }}
            >
              <Icon size={14} className="assess-tab-icon" />
              {label}
            </button>
          ))}
          <div className="assess-tab-indicator" style={{
            position: 'absolute', bottom: -2, height: 2.5, borderRadius: 2,
            background: 'linear-gradient(90deg,#c2410c,#7c2d12)',
            transform: `translateX(${tabIndicator.left}px)`, width: tabIndicator.width,
          }} />
        </div>
      </div>

      {/* ══════════ COURSES TAB ══════════ */}
      {tab === 'courses' && (
        <div className="no-print" style={{ animation: 'fadeUp 0.3s ease' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, background: dark ? '#1f1f1f' : '#f1f5f9', border: `1px solid ${dark ? '#333333' : '#e5e7eb'}` }}>
              <Filter size={12} color={dark ? '#7b839a' : '#6b7280'} />
              <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#7b839a' : '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Filter</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: dark ? '#7b839a' : '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Class</label>
              <select value={courseFilterClass} onChange={e => setCourseFilterClass(e.target.value)} style={filterSelect(courseFilterClass)}>
                <option value="">All Classes</option>
                {classes.map(c => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: dark ? '#7b839a' : '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Teacher</label>
              <select value={courseFilterTeacher} onChange={e => setCourseFilterTeacher(e.target.value)} style={filterSelect(courseFilterTeacher)}>
                <option value="">All Teachers</option>
                {teachers.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: dark ? '#7b839a' : '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Module Type</label>
              <select value={courseFilterCategory} onChange={e => setCourseFilterCategory(e.target.value)} style={filterSelect(courseFilterCategory)}>
                <option value="">All Types</option>
                {ALL_MODULE_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            {hasActiveCourseFilter && (
              <button onClick={() => { setCourseFilterTeacher(''); setCourseFilterCategory(''); setCourseFilterClass(''); }} style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: 'transparent', color: dark ? '#7b839a' : '#6b7280', fontSize: 12, cursor: 'pointer', fontWeight: 600, alignSelf: 'flex-end' }}>
                Clear
              </button>
            )}
            {hasActiveCourseFilter && (
              <div style={{ alignSelf: 'flex-end', padding: '7px 12px', borderRadius: 8, background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.2)' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#c2410c' }}>{filteredCourses.length} module{filteredCourses.length !== 1 ? 's' : ''} found</span>
              </div>
            )}

            {/* View toggle */}
            <div style={{ alignSelf: 'flex-end', display: 'flex', gap: 2, padding: 3, borderRadius: 9, background: dark ? '#1f1f1f' : '#f1f5f9', border: `1px solid ${dark ? '#333333' : '#e5e7eb'}` }}>
              {[
                { key: 'cards', icon: '⊞', title: 'Card view' },
                { key: 'table', icon: '☰', title: 'Table view' },
              ].map(v => (
                <button key={v.key} title={v.title} onClick={() => setCourseView(v.key)} style={{
                  width: 28, height: 28, borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 14,
                  background: courseView === v.key ? (dark ? '#333333' : '#fff') : 'transparent',
                  color: courseView === v.key ? '#c2410c' : (dark ? '#7b839a' : '#9ca3af'),
                  boxShadow: courseView === v.key ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
                  transition: 'all 0.15s',
                }}>{v.icon}</button>
              ))}
            </div>

            <button onClick={openCreateCourse} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 7, padding: '8px 20px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 16px rgba(194, 65, 12,0.4)', alignSelf: 'flex-end' }}>
              <Plus size={14} /> Add Module
            </button>
          </div>

          {!hasActiveCourseFilter && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {MODULE_CATEGORIES.map(cat => {
                const cb = catBadge(cat, dark);
                return (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 20, background: cb.bg, border: `1px solid ${cb.border}` }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: cb.dot }} />
                    <span style={{ fontSize: 11, fontWeight: 600, color: cb.text }}>{cat}</span>
                    <span style={{ fontSize: 11, color: cb.text + '80' }}>({courses.filter(c => c.category === cat).length})</span>
                  </div>
                );
              })}
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: 80 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', border: '3px solid #c2410c', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite', margin: '0 auto 14px' }} />
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', fontSize: 13 }}>Loading modules…</p>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div style={{ ...card, textAlign: 'center', padding: 70 }}>
              <div style={{ width: 70, height: 70, borderRadius: 20, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
                <BookOpen size={30} color="#fff" />
              </div>
              <p style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 17, margin: '0 0 6px' }}>
                {hasActiveCourseFilter ? 'No modules match your filters' : 'No Modules Yet'}
              </p>
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 0 20px', fontSize: 13 }}>
                {hasActiveCourseFilter ? 'Try adjusting the class, teacher or type filters above.' : 'Add TVET modules to assign teachers and track assessments.'}
              </p>
              {!hasActiveCourseFilter && (
                <button onClick={openCreateCourse} style={{ padding: '9px 20px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                  <Plus size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} />Add Your First Module
                </button>
              )}
            </div>
          ) : (
            ALL_MODULE_CATEGORIES.map(cat => {
              const catCourses = filteredCourses.filter(c => (c.category || 'Complementary modules') === cat);
              if (catCourses.length === 0) return null;
              const cb = catBadge(cat, dark);
              return (
                <div key={cat} style={{ marginBottom: 24 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <div style={{ height: 2, width: 20, background: cb.dot, borderRadius: 2 }} />
                    <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: cb.text, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{cat}</h3>
                    <div style={{ height: 2, flex: 1, background: cb.dot + '20', borderRadius: 2 }} />
                    <span style={{ fontSize: 11, color: cb.text, fontWeight: 700 }}>{catCourses.length} modules</span>
                  </div>

                  {courseView === 'cards' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 14 }}>
                      {catCourses.map(c => {
                        const classNames = getCourseClassNames(c);
                        return (
                          <div key={c._id} className="course-card" style={{ ...card, position: 'relative', overflow: 'hidden', boxShadow: dark ? '0 4px 24px rgba(0,0,0,0.3)' : '0 2px 12px rgba(0,0,0,0.06)', padding: 16 }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: cb.dot }} />
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
                              <div style={{ flex: 1 }}>
                                {c.code && <div style={{ fontSize: 10, fontWeight: 800, color: cb.text, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 3 }}>{c.code}</div>}
                                <p style={{ fontSize: 13, fontWeight: 700, color: dark ? '#e8ecf4' : '#131313', margin: 0, lineHeight: 1.4 }}>{c.name}</p>
                              </div>
                              <div style={{ display: 'flex', gap: 5, marginLeft: 8 }}>
                                <button onClick={() => openEditCourse(c)} style={{ width: 28, height: 28, borderRadius: 7, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Edit2 size={11} color={dark ? '#7b839a' : '#6b7280'} />
                                </button>
                                <button onClick={() => deleteCourse(c._id)} style={{ width: 28, height: 28, borderRadius: 7, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.07)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Trash2 size={11} color="#ef4444" />
                                </button>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                              <div style={{ padding: '2px 8px', borderRadius: 6, background: cb.bg, border: `1px solid ${cb.border}` }}>
                                <span style={{ fontSize: 9, fontWeight: 800, color: cb.text, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{cat.replace(' modules', '')}</span>
                              </div>
                              <div style={{ padding: '3px 9px', borderRadius: 6, background: cb.bg, border: `1px solid ${cb.border}` }}>
                                <span style={{ fontSize: 10, fontWeight: 700, color: cb.text }}>Weight: {c.total_marks || 100} marks</span>
                              </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {classNames.length > 0 && (
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 11, color: dark ? '#7b839a' : '#6b7280' }}>
                                  <School size={10} color={dark ? '#7b839a' : '#9ca3af'} style={{ marginTop: 2, flexShrink: 0 }} />
                                  <div>
                                    {classNames.length === 1
                                      ? <span>Class: <strong style={{ color: dark ? '#e2e8f0' : '#404040' }}>{classNames[0]}</strong></span>
                                      : (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                                          <span style={{ marginRight: 2 }}>Classes:</span>
                                          {classNames.map((n, i) => (
                                            <span key={i} style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 5, background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.2)', color: '#c2410c' }}>{n}</span>
                                          ))}
                                        </div>
                                      )}
                                  </div>
                                </div>
                              )}
                              {c.teacher_id && <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: dark ? '#7b839a' : '#6b7280' }}><UserCheck size={10} color={dark ? '#7b839a' : '#9ca3af'} />Teacher: <strong style={{ color: dark ? '#e2e8f0' : '#404040' }}>{c.teacher_id?.name || 'Assigned'}</strong></div>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* ── Table view ── */
                    <div style={{ borderRadius: 12, overflow: 'hidden', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                      <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                        <thead>
                          <tr style={{ background: dark ? '#1f1f1f' : '#f9fafb', borderBottom: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                            {['Code', 'Module Name', 'Weight', 'Classes', 'Teacher', 'Actions'].map(h => (
                              <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: dark ? '#7b839a' : '#6b7280', textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'left', whiteSpace: 'nowrap' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {catCourses.map((c, i) => {
                            const classNames = getCourseClassNames(c);
                            return (
                              <tr key={c._id} style={{ background: i % 2 === 0 ? 'transparent' : (dark ? '#ffffff04' : '#fafbfd'), borderBottom: `1px solid ${dark ? '#262626' : '#f1f5f9'}` }}>
                                <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                  {c.code
                                    ? <span style={{ fontSize: 11, fontWeight: 800, fontFamily: 'monospace', color: cb.text, background: cb.bg, padding: '2px 7px', borderRadius: 5, border: `1px solid ${cb.border}` }}>{c.code}</span>
                                    : <span style={{ color: dark ? '#4a5068' : '#d1d5db', fontSize: 12 }}>—</span>}
                                </td>
                                <td style={{ padding: '10px 14px' }}>
                                  <span style={{ fontSize: 13, fontWeight: 600, color: dark ? '#e8ecf4' : '#131313' }}>{c.name}</span>
                                </td>
                                <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                  <span style={{ fontSize: 12, fontWeight: 700, color: cb.text }}>{c.total_marks || 100}</span>
                                  <span style={{ fontSize: 11, color: dark ? '#7b839a' : '#9ca3af', marginLeft: 3 }}>marks</span>
                                </td>
                                <td style={{ padding: '10px 14px' }}>
                                  {classNames.length === 0
                                    ? <span style={{ color: dark ? '#4a5068' : '#d1d5db', fontSize: 12 }}>—</span>
                                    : (
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                        {classNames.map((n, idx) => (
                                          <span key={idx} style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.2)', color: '#c2410c', whiteSpace: 'nowrap' }}>{n}</span>
                                        ))}
                                      </div>
                                    )}
                                </td>
                                <td style={{ padding: '10px 14px', fontSize: 12, color: dark ? '#c4c9d4' : '#404040', whiteSpace: 'nowrap' }}>
                                  {c.teacher_id?.name || <span style={{ color: dark ? '#4a5068' : '#d1d5db' }}>—</span>}
                                </td>
                                <td style={{ padding: '10px 14px' }}>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <button onClick={() => openEditCourse(c)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 7, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#94a3b8' : '#6b7280', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                      <Edit2 size={10} /> Edit
                                    </button>
                                    <button onClick={() => deleteCourse(c._id)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 7, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.07)', color: '#ef4444', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                                      <Trash2 size={10} /> Delete
                                    </button>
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
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ══════════ ACADEMIC YEAR TAB ══════════ */}
      {/* ══════════ ACADEMIC YEAR TAB ══════════ */}
      {tab === 'academicYear' && (
        <div className="no-print" style={{ animation: 'fadeUp 0.3s ease' }}>

          {/* ── Header banner: intro + live stats + New Academic Year CTA ── */}
          <div className="hero-card" style={{
            position: 'relative', overflow: 'hidden', marginBottom: 22, borderRadius: 20, padding: 24,
            background: 'var(--hero-bg)',
            border: '1px solid var(--hero-border)',
          }}>
            <div style={{ position: 'absolute', top: -50, right: -40, width: 220, height: 220, borderRadius: '50%', background: 'var(--hero-glow)', pointerEvents: 'none' }} />
            <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 54, height: 54, borderRadius: 16, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 10px 24px rgba(194, 65, 12,0.4)' }}>
                  <Calendar size={24} color="#fff" />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>Academic Year</h2>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: dark ? '#9aa2c0' : '#6b7280', maxWidth: 480 }}>
                    Set the current academic year. All new mark-recording activity by teachers automatically belongs to whichever year is active here — teachers can't change it themselves.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {/* Live stats */}
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ padding: '8px 14px', borderRadius: 12, background: dark ? 'rgba(194, 65, 12,0.12)' : '#fff', border: `1px solid ${dark ? '#4a2818' : '#fdba74'}`, textAlign: 'center', minWidth: 64 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: '#c2410c', lineHeight: 1.1 }}>{academicYears.length}</div>
                    <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dark ? '#7b839a' : '#9ca3af' }}>Years</div>
                  </div>
                  <div style={{ padding: '8px 14px', borderRadius: 12, background: dark ? 'rgba(16,185,129,0.1)' : '#fff', border: `1px solid ${dark ? '#1f3a34' : '#d1fae5'}`, textAlign: 'center', minWidth: 90 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#10b981', lineHeight: 1.3, whiteSpace: 'nowrap' }}>{activeAcademicYear?.name || '—'}</div>
                    <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dark ? '#7b839a' : '#9ca3af' }}>Active Year</div>
                  </div>
                  {activeAcademicYear && (
                    <div style={{ padding: '8px 14px', borderRadius: 12, background: dark ? 'rgba(245,158,11,0.1)' : '#fff', border: `1px solid ${dark ? '#3a331f' : '#fde68a'}`, textAlign: 'center', minWidth: 74 }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#f59e0b', lineHeight: 1.1 }}>
                        {TERMS.length - (activeAcademicYear.disabled_terms || []).length}/{TERMS.length}
                      </div>
                      <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dark ? '#7b839a' : '#9ca3af' }}>Open Terms</div>
                    </div>
                  )}
                </div>

                <button
                  className="ay-new-btn"
                  onClick={() => setShowYearModal(true)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderRadius: 13, border: 'none',
                    background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontSize: 13.5, fontWeight: 800,
                    cursor: 'pointer', boxShadow: '0 8px 22px rgba(194, 65, 12,0.4)',
                  }}
                >
                  <span style={{ width: 22, height: 22, borderRadius: 7, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Plus size={13} />
                  </span>
                  New Academic Year
                </button>
              </div>
            </div>
          </div>

          {/* ── Years grid ── */}
          {academicYearsLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill,minmax(360px,1fr))', gap: 16 }}>
              {[0, 1].map(i => (
                <div key={i} style={{ ...card, height: 148 }}>
                  <div className="ta-skel" style={{ width: '55%', height: 16, borderRadius: 6, background: dark ? '#1c2233' : '#eef0f4', marginBottom: 10 }} />
                  <div className="ta-skel" style={{ width: '35%', height: 11, borderRadius: 6, background: dark ? '#1c2233' : '#eef0f4', marginBottom: 24 }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[0, 1, 2].map(j => <div key={j} className="ta-skel" style={{ width: 78, height: 24, borderRadius: 999, background: dark ? '#1c2233' : '#eef0f4' }} />)}
                  </div>
                </div>
              ))}
            </div>
          ) : academicYears.length === 0 ? (
            <div style={{ ...card, textAlign: 'center', padding: 60 }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Calendar size={28} color="#fff" />
              </div>
              <p style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 800, fontSize: 16, margin: '0 0 6px' }}>No academic years yet</p>
              <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 0 20px' }}>Create your school's first academic year to get started.</p>
              <button
                className="ay-new-btn"
                onClick={() => setShowYearModal(true)}
                style={{ padding: '10px 22px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontSize: 13, fontWeight: 800, cursor: 'pointer', boxShadow: '0 8px 20px rgba(194, 65, 12,0.35)' }}
              >
                <Plus size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />New Academic Year
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill,minmax(360px,1fr))', gap: 16 }}>
              {[...academicYears].sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(y => {
                const disabledTerms = y.disabled_terms || [];
                const openCount = TERMS.length - disabledTerms.length;
                return (
                  <div
                    key={y.id || y._id}
                    className={`ay-year-card${y.is_active ? ' ay-year-card--active' : ''}`}
                    style={{
                      padding: 18, borderRadius: 16,
                      border: `1.5px solid ${y.is_active ? '#c2410c' : (dark ? '#333333' : '#e5e7eb')}`,
                      background: y.is_active
                        ? (dark ? 'linear-gradient(160deg,rgba(194, 65, 12,0.14),rgba(194, 65, 12,0.03))' : 'linear-gradient(160deg,#eef0ff,#fff)')
                        : (dark ? '#171717' : '#fff'),
                    }}
                  >
                    {y.is_active && (
                      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg,#c2410c,#ea580c,#c2410c)' }} />
                    )}

                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                        <div style={{
                          width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                          background: y.is_active ? 'linear-gradient(135deg,#c2410c,#7c2d12)' : (dark ? '#1f1f1f' : '#f3f4f6'),
                        }}>
                          <Calendar size={17} color={y.is_active ? '#fff' : (dark ? '#7b839a' : '#9ca3af')} />
                        </div>
                        <div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>{y.name}</div>
                          {y.is_active ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2, padding: '2px 8px', borderRadius: 999, background: 'rgba(194, 65, 12,0.15)' }}>
                              <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#c2410c' }} />
                              <span style={{ fontSize: 10, fontWeight: 800, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Current / Active</span>
                            </div>
                          ) : (
                            <div style={{ fontSize: 11, color: dark ? '#7b839a' : '#9ca3af', marginTop: 2 }}>
                              {openCount === TERMS.length ? 'All terms open' : openCount === 0 ? 'Fully closed' : `${openCount}/${TERMS.length} terms open`}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        {!y.is_active && (
                          <button
                            className="ay-icon-btn"
                            onClick={() => activateAcademicYear(y.id || y._id, y.name)}
                            title={`Set ${y.name} as the active academic year`}
                            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, border: 'none', background: '#c2410c', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 3px 10px rgba(194, 65, 12,0.35)' }}
                          >
                            <CheckCircle2 size={13} /> Set Active
                          </button>
                        )}
                        {!y.is_active && (
                          <button
                            className="ay-icon-btn"
                            onClick={() => deleteAcademicYear(y.id || y._id, y.name)}
                            title="Delete this academic year"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: 9, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: 'transparent', color: '#dc2626', cursor: 'pointer', flexShrink: 0 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* ── Per-term open/closed toggles ──
                        Closing a term blocks teachers from creating or
                        recording marks for NEW assessments in it — it
                        never touches assessments/marks already recorded
                        there. Works for any year, not just the active
                        one, so terms can be pre-closed ahead of time.
                        Optimistically flips on click — no page/tab reload,
                        just this one pill updating (with its own tiny
                        spinner) while the request settles. ── */}
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 14, borderTop: `1px dashed ${dark ? '#333333' : '#e5e7eb'}` }}>
                      {TERMS.map(t => {
                        const isOpen = !disabledTerms.includes(t);
                        const busy = termToggleBusyKey === `${y.id || y._id}:${t}`;
                        return (
                          <div
                            key={t}
                            className={`ay-term-switch-card${isOpen ? ' ay-term-switch-card--open' : ' ay-term-switch-card--closed'}${busy ? ' ay-term-switch-card--busy' : ''}`}
                          >
                            <span className="ay-term-switch-icon">
                              {isOpen ? <Unlock size={11} /> : <Lock size={11} />}
                            </span>
                            <span className="ay-term-switch-label">{t}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isOpen}
                              aria-label={`${t} ${isOpen ? 'open' : 'closed'}`}
                              disabled={busy}
                              onClick={() => setTermStatus(y.id || y._id, y.name, t, !isOpen)}
                              title={isOpen ? `Click to close ${t} — teachers won't be able to create/record assessments in it` : `Click to reopen ${t}`}
                              className={`ay-term-switch-track${isOpen ? ' ay-term-switch-track--on' : ''}${busy ? ' ay-term-switch-track--busy' : ''}`}
                            >
                              <span className="ay-term-switch-thumb">
                                {busy && <RefreshCw size={9} className="ay-term-switch-spin" />}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ marginTop: 16, padding: '14px 18px', borderRadius: 14, background: dark ? '#1f1f1f' : '#f0f9ff', border: `1px solid ${dark ? '#333333' : '#bae6fd'}`, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 15, lineHeight: 1 }}>💡</span>
            <p style={{ margin: 0, fontSize: 12, color: dark ? '#9aa2c0' : '#0369a1', lineHeight: 1.6 }}>
              <strong>Tip:</strong> Switching the active year doesn't touch existing assessments or marks — they stay tied to the year they were recorded in. Only new assessments teachers create from now on will use{activeAcademicYear ? ` "${activeAcademicYear.name}"` : ' the new active year'}.
            </p>
          </div>

          {/* ── Create Academic Year — modal ── */}
          {showYearModal && (() => {
            const trimmed = newYearName.trim();
            const formatOk = /^\d{4}-\d{4}$/.test(trimmed) && Number(trimmed.split('-')[1]) === Number(trimmed.split('-')[0]) + 1;
            const duplicate = formatOk && academicYears.some(y => y.name === trimmed);
            return (
              <div
                onClick={e => { if (e.target === e.currentTarget && !academicYearBusy) { setShowYearModal(false); setNewYearName(''); } }}
                style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(8,11,20,0.72)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, animation: 'ayOverlayIn 0.18s ease' }}
              >
                <div style={{
                  width: 460, borderRadius: 22, overflow: 'hidden',
                  background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#232a3d' : '#e5e7eb'}`,
                  boxShadow: '0 40px 90px rgba(6,10,20,0.5)', animation: 'ayModalIn 0.22s cubic-bezier(.22,1,.36,1)',
                }}>
                  {/* Gradient header */}
                  <div style={{ position: 'relative', overflow: 'hidden', padding: '26px 28px 22px', background: 'linear-gradient(135deg,#7c2d12,#c2410c 60%,#ea580c)' }}>
                    <div style={{ position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.16), transparent 70%)' }} />
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 13 }}>
                      <div style={{ width: 44, height: 44, borderRadius: 13, background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, backdropFilter: 'blur(6px)' }}>
                        <Calendar size={19} color="#fff" />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>New Academic Year</h2>
                        <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'rgba(255,255,255,0.78)' }}>Add another year to the school's calendar</p>
                      </div>
                      <button
                        onClick={() => { setShowYearModal(false); setNewYearName(''); }}
                        style={{ border: 'none', background: 'rgba(255,255,255,0.16)', borderRadius: 9, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                      >
                        <X size={16} color="#fff" />
                      </button>
                    </div>
                  </div>

                  <div style={{ padding: '24px 28px 28px' }}>
                    <label style={labelStyle}>Academic Year</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        autoFocus
                        value={newYearName}
                        onChange={e => setNewYearName(e.target.value)}
                        placeholder="e.g. 2027-2028"
                        className="ay-modal-input"
                        onKeyDown={e => { if (e.key === 'Enter' && formatOk && !duplicate) createAcademicYear(); }}
                        style={{ ...inputStyle, padding: '12px 40px 12px 14px', fontSize: 15, fontWeight: 700, border: `1.5px solid ${trimmed ? (formatOk && !duplicate ? '#10b981' : '#dc2626') : (dark ? '#333333' : '#d1d5db')}` }}
                      />
                      {trimmed && (
                        <span className="ay-format-ok" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)' }}>
                          {formatOk && !duplicate
                            ? <CheckCircle2 size={18} color="#10b981" />
                            : <XCircle size={18} color="#dc2626" />}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 11.5, color: trimmed && !formatOk ? '#dc2626' : trimmed && duplicate ? '#dc2626' : (dark ? '#7b839a' : '#9ca3af') }}>
                      {trimmed && duplicate
                        ? `"${trimmed}" already exists.`
                        : trimmed && !formatOk
                          ? 'Must be two consecutive years, e.g. "2027-2028".'
                          : 'Format: two consecutive years, e.g. "2027-2028".'}
                    </p>

                    <div style={{ marginTop: 18, padding: '12px 14px', borderRadius: 12, background: dark ? '#1f1f1f' : '#f0f9ff', border: `1px solid ${dark ? '#333333' : '#bae6fd'}`, display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                      <Sparkles size={14} color="#c2410c" style={{ flexShrink: 0, marginTop: 1 }} />
                      <p style={{ margin: 0, fontSize: 11.5, color: dark ? '#9aa2c0' : '#0369a1', lineHeight: 1.6 }}>
                        New years start with every term open and inactive — nothing changes for teachers until you set it active.
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
                      <button
                        onClick={() => { setShowYearModal(false); setNewYearName(''); }}
                        disabled={academicYearBusy}
                        style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#94a3b8' : '#6b7280', fontSize: 13, fontWeight: 700, cursor: academicYearBusy ? 'default' : 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={createAcademicYear}
                        disabled={!formatOk || duplicate || academicYearBusy}
                        style={{
                          flex: 2, padding: '12px', borderRadius: 12, border: 'none',
                          background: (!formatOk || duplicate || academicYearBusy) ? (dark ? '#333333' : '#e5e7eb') : 'linear-gradient(135deg,#c2410c,#7c2d12)',
                          color: (!formatOk || duplicate || academicYearBusy) ? (dark ? '#4a5568' : '#9ca3af') : '#fff',
                          fontSize: 13, fontWeight: 800,
                          cursor: (!formatOk || duplicate || academicYearBusy) ? 'not-allowed' : 'pointer',
                          boxShadow: (!formatOk || duplicate || academicYearBusy) ? 'none' : '0 8px 20px rgba(194, 65, 12,0.4)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                        }}
                      >
                        {academicYearBusy ? <RefreshCw size={14} style={{ animation: 'spin 0.6s linear infinite' }} /> : <Plus size={14} />}
                        {academicYearBusy ? 'Creating…' : 'Create Academic Year'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}


      {tab === 'submissions' && (
        <div className="no-print" style={{ animation: 'fadeUp 0.3s ease' }}>

          {/* ── Breadcrumb: All Classes → Class → Teacher (module + type live in the modal) ── */}
          <div className="msub-crumb-bar">
            <button
              className={`msub-crumb-btn${!submissionClassFilter ? ' msub-crumb-btn--active' : ''}`}
              onClick={() => { setSubmissionClassFilter(''); setSubmissionTeacherFilter(''); setSubmissionCourseFilter(''); setSubmissionTypeFilter(''); }}
            >
              <School size={13} /> All Classes
            </button>

            {submissionClassFilter && (
              <>
                <ChevronRight size={13} className="msub-crumb-sep" />
                <button
                  className={`msub-crumb-btn${!submissionTeacherFilter ? ' msub-crumb-btn--active' : ''}`}
                  onClick={() => { setSubmissionTeacherFilter(''); setSubmissionCourseFilter(''); setSubmissionTypeFilter(''); }}
                >
                  <Users size={13} /> {selectedSubmissionClass?.name || 'Class'}
                </button>
              </>
            )}

            {submissionTeacherFilter && (
              <>
                <ChevronRight size={13} className="msub-crumb-sep" />
                <button
                  className={`msub-crumb-btn${!submissionCourseFilter ? ' msub-crumb-btn--active' : ''}`}
                  onClick={() => { setSubmissionCourseFilter(''); setSubmissionTypeFilter(''); }}
                >
                  <User2 size={13} /> {selectedSubmissionTeacher?.name || 'Teacher'}
                </button>
              </>
            )}

            <button onClick={fetchSubmissions} className="msub-refresh-btn">
              <RefreshCw size={12} /> Refresh
            </button>
          </div>

          {!submissionClassFilter ? (
            /* ═══ LEVEL 1: Class cards ═══ */
            classSubmissionCards.length === 0 ? (
              <div className="aop-empty">
                <div className="aop-empty-icon"><School size={24} /></div>
                <p style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14.5 }}>No classes yet</p>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Create a class first to start reviewing mark submissions.</p>
              </div>
            ) : (
              <div className="aop-grid">
                {classSubmissionCards.map(({ cls, classId, courseCount, teacherCount, studentCount, total, pending, approved, rejected, draft }, idx) => (
                  <button
                    key={classId}
                    className="aop-class-card"
                    onClick={() => setSubmissionClassFilter(classId)}
                    style={{ '--i': idx }}
                  >
                    <div className="aop-class-banner">
                      <div className="aop-class-shine" />
                      <div className="aop-class-badge"><School size={12} /> Class</div>
                      <div className="aop-class-name">{cls.name}</div>
                      <div className="aop-class-sub">
                        {teacherCount} teacher{teacherCount !== 1 ? 's' : ''} · {courseCount} course{courseCount !== 1 ? 's' : ''} · {studentCount} student{studentCount !== 1 ? 's' : ''}
                      </div>
                      {pending > 0 && (
                        <span className="msub-pending-chip">
                          <Clock size={10} /> {pending} pending
                        </span>
                      )}
                    </div>
                    <div style={{ padding: '14px 18px 4px', display: 'flex', gap: 6, flexWrap: 'wrap', minHeight: 30 }}>
                      <StatPill color="#f59e0b" label="Pending"  value={pending} />
                      <StatPill color="#10b981" label="Approved" value={approved} />
                      <StatPill color="#ef4444" label="Rejected" value={rejected} />
                      <StatPill color="#9ca3af" label="Draft"    value={draft} />
                    </div>
                    <div className="aop-class-foot">
                      <span className="aop-class-foot-item accent">{total} assessment{total !== 1 ? 's' : ''} total</span>
                      <div className="aop-assess-arrow"><ChevronRight size={15} /></div>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : !submissionTeacherFilter ? (
            /* ═══ LEVEL 2: Teacher cards for the selected class ═══ */
            (() => {
              const classTeachers = teachersForClassId(submissionClassFilter);
              return classTeachers.length === 0 ? (
                <div className="aop-empty">
                  <div className="aop-empty-icon"><Users size={24} /></div>
                  <p style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14.5 }}>No teachers found</p>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    No teacher is assigned to a course in <strong>{selectedSubmissionClass?.name}</strong> yet.
                  </p>
                </div>
              ) : (
                <div className="aop-grid">
                  {classTeachers.map((t, idx) => (
                    <button
                      key={t.id}
                      className="aop-teacher-card"
                      onClick={() => setSubmissionTeacherFilter(t.id)}
                      style={{ '--i': idx, borderColor: t.unassigned ? (dark ? '#3a3220' : '#fde68a') : undefined }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
                          background: t.unassigned ? (dark ? '#2a2818' : '#fef3c7') : 'linear-gradient(135deg,#c2410c,#7c2d12)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: t.unassigned ? '#f59e0b' : '#fff', fontWeight: 800, fontSize: 14,
                          boxShadow: t.unassigned ? 'none' : '0 6px 16px color-mix(in srgb, #c2410c 40%, transparent)',
                          transition: 'transform 0.3s cubic-bezier(.34,1.56,.64,1)',
                        }}>
                          {t.unassigned ? <Users size={18} /> : initials(t.name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: t.unassigned ? '#f59e0b' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</p>
                          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {t.unassigned ? 'No teacher assigned to these modules yet' : (t.courseNames.length ? t.courseNames.join(', ') : 'No course assigned')}
                          </p>
                        </div>
                        <div className="aop-assess-arrow" style={{ flexShrink: 0 }}><ChevronRight size={15} /></div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12, minHeight: 30 }}>
                        <StatPill color="#f59e0b" label="Pending"  value={t.pending} />
                        <StatPill color="#10b981" label="Approved" value={t.approved} />
                        <StatPill color="#ef4444" label="Rejected" value={t.rejected} />
                        <StatPill color="#9ca3af" label="Draft"    value={t.draft} />
                        {t.total === 0 && (
                          <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                            {t.unassigned ? `${t.courseNames.length} module${t.courseNames.length !== 1 ? 's' : ''} awaiting a teacher` : 'No assessments yet'}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              );
            })()
          ) : (
            /* ═══ LEVEL 3: Modules the selected teacher teaches in this class ═══ */
            (() => {
              const teacherModules = modulesForClassTeacher(submissionClassFilter, submissionTeacherFilter);
              return teacherModules.length === 0 ? (
                <div className="aop-empty">
                  <div className="aop-empty-icon"><BookOpen size={24} /></div>
                  <p style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14.5 }}>No modules found</p>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    <strong>{selectedSubmissionTeacher?.name}</strong> doesn't teach any module in <strong>{selectedSubmissionClass?.name}</strong> yet.
                  </p>
                </div>
              ) : (
                <div className="aop-grid">
                  {teacherModules.map((m, idx) => {
                    const cb = catBadge(m.course?.category, dark);
                    return (
                      <button
                        key={m.id}
                        className="aop-teacher-card"
                        onClick={() => openModuleModal(m.id)}
                        style={{ '--i': idx }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div style={{
                            width: 44, height: 44, borderRadius: 14, flexShrink: 0,
                            background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex',
                            alignItems: 'center', justifyContent: 'center', color: '#fff',
                            boxShadow: '0 6px 16px color-mix(in srgb, #c2410c 40%, transparent)',
                          }}>
                            <BookOpen size={19} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.course?.name || 'Untitled Module'}</p>
                            {m.course?.category && (
                              <span style={{ display: 'inline-block', marginTop: 3, fontSize: 9, fontWeight: 800, padding: '2px 7px', borderRadius: 5, background: cb.bg, color: cb.text, border: `1px solid ${cb.border}`, textTransform: 'uppercase' }}>
                                {m.course.category.replace(' modules', '')}
                              </span>
                            )}
                          </div>
                          <div className="aop-assess-arrow" style={{ flexShrink: 0 }}><ChevronRight size={15} /></div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12, minHeight: 30 }}>
                          <StatPill color="#f59e0b" label="Pending"  value={m.pending} />
                          <StatPill color="#10b981" label="Approved" value={m.approved} />
                          <StatPill color="#ef4444" label="Rejected" value={m.rejected} />
                          <StatPill color="#9ca3af" label="Draft"    value={m.draft} />
                          {m.total === 0 && (
                            <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 600 }}>No assessments yet</span>
                          )}
                        </div>
                        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--card-border)', display: 'flex', gap: 8 }}>
                          {m.types.map(t => (
                            <span key={t.key} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: t.count ? t.color : 'var(--text-secondary)' }}>
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: t.count ? t.color : 'var(--card-border)', display: 'inline-block' }} />
                              {t.short}{t.count ? '' : ' —'}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })()
          )}

          {/* ═══ Module Assessment Modal: tabs for FA / IA / CA, with an
              embedded, polished student-marks preview + Approve/Reject ═══ */}
          {submissionCourseFilter && (() => {
            const modalTabs = moduleModalTabs;
            const activeType = submissionTypeFilter || modalTabs[0]?.key || 'FA';
            const activeTypeMeta = ASSESSMENT_TYPES.find(t => t.key === activeType) || modalTabs[0];
            const matches = submissionsForModuleType(submissionCourseFilter, submissionTeacherFilter, activeType);
            const primary = primarySubmissionFor(submissionCourseFilter, submissionTeacherFilter, activeType);
            // Every assessment of this type, oldest first (Formative, Formative 2, …)
            const pickList = [...matches].sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
            const pickStatus = {
              draft:     { label: 'Draft',    color: '#9ca3af' },
              submitted: { label: 'Pending',  color: '#f59e0b' },
              approved:  { label: 'Approved', color: '#10b981' },
              rejected:  { label: 'Rejected', color: '#ef4444' },
            };

            return (
              <div onClick={e => { if (e.target === e.currentTarget) closeModuleModal(); }} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                <div style={{ width: 780, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', borderRadius: 20, background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#1e2535' : '#e5e7eb'}`, padding: 0, boxShadow: '0 32px 80px rgba(0,0,0,0.4)' }}>

                  {/* Header */}
                  <div style={{ padding: '22px 26px 0', position: 'sticky', top: 0, background: dark ? '#171717' : '#fff', zIndex: 2 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 42, height: 42, borderRadius: 13, flexShrink: 0, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                          <BookOpen size={18} />
                        </div>
                        <div>
                          <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>{selectedSubmissionCourse?.name || 'Module'}</h3>
                          <p style={{ margin: '3px 0 0', fontSize: 12, color: dark ? '#7b839a' : '#9ca3af' }}>
                            {selectedSubmissionTeacher?.name} · {selectedSubmissionClass?.name}
                            {submissionTermFilter && <> · {submissionTermFilter}</>}
                            {submissionYearFilter && <> · {submissionYearFilter}</>}
                          </p>
                        </div>
                      </div>
                      <button onClick={closeModuleModal} style={{ border: 'none', background: dark ? '#262626' : '#f3f4f6', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <X size={16} />
                      </button>
                    </div>

                    {/* Tabs */}
                    <div style={{ display: 'flex', gap: 4, marginTop: 20, borderBottom: `2px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                      {modalTabs.map(t => {
                        const tMatches = submissionsForModuleType(submissionCourseFilter, submissionTeacherFilter, t.key);
                        const isActive = t.key === activeType;
                        return (
                          <button
                            key={t.key}
                            onClick={() => { setSubmissionTypeFilter(t.key); setSubmissionAssessmentId(''); }}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', border: 'none',
                              borderRadius: '10px 10px 0 0', background: isActive ? (dark ? '#1d2235' : '#f8f9fd') : 'transparent',
                              color: isActive ? t.color : (dark ? '#7b839a' : '#6b7280'),
                              fontWeight: isActive ? 800 : 600, fontSize: 12.5, cursor: 'pointer', marginBottom: -2,
                              borderBottom: isActive ? `2px solid ${t.color}` : '2px solid transparent',
                            }}
                          >
                            {t.label}
                            {tMatches.length > 1
                              ? <span style={{ fontSize: 10, fontWeight: 800, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: t.color + '22', color: t.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{tMatches.length}</span>
                              : <span style={{ width: 6, height: 6, borderRadius: '50%', background: tMatches.length ? t.color : (dark ? '#333333' : '#e5e7eb'), display: 'inline-block' }} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tab content */}
                  <div style={{ padding: '22px 26px 26px' }}>
                    {/* Several assessments of one type (e.g. Formative 1, 2, 3):
                        pick which one to view / approve / reject. */}
                    {pickList.length > 1 && (
                      <div style={{ marginBottom: 18 }}>
                        <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: dark ? '#7b839a' : '#9ca3af' }}>
                          {pickList.length} {activeTypeMeta?.label || 'assessment'}s submitted — choose one
                        </p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {pickList.map(a => {
                            const aid = a._id || a.id;
                            const st = pickStatus[a.submission_status] || pickStatus.draft;
                            const isSel = idStr(aid) === idStr(primary?._id || primary?.id);
                            return (
                              <button
                                key={aid}
                                type="button"
                                onClick={() => setSubmissionAssessmentId(aid)}
                                onMouseEnter={() => prefetchSubmission(aid)}
                                style={{
                                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, textAlign: 'left',
                                  padding: '9px 13px', borderRadius: 12, cursor: 'pointer', minWidth: 150,
                                  border: `1.5px solid ${isSel ? (activeTypeMeta?.color || '#c2410c') : (dark ? '#333333' : '#e5e7eb')}`,
                                  background: isSel ? (activeTypeMeta?.color || '#c2410c') + '14' : (dark ? '#1f1f1f' : '#f9fafb'),
                                }}
                              >
                                <span style={{ fontSize: 12.5, fontWeight: 800, color: dark ? '#e8ecf4' : '#131313' }}>{a.title || activeTypeMeta?.label}</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 600, color: dark ? '#7b839a' : '#6b7280' }}>
                                  {a.term}{a.max_marks ? ` · out of ${a.max_marks}` : ''}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 800, color: st.color }}>
                                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: st.color }} /> {st.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {matches.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '48px 20px' }}>
                        <div style={{ width: 60, height: 60, borderRadius: 18, background: (activeTypeMeta?.color || '#f59e0b') + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                          <Clock size={26} color={activeTypeMeta?.color || '#f59e0b'} />
                        </div>
                        <p style={{ color: dark ? '#e8ecf4' : '#131313', fontWeight: 700, fontSize: 15, margin: '0 0 6px' }}>Not Submitted Yet</p>
                        <p style={{ color: dark ? '#7b839a' : '#9ca3af', margin: '0 auto', fontSize: 13, maxWidth: 400 }}>
                          {selectedSubmissionTeacher?.name || 'This teacher'} has not submitted any {activeTypeMeta?.label || 'assessment'} for {selectedSubmissionCourse?.name || 'this module'} yet.
                        </p>
                      </div>
                    ) : (!viewingSubmission || viewingSubmissionLoading || (viewingSubmission.assessment?._id || viewingSubmission.assessment?.id) !== primary?._id) ? (
                      <div style={{ textAlign: 'center', padding: '48px 20px' }}>
                        <div style={{ width: 36, height: 36, borderRadius: '50%', border: '3px solid #c2410c', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
                        <p style={{ color: dark ? '#7b839a' : '#9ca3af' }}>Loading submission…</p>
                      </div>
                    ) : (() => {
                      const statusInfo = {
                        draft:     { label: 'Draft',    color: '#9ca3af', icon: Clock },
                        submitted: { label: 'Pending Review', color: '#f59e0b', icon: Clock },
                        approved:  { label: 'Approved', color: '#10b981', icon: CheckCircle },
                        rejected:  { label: 'Rejected', color: '#ef4444', icon: XCircle },
                      }[viewingSubmission.submission?.status] || { label: viewingSubmission.submission?.status, color: '#9ca3af', icon: Clock };
                      const StatusIcon = statusInfo.icon;
                      return (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: dark ? '#c4c9d4' : '#404040' }}>
                              {viewingSubmission.assessment?.title && <strong>{viewingSubmission.assessment.title} · </strong>}View and manage the assessment submitted by the teacher.
                            </p>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, padding: '5px 12px', borderRadius: 8, background: statusInfo.color + '18', color: statusInfo.color, border: `1px solid ${statusInfo.color}40`, flexShrink: 0 }}>
                              <StatusIcon size={12} /> {statusInfo.label}
                            </span>
                          </div>

                          <div style={{ overflowX: 'auto', marginTop: 18, borderRadius: 14, border: `1px solid ${dark ? '#262626' : '#e5e7eb'}` }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr>
                                  {[
                                    { label: '#', key: null },
                                    { label: 'Student', key: 'name' },
                                    { label: 'Marks', key: 'marks' },
                                    { label: `/ ${viewingSubmission.assessment?.max_marks}`, key: null },
                                    { label: '%', key: 'percentage' },
                                    { label: 'Grade', key: null },
                                  ].map(({ label, key }) => (
                                    <th
                                      key={label}
                                      onClick={key ? () => toggleSubmissionSort(key) : undefined}
                                      title={key ? `Sort by ${key === 'name' ? 'student name' : 'performance'}` : undefined}
                                      style={{
                                        padding: '9px 14px', background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#7b839a' : '#6b7280',
                                        fontSize: 11, fontWeight: 700, textAlign: 'left', userSelect: 'none',
                                        cursor: key ? 'pointer' : 'default', whiteSpace: 'nowrap',
                                      }}
                                    >
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                        {label}
                                        {key && (
                                          submissionSortKey === key
                                            ? (submissionSortDir === 'desc' ? <ChevronDown size={12} color="#c2410c" /> : <ChevronRight size={12} color="#c2410c" style={{ transform: 'rotate(-90deg)' }} />)
                                            : <ChevronDown size={12} style={{ opacity: 0.25 }} />
                                        )}
                                      </span>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {[...(viewingSubmission.students || [])]
                                  .sort((a, b) => {
                                    if (!submissionSortKey) return 0;
                                    const dir = submissionSortDir === 'asc' ? 1 : -1;
                                    if (submissionSortKey === 'name') return (a.name || '').localeCompare(b.name || '') * dir;
                                    // marks / percentage — unsubmitted-for-this-student values (null/undefined)
                                    // always sink to the bottom regardless of sort direction.
                                    const av = a[submissionSortKey], bv = b[submissionSortKey];
                                    if (av == null && bv == null) return 0;
                                    if (av == null) return 1;
                                    if (bv == null) return -1;
                                    return (av - bv) * dir;
                                  })
                                  .map((s, i) => (
                                  <tr key={s.student_id} style={{ background: i % 2 === 0 ? 'transparent' : (dark ? '#ffffff05' : '#f9fafb50') }}>
                                    <td style={{ padding: '9px 14px', fontSize: 12, color: dark ? '#7b839a' : '#9ca3af' }}>{i + 1}</td>
                                    <td style={{ padding: '9px 14px', fontSize: 13, fontWeight: 600, color: dark ? '#e2e8f0' : '#404040' }}>{s.name}</td>
                                    <td style={{ padding: '9px 14px', fontSize: 13, fontWeight: 700, color: pctColor(s.percentage) }}>{s.marks ?? '—'}</td>
                                    <td style={{ padding: '9px 14px', fontSize: 13, color: dark ? '#e2e8f0' : '#404040' }}>{s.max_marks}</td>
                                    <td style={{ padding: '9px 14px', fontSize: 13, fontWeight: 700, color: pctColor(s.percentage) }}>{s.percentage != null ? Math.min(s.percentage, 100) + '%' : '—'}</td>
                                    <td style={{ padding: '9px 14px' }}><GradeBadge grade={s.grade} /></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {(viewingSubmission.submission?.status === 'submitted' || viewingSubmission.submission?.status === 'approved') && (
                            <div style={{ display: 'flex', gap: 12, marginTop: 22 }}>
                              <button
                                onClick={() => openRejectModal(viewingSubmission.assessment?.id || viewingSubmission.assessment?._id)}
                                disabled={submissionActionLoading}
                                className="subm-action-btn subm-action-btn--reject"
                              >
                                <span className="subm-action-icon subm-action-icon--reject"><XCircle size={15} /></span>
                                Reject
                              </button>
                              {viewingSubmission.submission?.status === 'submitted' && (
                                <button
                                  onClick={() => approveSubmission(viewingSubmission.assessment?.id || viewingSubmission.assessment?._id)}
                                  disabled={submissionActionLoading}
                                  className="subm-action-btn subm-action-btn--approve"
                                >
                                  <span className="subm-action-icon subm-action-icon--approve"><CheckCircle size={15} /></span>
                                  Approve
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ══════════ DISCIPLINE MARKS TAB ══════════ */}
      {tab === 'discipline' && (
        <div style={{ animation: 'fadeUp 0.3s ease' }}>
          <AdminDisciplinePanel dark={dark} />
        </div>
      )}

      {/* ══════════ REPORTS TAB ══════════ */}
      {tab === 'reports' && (
        <div style={{ animation: 'fadeUp 0.3s ease' }}>
          <div className="no-print" style={{ ...card, marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Sparkles size={16} color="#fff" />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: dark ? '#e8ecf4' : '#131313' }}>Select Report Type</p>
                <p style={{ margin: 0, fontSize: 11.5, color: dark ? '#7b839a' : '#9ca3af' }}>Choose what kind of report you'd like to generate</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 22 }}>
              {[
                { key: 'class',      label: 'Class Report',       icon: Users,         desc: 'Full TVET report per student in class' },
                { key: 'student',    label: 'Single Student',     icon: GraduationCap, desc: 'Individual progress report' },
                { key: 'assessment', label: 'Assessment Results', icon: FileText,      desc: 'Results for one assessment' },
              ].map(({ key, label, icon: Icon, desc }) => (
                <button key={key} className="rt-card" onClick={() => { setReportType(key); setReportData(null); }} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '13px 18px', borderRadius: 12, cursor: 'pointer',
                  border: `2px solid ${reportType === key ? '#c2410c' : (dark ? '#333333' : '#e5e7eb')}`,
                  background: reportType === key ? 'rgba(194, 65, 12,0.08)' : (dark ? '#1f1f1f' : '#f9fafb'),
                  boxShadow: reportType === key ? '0 4px 14px rgba(194, 65, 12,0.15)' : 'none',
                  flex: 1, minWidth: 170,
                }}>
                  <div className="rt-icon" style={{ width: 38, height: 38, borderRadius: 10, background: reportType === key ? 'linear-gradient(135deg,#c2410c,#7c2d12)' : (dark ? '#333333' : '#e5e7eb'), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={18} color={reportType === key ? '#fff' : (dark ? '#7b839a' : '#9ca3af')} />
                  </div>
                  <div style={{ textAlign: 'left' }}>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: reportType === key ? '#c2410c' : (dark ? '#e8ecf4' : '#131313') }}>{label}</p>
                    <p style={{ margin: 0, fontSize: 11, color: dark ? '#7b839a' : '#9ca3af' }}>{desc}</p>
                  </div>
                  {reportType === key && (
                    <div className="rt-check" style={{ position: 'absolute', top: -7, right: -7, width: 20, height: 20, borderRadius: '50%', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(194, 65, 12,0.5)', border: `2px solid ${dark ? '#171717' : '#fff'}` }}>
                      <CheckCircle2 size={12} color="#fff" />
                    </div>
                  )}
                </button>
              ))}
            </div>

            <div style={{ paddingTop: 18, borderTop: `1px solid ${dark ? '#262626' : '#f1f5f9'}` }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 14 }}>
                {reportType === 'student' && (
                  <>
                    <div>
                      <label style={labelStyle}>Class (optional)</label>
                      <select value={reportFilter.classId} onChange={e => setReportFilter(f => ({ ...f, classId: e.target.value, studentId: '' }))} className="filter-select" style={inputStyle}>
                        <option value="">All classes</option>
                        {classes.map(c => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
                      </select>
                      <p style={{ margin: '4px 0 0', fontSize: 10.5, color: dark ? '#7b839a' : '#9ca3af' }}>
                        Pick a class first to narrow the student search below.
                      </p>
                    </div>
                    <div>
                      <label style={labelStyle}>Student</label>
                      <StudentSearchBox
                        students={classStudents(reportFilter.classId)}
                        mode="single"
                        value={reportFilter.studentId}
                        onSelect={id => setReportFilter(f => ({ ...f, studentId: id }))}
                        placeholder={reportFilter.classId ? 'Type a name in this class…' : 'Type student name…'}
                        dark={dark}
                      />
                    </div>
                  </>
                )}
                {reportType === 'assessment' && (
                  <div>
                    <label style={labelStyle}>Assessment</label>
                    <select value={reportFilter.assessmentId} onChange={e => setReportFilter(f => ({ ...f, assessmentId: e.target.value }))} className="filter-select" style={inputStyle}>
                      <option value="">Select assessment…</option>
                      {assessments
                        .filter(a => (!submissionYearFilter || a.academic_year === submissionYearFilter) && (!submissionTermFilter || a.term === submissionTermFilter))
                        .map(a => <option key={a._id || a.id} value={a._id || a.id}>{a.title} — {a.course_id?.name}</option>)}
                    </select>
                    <p style={{ margin: '4px 0 0', fontSize: 10.5, color: dark ? '#7b839a' : '#9ca3af' }}>
                      Only showing assessments from {submissionTermFilter || 'any term'} {submissionYearFilter ? `in ${submissionYearFilter}` : '(all years)'} — set at the top of the page.
                    </p>
                  </div>
                )}
                {reportType === 'class' && (
                  <>
                    <div>
                      <label style={labelStyle}>Class</label>
                      <select value={reportFilter.classId} onChange={e => setReportFilter(f => ({ ...f, classId: e.target.value, studentIds: [] }))} className="filter-select" style={inputStyle}>
                        <option value="">Select class…</option>
                        {classes.map(c => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    {reportFilter.classId && (
                      <div>
                        <label style={labelStyle}>Filter Students (optional)</label>
                        <StudentSearchBox
                          students={selectedClassStudents}
                          mode="multi"
                          excludeIds={reportFilter.studentIds}
                          onSelect={id => setReportFilter(f => ({ ...f, studentIds: [...f.studentIds, id] }))}
                          showAllOption
                          onSelectAll={() => setReportFilter(f => ({ ...f, studentIds: selectedClassStudents.map(s => s._id || s.id) }))}
                          placeholder="Type a name in this class to add…"
                          dark={dark}
                        />
                        {reportFilter.studentIds.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                            {reportFilter.studentIds.map(id => {
                              const st = students.find(s => (s._id || s.id) === id);
                              return st ? (
                                <span key={id} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 6, background: 'rgba(194, 65, 12,0.12)', border: '1px solid rgba(194, 65, 12,0.25)', fontSize: 11, color: '#c2410c', fontWeight: 600 }}>
                                  {st.name}
                                  <button onClick={() => setReportFilter(f => ({ ...f, studentIds: f.studentIds.filter(x => x !== id) }))} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, color: '#c2410c' }}>×</button>
                                </span>
                              ) : null;
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
                {(reportType === 'student' || reportType === 'class') && (
                  <div style={{ gridColumn: '1/-1' }}>
                    {/* ── Term + Academic Year — now read straight from the
                        header's scope cards instead of duplicate pickers
                        in here, so there's exactly one place to change
                        "which term, in which year" for the whole page. ── */}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 12,
                      background: dark ? 'rgba(194, 65, 12,0.08)' : '#fff4ea', border: `1px solid ${dark ? 'rgba(194, 65, 12,0.25)' : '#e0e4ff'}`,
                    }}>
                      <div style={{ width: 30, height: 30, borderRadius: 9, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Clock size={14} color="#fff" />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: dark ? '#e2e8f0' : '#131313' }}>
                          {reportFilter.term ? `${reportFilter.term} report` : 'Annual report'}
                          {reportFilter.year && <span style={{ fontWeight: 500, color: dark ? '#9aa2c0' : '#6b7280' }}> · {reportFilter.year}</span>}
                          {!reportFilter.year && <span style={{ fontWeight: 500, color: dark ? '#9aa2c0' : '#6b7280' }}> · All Years</span>}
                        </div>
                        <div style={{ fontSize: 11, color: dark ? '#7b839a' : '#6b7280', marginTop: 1 }}>
                          {reportFilter.term
                            ? `Showing only ${reportFilter.term}.`
                            : 'Showing all three terms plus the overall annual average.'}
                          {' '}Change this using the <strong>Academic Year</strong> / <strong>Term</strong> selectors at the top of the page.
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${dark ? '#262626' : '#f1f5f9'}`, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {reportLoading && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 10, background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.2)' }}>
                  <div style={{ width: 14, height: 14, border: '2px solid rgba(194, 65, 12,0.4)', borderTopColor: '#c2410c', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                  <span style={{ fontSize: 12, color: '#c2410c', fontWeight: 600 }}>Generating report…</span>
                </div>
              )}
              {reportData && !reportLoading && (
                <>
                  <div className="badge-ready" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                    <span className="pulse-dot"><CheckCircle size={13} color="#10b981" /></span>
                    <span style={{ fontSize: 12, color: '#10b981', fontWeight: 600 }}>Report ready</span>
                  </div>
                  <button className="btn-print" onClick={() => window.print()} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10, border: `1.5px solid ${dark ? '#333333' : '#cbd5e1'}`, background: dark ? '#1f1f1f' : '#fff', color: dark ? '#e2e8f0' : '#404040', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    <Printer size={14} /> Print Report
                  </button>
                  <button className="btn-export-pdf" onClick={handleExportPdf} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(194, 65, 12,0.3)' }}>
                    <Download size={14} /> Export as PDF
                  </button>
                  <button className="btn-clear" onClick={() => setReportData(null)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: 'transparent', color: dark ? '#7b839a' : '#9ca3af', fontSize: 13, cursor: 'pointer' }}>
                    <RefreshCw size={13} /> Clear
                  </button>
                </>
              )}
            </div>
          </div>

          {reportData && (
            <div className="print-area">
              <ReportView data={reportData} dark={dark} students={students} classes={classes} config={reportConfig} selectedTerm={reportFilter.term || null} />
            </div>
          )}
        </div>
      )}

      {/* ══════════ CONFIG TAB ══════════ */}
      {tab === 'config' && (
        <div className="no-print" style={{ animation: 'fadeUp 0.3s ease' }}>
          <div style={{ ...card, marginBottom: 20, background: 'linear-gradient(135deg,#f9731610,#c2410c08)', borderColor: '#f9731625' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Settings size={24} color="#fff" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>Report Configuration</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: dark ? '#7b839a' : '#6b7280' }}>
                  Customise school branding, contact details, and signatory for all reports.
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 380px', gap: 20, alignItems: 'start' }}>
            <ReportConfigPanel config={reportConfig} onChange={cfg => setReportConfig(cfg)} dark={dark} scopeYear={submissionYearFilter || activeAcademicYear?.name || ''} />
            <div style={{ position: isMobile ? 'static' : 'sticky', top: 20 }}>
              <div style={{ ...card, marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                  <Eye size={14} color="#c2410c" />
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Live Preview</span>
                </div>
                <ReportHeaderPreview config={reportConfig} />
              </div>
              <div style={{ padding: '12px 16px', borderRadius: 12, background: dark ? '#1f1f1f' : '#f0f9ff', border: `1px solid ${dark ? '#333333' : '#bae6fd'}` }}>
                <p style={{ margin: 0, fontSize: 11, color: dark ? '#7b839a' : '#0369a1', lineHeight: 1.6 }}>
                  💡 <strong>Tip:</strong> All changes are saved to your browser and applied instantly to new reports.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ COURSE MODAL ══════════ */}
      {showCourseModal && (
        <div onClick={e => { if (e.target === e.currentTarget) setShowCourseModal(false); }} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: 560, maxWidth: '100%', borderRadius: 22, background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#1e2535' : '#e5e7eb'}`, padding: isMobile ? 18 : 30, boxShadow: '0 32px 80px rgba(0,0,0,0.4)', maxHeight: '90vh', overflowY: 'auto' }}>
            {/* Modal header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg,#c2410c,#7c2d12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <BookOpen size={18} color="#fff" />
              </div>
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>{editingCourse ? 'Edit Module' : 'Add New Module'}</h2>
                <p style={{ margin: 0, fontSize: 12, color: dark ? '#7b839a' : '#9ca3af' }}>Fill in the module details below</p>
              </div>
              <button onClick={() => setShowCourseModal(false)} style={{ border: 'none', background: dark ? '#262626' : '#f3f4f6', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Module Type */}
              <div>
                <label style={{ ...labelStyle, marginBottom: 8 }}>Module Type *</label>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 8 }}>
                  {MODULE_CATEGORIES.map(cat => {
                    const cb = catBadge(cat, dark);
                    const selected = courseForm.category === cat;
                    return (
                      <button key={cat} type="button" onClick={() => setCourseForm(f => ({ ...f, category: cat }))} style={{ padding: '10px 8px', borderRadius: 10, cursor: 'pointer', textAlign: 'center', border: `2px solid ${selected ? cb.dot : (dark ? '#333333' : '#e5e7eb')}`, background: selected ? cb.bg : 'transparent', transition: 'all 0.15s' }}>
                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: cb.dot, margin: '0 auto 6px' }} />
                        <span style={{ fontSize: 11, fontWeight: selected ? 800 : 500, color: selected ? cb.text : (dark ? '#7b839a' : '#6b7280'), display: 'block', lineHeight: 1.3 }}>
                          {cat.replace(' modules', '')}
                        </span>
                        {selected && <span style={{ fontSize: 9, color: cb.text, fontWeight: 700 }}>✓ Selected</span>}
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => setCourseForm(f => ({ ...f, category: 'Elective Non Examinable' }))} style={{ width: '100%', marginTop: 8, padding: '8px 12px', borderRadius: 9, cursor: 'pointer', textAlign: 'left', border: `1.5px solid ${courseForm.category === 'Elective Non Examinable' ? '#4a044e' : (dark ? '#333333' : '#e5e7eb')}`, background: courseForm.category === 'Elective Non Examinable' ? '#4a044e15' : 'transparent', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#4a044e', flexShrink: 0 }} />
                  <span style={{ fontSize: 11, fontWeight: courseForm.category === 'Elective Non Examinable' ? 700 : 500, color: courseForm.category === 'Elective Non Examinable' ? '#4a044e' : (dark ? '#7b839a' : '#6b7280') }}>Elective Non Examinable</span>
                  {courseForm.category === 'Elective Non Examinable' && <span style={{ fontSize: 9, color: '#4a044e', fontWeight: 700, marginLeft: 'auto' }}>✓ Selected</span>}
                </button>
              </div>

              {/* Name + Code + Weight */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                <div style={{ gridColumn: '1/-1' }}>
                  <label style={labelStyle}>Module Name *</label>
                  <input value={courseForm.name} onChange={e => setCourseForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. CREATE A BUSINESS" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Module Code</label>
                  <input value={courseForm.code} onChange={e => setCourseForm(f => ({ ...f, code: e.target.value }))} placeholder="e.g. CCMCB302" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Module Weight (Max Marks) *</label>
                  <input type="number" min={1} max={1000} value={courseForm.total_marks} onChange={e => setCourseForm(f => ({ ...f, total_marks: e.target.value }))} style={inputStyle} />
                </div>
              </div>

              {/* Description */}
              <div>
                <label style={labelStyle}>Description</label>
                <textarea value={courseForm.description} onChange={e => setCourseForm(f => ({ ...f, description: e.target.value }))} placeholder="Optional…" rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
              </div>

              {/* ── Multi-class assignment ── */}
              <div>
                <label style={{ ...labelStyle, marginBottom: 6 }}>
                  Assign to Classes
                  {courseForm.class_ids.length > 0 && (
                    <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'rgba(194, 65, 12,0.10)', color: '#c2410c', border: '1px solid rgba(194, 65, 12,0.25)' }}>
                      {courseForm.class_ids.length} selected
                    </span>
                  )}
                </label>

                {/* Info tip */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', borderRadius: 8, background: dark ? '#1f1f1f' : '#f0f9ff', border: `1px solid ${dark ? '#333333' : '#bae6fd'}`, marginBottom: 10 }}>
                  <Users size={12} color="#0369a1" />
                  <span style={{ fontSize: 11, color: dark ? '#7b839a' : '#0369a1' }}>
                    This module will be available to all selected classes simultaneously.
                  </span>
                </div>

                <MultiClassPicker
                  classes={classes}
                  selectedIds={courseForm.class_ids}
                  onChange={ids => setCourseForm(f => ({ ...f, class_ids: ids }))}
                  dark={dark}
                />
              </div>

              {/* Teacher */}
              <div>
                <label style={labelStyle}>Assign to Teacher</label>
                <select value={courseForm.teacher_id} onChange={e => setCourseForm(f => ({ ...f, teacher_id: e.target.value }))} style={inputStyle}>
                  <option value="">No teacher assigned</option>
                  {teachers.map(t => <option key={t._id || t.id} value={t._id || t.id}>{t.name} — {t.email}</option>)}
                </select>
              </div>
            </div>

            {/* Summary badge when multiple classes selected */}
            {courseForm.class_ids.length > 1 && (
              <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 10, background: 'rgba(194, 65, 12,0.06)', border: '1px solid rgba(194, 65, 12,0.18)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={14} color="#c2410c" />
                <span style={{ fontSize: 12, color: '#c2410c', fontWeight: 600 }}>
                  This module will be assigned to {courseForm.class_ids.length} classes at once.
                </span>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <button onClick={() => setShowCourseModal(false)} style={{ flex: 1, padding: '11px', borderRadius: 10, border: `1px solid ${dark ? '#333333' : '#e5e7eb'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#94a3b8' : '#6b7280', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveCourse} style={{ flex: 2, padding: '11px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#c2410c,#7c2d12)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(194, 65, 12,0.35)' }}>
                {editingCourse ? 'Save Changes' : 'Create Module'}
              </button>
            </div>
          </div>
        </div>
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
        cancelText={confirmModal.cancelText || 'Cancel'}
      >
        {confirmModal.variant === 'reject' && (
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: dark ? '#7b839a' : '#6b7280', marginBottom: 5, display: 'block', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rejection Note</label>
            <textarea
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              rows={3}
              disabled={confirmModal.loading}
              placeholder="Explain what needs to be corrected…"
              style={{ width: '100%', padding: '9px 12px', borderRadius: 10, boxSizing: 'border-box', border: `1px solid ${dark ? '#333333' : '#d1d5db'}`, background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#e2e8f0' : '#131313', fontSize: 13, outline: 'none', resize: 'vertical', opacity: confirmModal.loading ? 0.6 : 1 }}
            />
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   REPORT HEADER PREVIEW
══════════════════════════════════════════════════════════ */
function ReportHeaderPreview({ config }) {
  const pc = config.primaryColor || '#c2410c';
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', fontSize: 8, color: '#1a1a2e', border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ padding: '6px 10px', background: '#f8f9fa', borderBottom: '1px solid #dee2e6', display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 6, alignItems: 'start' }}>
        <div style={{ fontSize: 7, lineHeight: 1.7, color: '#404040' }}>
          <div style={{ fontWeight: 800 }}>{config.republic || 'REPUBLIC OF RWANDA'}</div>
          <div>{config.ministry || 'MINISTRY OF EDUCATION'}</div>
          <div>{config.district || 'DISTRICT ...'}</div>
          <div style={{ fontWeight: 700 }}>{config.schoolName || 'School Name'}</div>
          <div style={{ color: '#6b7280' }}>{config.schoolEmail}</div>
          <div style={{ color: '#6b7280' }}>{config.schoolPhone}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <div style={{ width: 42, height: 42, borderRadius: '50%', background: pc + '15', border: '1px solid ' + pc + '30', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {config.schoolLogoUrl
              ? <img src={config.schoolLogoUrl} style={{ width: 37, height: 37, objectFit: 'contain', borderRadius: '50%' }} alt="" onError={e => e.target.style.display = 'none'} />
              : <School size={18} color={pc} />}
          </div>
        </div>
        <div style={{ fontSize: 7, lineHeight: 1.7, color: '#404040', textAlign: 'right' }}>
          <div>ACADEMIC YEAR: {config.academicYear}</div>
          <div>CLASS: Level 3 FBO A</div>
          <div>LEARNER NAME: Student Name</div>
          <div>LEARNER CODE: 1176221265</div>
        </div>
      </div>
      <div style={{ padding: '5px 10px', background: '#fff', borderBottom: '1px solid #dee2e6', textAlign: 'center' }}>
        <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: '0.06em', color: '#1a1a2e' }}>LEARNER'S ASSESSMENT REPORT</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 80px 1fr', fontSize: 7, borderBottom: '1px solid #dee2e6' }}>
        <div style={{ padding: '3px 6px', background: '#f1f5f9', fontWeight: 700, borderRight: '1px solid #dee2e6' }}>Sector</div>
        <div style={{ padding: '3px 6px', borderRight: '1px solid #dee2e6' }}>—</div>
        <div style={{ padding: '3px 6px', background: '#f1f5f9', fontWeight: 700, borderRight: '1px solid #dee2e6' }}>Qualification</div>
        <div style={{ padding: '3px 6px' }}>—</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 80px 1fr', fontSize: 7 }}>
        <div style={{ padding: '3px 6px', background: '#f1f5f9', fontWeight: 700, borderRight: '1px solid #dee2e6' }}>Trade</div>
        <div style={{ padding: '3px 6px', borderRight: '1px solid #dee2e6' }}>—</div>
        <div style={{ padding: '3px 6px', background: '#f1f5f9', fontWeight: 700, borderRight: '1px solid #dee2e6' }}>RTQF Level</div>
        <div style={{ padding: '3px 6px' }}>—</div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   REPORT VIEW ROUTER
══════════════════════════════════════════════════════════ */
function ReportView({ data, dark, students, classes, config, selectedTerm }) {
  /*
   * PRINT BORDER FIX:
   * The pale on-screen border color (#c8cdd8) all the table cells use
   * washes out almost completely on most printers/PDF engines — light
   * colors lose contrast on paper even though they look fine on a
   * backlit screen. We force a darker slate border (#475569) specifically
   * inside @media print, with `!important` and explicit -webkit-print-
   * color-adjust so no browser/PDF renderer silently lightens it again.
   * This targets every table/th/td inside .report-student-page, which
   * covers the whole TVET report grid, header boxes, and footer table.
   */
  const printStyle = `
    @media print {
      /* A4 portrait, one report per sheet of paper */
      @page { margin: 6mm 5mm; size: A4 portrait; }
      html, body { font-size: 8.5px !important; background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .edupla-sidebar, .mobile-overlay, .edupla-topbar, header { display: none !important; }
      .edupla-layout { display: block !important; }
      .edupla-main { width: 100% !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; }

      /* Force visible, high-contrast borders on every report table/cell
         when printing — the on-screen light-gray border color is nearly
         invisible once it hits paper or a PDF export. */
      .report-student-page table,
      .report-student-page th,
      .report-student-page td,
      .report-student-page div {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .report-student-page table {
        border-color: #475569 !important;
      }
      .report-student-page th,
      .report-student-page td {
        border-color: #475569 !important;
      }

      /* Each student's report gets its own page: break AFTER every report so
         the next one starts fresh on a new sheet, and avoid splitting a
         single report's content across two pages. */
      .report-student-page {
        page-break-after: always !important;
        break-after: page !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        box-shadow: none !important;
        border: none !important;
        padding: 3mm !important;
        margin: 0 !important;
      }
      .report-student-page:last-child { page-break-after: avoid !important; break-after: auto !important; }
      .print-area { padding: 0 !important; }
    }
  `;

  if (data.type === 'class') {
    const { class: cls, assessments, students: reportStudentsRaw } = data;
    if (!reportStudentsRaw || reportStudentsRaw.length === 0)
      return <div style={{ textAlign: 'center', padding: 40, color: dark ? '#7b839a' : '#9ca3af' }}>No student data for selected filters.</div>;

    // Display order: ascending rank (rank 1 first). The API already sorts this
    // way, but we re-sort defensively here too (e.g. against cached results).
    const rankOf = (s) => (selectedTerm ? s.term_ranks?.[selectedTerm]?.rank : s.rank) ?? Infinity;
    const reportStudents = [...reportStudentsRaw].sort((a, b) => rankOf(a) - rankOf(b));

    return (
      <div>
        <style>{printStyle}</style>
        {reportStudents.map((student, idx) => (
          <TVETStudentReport
            key={student.student_id}
            student={student}
            cls={cls}
            allAssessments={assessments}
            allStudents={reportStudents}
            config={config}
            isLast={idx === reportStudents.length - 1}
            selectedTerm={selectedTerm}
          />
        ))}
      </div>
    );
  }

  if (data.type === 'student') {
    const { student, report, rank, total_students, term_ranks } = data;
    const scored   = (report || []).filter(r => r.marks_obtained != null);
    const totalObt = scored.reduce((s, r) => s + r.marks_obtained, 0);
    const totalMax = scored.reduce((s, r) => s + r.max_marks, 0);
    const pct      = calcPct(totalObt, totalMax);
    const fakeStudent = {
      student_id: student._id || student.id, name: student.name, email: student.email,
      level: student.level, trade: student.trade, class_name: student.class_year,
      marks: report.map(r => ({
        assessment_id: r.assessment_id, type: r.type, term: r.term,
        marks: r.marks_obtained, max_marks: r.max_marks,
        course: r.course, course_id: r.course_id, course_code: r.course_code,
        course_total_marks: r.course_total_marks, course_category: r.course_category,
      })),
      total_obtained: totalObt, total_max: totalMax, percentage: pct,
      grade: totalMax > 0 ? getGrade(totalObt, totalMax) : 'N/A',
      rank, rank_total: total_students, term_ranks: term_ranks || {},
    };
    const fakeAssessments = report.map(r => ({
      _id: r.assessment_id, title: r.title, type: r.type, term: r.term, max_marks: r.max_marks,
      course_id: { _id: r.course_id, name: r.course, code: r.course_code, total_marks: r.course_total_marks, category: r.course_category },
    }));
    return (
      <div>
        <style>{printStyle}</style>
        <TVETStudentReport
          student={fakeStudent}
          cls={{ name: student.class_year || 'N/A', teacher: null, program: data.program }}
          allAssessments={fakeAssessments}
          allStudents={[fakeStudent]}
          config={config}
          isLast
          selectedTerm={selectedTerm}
        />
      </div>
    );
  }

  if (data.type === 'assessment') {
    const { assessment, students: sData } = data;
    const avg = sData.length
      ? Math.round(sData.filter(s => s.percentage != null).reduce((s, x) => s + (x.percentage || 0), 0) / (sData.filter(s => s.percentage != null).length || 1))
      : null;
    const th = { padding: '10px 14px', background: dark ? '#1f1f1f' : '#f9fafb', color: dark ? '#7b839a' : '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'left' };
    const td = { padding: '10px 14px', borderBottom: `1px solid ${dark ? '#262626' : '#f1f5f9'}`, color: dark ? '#e2e8f0' : '#404040', fontSize: 13 };
    return (
      <div style={{ background: dark ? '#171717' : '#fff', border: `1px solid ${dark ? '#262626' : '#e5e7eb'}`, borderRadius: 16, padding: 24 }}>
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: dark ? '#f1f5f9' : '#131313' }}>{assessment?.title}</h2>
            <TypeBadge type={assessment?.type} />
            {assessment?.course_id?.category && (() => {
              const cb = catBadge(assessment.course_id.category, dark);
              return <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 7, background: cb.bg, color: cb.text, border: `1px solid ${cb.border}` }}>{assessment.course_id.category.replace(' modules', '')}</span>;
            })()}
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {[['Course', assessment?.course_id?.name], ['Term', assessment?.term], ['Year', assessment?.academic_year], ['Teacher', assessment?.teacher_id?.name]].map(([k, v]) => v && (
              <span key={k} style={{ fontSize: 12, color: dark ? '#7b839a' : '#9ca3af' }}>{k}: <strong style={{ color: dark ? '#e2e8f0' : '#404040' }}>{v}</strong></span>
            ))}
            {avg != null && <span style={{ fontSize: 13, fontWeight: 700, color: pctColor(Math.min(avg, 100)) }}>Class Avg: {Math.min(avg, 100)}%</span>}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>{['#', 'Student', 'Marks', 'Max', '%', 'Grade', 'Rank', 'Decision'].map(h => <th key={h} style={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {(sData || []).sort((a, b) => (b.percentage ?? -1) - (a.percentage ?? -1)).map((s, i) => {
                const displayPct = s.percentage != null ? Math.min(s.percentage, 100) : null;
                const dec = getRwandanDecision(displayPct, assessment?.course_id?.category);
                return (
                  <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : (dark ? '#ffffff05' : '#f9fafb50') }}>
                    <td style={{ ...td, color: dark ? '#7b839a' : '#9ca3af' }}>{i + 1}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{s.student_name}</td>
                    <td style={{ ...td, fontWeight: 700, color: pctColor(displayPct) }}>{s.marks_obtained ?? '—'}</td>
                    <td style={td}>{s.max_marks}</td>
                    <td style={{ ...td, fontWeight: 700, color: pctColor(displayPct) }}>{displayPct != null ? displayPct + '%' : '—'}</td>
                    <td style={td}><GradeBadge grade={s.grade} /></td>
                    <td style={td}>{s.rank ? <span style={{ fontWeight: 700 }}>#{s.rank}</span> : '—'}</td>
                    <td style={td}><span style={{ fontWeight: 700, color: dec === 'C' ? '#059669' : '#dc2626' }}>{dec}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  return null;
}

/* ══════════════════════════════════════════════════════════
   TVET STUDENT REPORT
   When `selectedTerm` is set (e.g. "Term 1"), the report shows ONLY that
   term's columns — no other terms, no annual summary. When it's falsy
   (the "Annual" option), the full 1st/2nd/3rd term + Annual grid is shown.
══════════════════════════════════════════════════════════ */
function TVETStudentReport({ student, cls, allAssessments, allStudents, config, isLast, selectedTerm }) {
  const termsToRender = selectedTerm ? [selectedTerm] : TERMS;
  const isAnnualView  = !selectedTerm;
  const selTermIdx    = selectedTerm ? TERMS.indexOf(selectedTerm) : null;
  const termShortLabel = (t) => (TERMS.indexOf(t) === 0 ? '1ST TERM' : TERMS.indexOf(t) === 1 ? '2ND TERM' : '3RD TERM');
  const pc = config?.primaryColor || '#c2410c';
  const reportDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  const courseMap = new Map();
  allAssessments.forEach(a => {
    const cid = String(a.course_id?._id || a.course_id || a._id);
    if (!courseMap.has(cid)) {
      courseMap.set(cid, {
        _id: cid,
        code: a.course_id?.code || '—',
        name: a.course_id?.name || a.title || '—',
        weight: a.course_id?.total_marks || 100,
        category: a.course_id?.category || 'Complementary modules',
        termData:    { 'Term 1': { FA: null, IA: null, CA: null }, 'Term 2': { FA: null, IA: null, CA: null }, 'Term 3': { FA: null, IA: null, CA: null } },
        termMaxData: { 'Term 1': { FA: null, IA: null, CA: null }, 'Term 2': { FA: null, IA: null, CA: null }, 'Term 3': { FA: null, IA: null, CA: null } },
        termList:    { 'Term 1': { FA: [], IA: [], CA: [] }, 'Term 2': { FA: [], IA: [], CA: [] }, 'Term 3': { FA: [], IA: [], CA: [] } },
      });
    }
    const row     = courseMap.get(cid);
    const term    = a.term || 'Term 1';
    const slotKey = a.type === 'FA' ? 'FA' : a.type === 'IA' ? 'IA' : 'CA';
    if (row.termData[term]) {
      const markEntry = (student.marks || []).find(m => String(m.assessment_id) === String(a._id || a.assessment_id));
      /* Each assessment is marked out of its OWN maximum. Convert the mark
         onto the module weight (mark ÷ maximum × weight) and collect it;
         when a term holds several assessments of one type their converted
         marks are averaged below, and that average is what the report uses. */
      const mwOfRow = row.weight || 100;
      const maxOfA  = a.max_marks || mwOfRow;
      if (markEntry?.marks != null && maxOfA > 0) {
        row.termList[term][slotKey].push((markEntry.marks / maxOfA) * mwOfRow);
      }
    }
  });
  courseMap.forEach(row => {
    TERMS.forEach(term => {
      ['FA', 'IA', 'CA'].forEach(slot => {
        const list = row.termList[term][slot];
        if (list.length) {
          row.termData[term][slot]    = Math.round((list.reduce((x, y) => x + y, 0) / list.length) * 100) / 100;
          row.termMaxData[term][slot] = row.weight || 100;
        }
      });
    });
  });

  const moduleRows = Array.from(courseMap.values()).map(row => {
    const terms = TERMS.map(term => {
      const d  = row.termData[term];
      const mx = row.termMaxData[term];
      const hasAnyData = d.FA != null || d.IA != null || d.CA != null;
      let avg = null;
      const mw = row.weight || 100;
      if (hasAnyData) {
        if (d.FA == null && d.CA == null && d.IA != null) {
          if (term === 'Term 3') {
            // Term 3's Integrated Assessment follows the same mw-based rule
            // as FA/CA: the module's weight is the assumed max for IA too.
            // e.g. mw=100, IA=82 → avg = 82*100/100 = 82%
            avg = Math.min(Math.round((d.IA * 100) / mw), 100);
          } else {
            // IA isn't normally used in Term 1/2 for this curriculum, but if
            // it ever is, fall back to its own recorded max (previous behavior).
            avg = Math.min(Math.round((d.IA / (mx.IA || 100)) * 100), 100);
          }
        } else {
          /*
           * Term average = (FA + CA) * 100 / (module weight * 2).
           * The module's own weight (mw) is treated as the max for BOTH FA
           * and CA — so total possible = mw * 2 — and an unrecorded FA or
           * CA counts as literal 0 marks, not as excluded from the sum.
           * e.g. mw=100, FA=65, CA=78  → tot=143 → avg = 143*100/200 = 71.5% → 72%
           * e.g. mw=100, FA=60, CA n/a → tot=60  → avg =  60*100/200 = 30%
           */
          const tot = (d.FA || 0) + (d.CA || 0);
          avg = Math.min(Math.round((tot * 100) / (mw * 2)), 100);
        }
      }
      const scores   = [d.FA, d.IA, d.CA].filter(v => v != null);
      const maxes    = [mx.FA, mx.IA, mx.CA].filter((_, i) => [d.FA, d.IA, d.CA][i] != null);
      const obtained = scores.reduce((s, v) => s + v, 0);
      const maxTotal = maxes.reduce((s, v) => s + v, 0);
      return { ...d, maxData: mx, obtained: scores.length > 0 ? obtained : null, maxTotal: maxTotal || null, avg };
    });
    /*
     * Annual average = mean of ALL 3 terms, with an unrecorded term counted
     * as 0 — not skipped. E.g. term1=38%, term2/term3 not yet recorded:
     * annualAvg = (38 + 0 + 0) / 3 = 12.66% ≈ 13%, NOT just 38%.
     * Exception: a module with NO data in any term yet (nothing to average)
     * stays null so the report shows '—' instead of a false 0%/NYC.
     */
    const termAvgs      = terms.map(t => t.avg);
    const hasAnyTermAvg = termAvgs.some(v => v != null);
    const annualAvg     = hasAnyTermAvg
      ? Math.min(Math.round(termAvgs.reduce((s, v) => s + (v ?? 0), 0) / termAvgs.length), 100)
      : null;
    const totalObtained = terms.reduce((s, t) => s + (t.obtained || 0), 0);
    const totalMax      = terms.reduce((s, t) => s + (t.maxTotal || 0), 0);
    return { ...row, terms, annualAvg, annualMarks: totalMax > 0 ? totalObtained : null, annualMax: totalMax, decision: getRwandanDecision(annualAvg, row.category) };
  });

  const grouped = {};
  ALL_MODULE_CATEGORIES.forEach(cat => { grouped[cat] = moduleRows.filter(r => r.category === cat); });

  /*
   * Same principle as the annual fix: a single term's overall % is the
   * weight-weighted mean of each module's OWN average for that term, where
   * a module with no data recorded for this term counts as 0% against its
   * FULL weight — not silently excluded. Otherwise a term with only a
   * couple of modules marked so far would show an inflated percentage
   * based only on the fraction that's been graded.
   * (Raw obtained/max sums are kept for the reference "Marks" column only.)
   */
  const termWeightTotal = moduleRows.reduce((s, r) => s + (r.weight || 0), 0);
  const termTotals = TERMS.map((_, ti) => {
    const allObtained = moduleRows.reduce((s, r) => s + (r.terms[ti].obtained || 0), 0);
    const allMax      = moduleRows.reduce((s, r) => s + (r.terms[ti].maxTotal || 0), 0);
    const pct = termWeightTotal > 0
      ? Math.min(Math.round(moduleRows.reduce((s, r) => s + (r.terms[ti].avg ?? 0) * (r.weight || 0), 0) / termWeightTotal), 100)
      : null;
    return { obtained: allObtained, max: allMax, pct };
  });

  /*
   * The overall ANNUAL % is the weight-weighted mean of each module's own
   * annual average (the same "mean of 3 terms, missing = 0" rule computed
   * above) — NOT a raw marks-obtained ÷ marks-possible sum. A module that
   * has never been assessed contributes 0% against its FULL weight here,
   * so it pulls the annual score down instead of being silently excluded.
   * Without this, a student with only 1st term recorded (and several
   * modules never assessed at all) could show a deceptively high "Annual"
   * percentage and a false "Competent" decision, as if the year were done.
   * (Raw obtained/max sums are still kept below for the reference "Marks"
   * columns — they just no longer drive the percentage or the decision.)
   */
  const annualWeightTotal = moduleRows.reduce((s, r) => s + (r.weight || 0), 0);
  const annualPct = annualWeightTotal > 0
    ? Math.min(Math.round(moduleRows.reduce((s, r) => s + (r.annualAvg ?? 0) * (r.weight || 0), 0) / annualWeightTotal), 100)
    : null;
  const annualObtained = moduleRows.reduce((s, r) => s + (r.annualMarks || 0), 0);
  const annualMax      = annualWeightTotal;

  const annualRank  = student.rank       || null;
  const totalRanked = student.rank_total || allStudents.length;
  const termRanks   = student.term_ranks || {};
  // Discipline (behavior) marks — recorded by the class teacher, approved by
  // admin (see student.discipline from adminClassReport: only ever holds a
  // value once approved, same rule as every academic mark on this report).
  // Reshaped here into the { terms: { [termIndex]: {...} }, annualPct,
  // annualMarks } shape this table already expects.
  const behaviourMarks = (() => {
    const d = student.discipline || {};
    const terms = {};
    let maxSeen = null;
    TERMS.forEach((t, ti) => {
      const entry = d[t];
      if (entry && entry.marks != null) {
        maxSeen = entry.max_marks || maxSeen;
        terms[ti] = { FA: entry.marks, avg: Math.round((entry.marks / (entry.max_marks || 1)) * 100) };
      }
    });
    const recorded = Object.values(terms);
    // Same "missing term counts as 0" rule the academic annual average
    // above uses — a behavior mark only recorded in Term 1 shouldn't look
    // like a full-year 100% if Terms 2/3 haven't been recorded yet.
    const annualPct = recorded.length
      ? Math.min(Math.round(recorded.reduce((s, x) => s + x.avg, 0) / TERMS.length), 100)
      : null;
    const annualMarks = recorded.length ? recorded.reduce((s, x) => s + x.FA, 0) : null;
    return { terms, annualPct, annualMarks, annualMax: maxSeen };
  })();

  /*
   * The report's final 3-column summary (%, Marks, Decision + Position) is
   * either the ANNUAL total across all terms, or — when a single term is
   * selected — that term's own total. Everything downstream reads from
   * these "final*" values instead of the annual-only ones directly.
   */
  const finalLabel     = isAnnualView ? 'ANNUAL' : termShortLabel(selectedTerm);
  const finalPct       = isAnnualView ? annualPct                    : termTotals[selTermIdx]?.pct ?? null;
  const finalObtained  = isAnnualView ? annualObtained                : termTotals[selTermIdx]?.obtained ?? null;
  const finalMax       = isAnnualView ? annualMax                     : termTotals[selTermIdx]?.max ?? null;
  const finalDecision  = getRwandanDecision(finalPct); // overall combined total → flat 50% promotion threshold
  const finalRankEntry = isAnnualView ? { rank: annualRank, total: totalRanked } : termRanks[selectedTerm];

  /*
   * Deliberation: a student is promoted only if BOTH hold —
   *  (a) their overall average (annual, or the selected term when viewing
   *      a single term) is at least 50%, AND
   *  (b) none of their modules came back NYC (using each module's own
   *      passing line: 70% for Specific modules, 50% for everything else).
   * Modules with no data at all are skipped when counting NYC — they can't
   * fail a student on their own — but they still weigh down the overall
   * percentage above via the full-curriculum-weight calculation.
   */
  const nycCount = moduleRows.filter(row => {
    const avg = isAnnualView ? row.annualAvg : (row.terms[selTermIdx]?.avg ?? null);
    if (avg == null) return false;
    return getRwandanDecision(avg, row.category) === 'NYC';
  }).length;
  const isPromoted = finalPct != null && finalPct >= 50 && nycCount === 0;
  const deliberationOptions = ['Promoted at 1st sitting', 'Promoted after re-assessment', 'Re-assessment required', 'Advised to repeat', 'Dismissed'];
  /*
   * Only two outcomes are derived automatically from marks:
   *  - "Promoted at 1st sitting" when the promotion rule above is met.
   *  - Otherwise, tiered by how many modules came back NYC: a handful
   *    (0–2) gets "Re-assessment required"; 3 or more gets "Advised to
   *    repeat". This is a starting threshold — adjust the `nycCount`
   *    comparison below if your school uses a different cutoff.
   * "Promoted after re-assessment" (needs actual resit marks we don't have)
   * and "Dismissed" (a disciplinary/administrative call) are never
   * auto-ticked — left for the class trainer / school manager to decide.
   */
  const autoDeliberation = finalPct == null
    ? null
    : isPromoted
      ? 'Promoted at 1st sitting'
      : (nycCount <= 2 ? 'Re-assessment required' : 'Advised to repeat');

  /*
   * PRINT BORDER FIX: darkened from the original '1px solid #c8cdd8' to a
   * higher-contrast slate tone at a slightly heavier weight. The old pale
   * blue-gray reads fine on a backlit screen but nearly disappears once
   * printed or exported to PDF — printers render light colors with much
   * lower contrast than monitors do. #64748b (slate-500) stays visually
   * consistent with the report's blue/gray palette while remaining clearly
   * visible on paper. This single constant drives every cell/header border
   * in the table below (cell, cellLeft, hCell, vHeaderCell all reference it).
   */
  const border   = '1.1px solid #64748b';
  const headerBg = '#e8ecf0';
  // Base font size scales down slightly as the module list grows so a
  // curriculum with many modules still fits one A4 portrait page, while
  // smaller programs get noticeably larger, easier-to-read text.
  const fs       = Math.max(7.5, Math.min(10.5, 11 - moduleRows.length * 0.15));
  const scale    = fs / 7.5;
  const fz       = (n) => Math.round(n * scale * 10) / 10;
  const cellPad  = `${Math.round(3 * scale * 10) / 10}px ${Math.round(4 * scale * 10) / 10}px`;

  function decColor(d) { return d === 'C' ? '#059669' : d === 'NYC' ? '#dc2626' : '#404040'; }

  const cell     = { padding: cellPad, fontSize: fs, borderRight: border, borderBottom: border, textAlign: 'center', verticalAlign: 'middle' };
  const cellLeft = { ...cell, textAlign: 'left' };
  const hCell    = { padding: cellPad, fontSize: fs, background: headerBg, fontWeight: 700, borderRight: border, borderBottom: border, textAlign: 'center', verticalAlign: 'middle' };
  const vHeaderCell = { ...hCell, padding: '4px 2px', width: 20, minWidth: 20, maxWidth: 24 };

  function VLabel({ text, bg }) {
    return (
      <div style={{ writingMode: 'vertical-rl', textOrientation: 'mixed', transform: 'rotate(180deg)', fontSize: fz(6.5), fontWeight: 700, whiteSpace: 'nowrap', lineHeight: 1, padding: '4px 1px', background: bg || 'transparent', color: '#404040' }}>
        {text}
      </div>
    );
  }

  return (
    <div className="report-student-page" style={{ background: '#fff', padding: '12px 14px', marginBottom: isLast ? 0 : 32, fontFamily: 'Arial, Helvetica, sans-serif', color: '#1a1a2e', fontSize: fs, boxShadow: '0 2px 20px rgba(0,0,0,0.08)' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 5 }}>
        <tbody>
          <tr>
            <td style={{ width: '35%', verticalAlign: 'top', padding: '0 0 4px 0' }}>
              <div style={{ fontSize: fz(8), lineHeight: 1.8, color: '#1a1a2e' }}>
                <div style={{ fontWeight: 900 }}>{config?.republic || 'REPUBLIC OF RWANDA'}</div>
                <div style={{ fontWeight: 700 }}>{config?.ministry || 'MINISTRY OF EDUCATION'}</div>
                <div>{config?.district || 'DISTRICT ...'}</div>
                <div style={{ fontWeight: 800 }}>{config?.schoolName || 'School Name'}</div>
                {config?.schoolMotto && <div style={{ fontStyle: 'italic', color: '#555' }}>{config.schoolMotto}</div>}
                {config?.schoolEmail && <div style={{ color: '#404040' }}>Email: {config.schoolEmail}</div>}
                {config?.schoolPhone && <div style={{ color: '#404040' }}>Tel: {config.schoolPhone}</div>}
              </div>
            </td>
            <td style={{ width: '30%', verticalAlign: 'middle', textAlign: 'center', padding: '0 8px' }}>
              <div style={{ width: 82, height: 82, borderRadius: '50%', background: pc + '10', border: '2px solid ' + pc + '30', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                {config?.schoolLogoUrl
                  ? <img src={config.schoolLogoUrl} style={{ width: 72, height: 72, objectFit: 'contain', borderRadius: '50%' }} alt="Logo" onError={e => e.target.style.display = 'none'} />
                  : <School size={32} color={pc} />}
              </div>
            </td>
            <td style={{ width: '35%', verticalAlign: 'top', textAlign: 'right', padding: '0 0 4px 0' }}>
              <div style={{ fontSize: fz(8), lineHeight: 1.8, color: '#1a1a2e' }}>
                <div>ACADEMIC YEAR : <strong>{config?.academicYear || ''}</strong></div>
                <div>CLASS : <strong>{cls?.name || student.class_name || 'N/A'}</strong></div>
                <div>LEARNER NAME : <strong>{student.name}</strong></div>
                {student.student_id && <div>LEARNER CODE : <strong>{String(student.student_id).slice(-10).toUpperCase()}</strong></div>}
                {student.trade && <div>TRADE : <strong>{student.trade}</strong></div>}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div style={{ border, background: '#f8f9fa', padding: '4px', textAlign: 'center', fontWeight: 900, fontSize: fz(11), letterSpacing: '0.04em', marginBottom: 0 }}>
        LEARNER'S ASSESSMENT REPORT {isAnnualView ? '— ANNUAL REPORT' : `— ${termShortLabel(selectedTerm)} REPORT`}
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 0, border }}>
        <tbody>
          <tr>
            <td style={{ ...hCell, width: '8%' }}>Sector</td>
            <td style={{ ...cellLeft, width: '28%' }}>{cls?.program?.sector || config?.sector || ''}</td>
            <td style={{ ...hCell, width: '12%' }}>Qualification Title</td>
            <td style={cellLeft}>{cls?.program?.qualificationTitle || config?.qualificationTitle || ''}</td>
          </tr>
          <tr>
            <td style={hCell}>Trade</td>
            <td style={cellLeft}>{cls?.program?.trade || config?.trade || ''}</td>
            <td style={hCell}>RTQF Level</td>
            <td style={cellLeft}>{cls?.program?.rtqfLevel || config?.rtqfLevel || 'Level 3'}</td>
          </tr>
        </tbody>
      </table>

      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', border, marginTop: 0 }}>
        <colgroup>
          <col style={{ width: 16 }} /><col style={{ width: 34 }} /><col style={{ width: 80 }} /><col style={{ width: 22 }} />
          {termsToRender.map(t => (
            <Fragment key={`col-${t}`}>
              <col style={{ width: 18 }} /><col style={{ width: 18 }} /><col style={{ width: 18 }} /><col style={{ width: 22 }} />
            </Fragment>
          ))}
          <col style={{ width: 22 }} /><col style={{ width: 22 }} /><col style={{ width: 22 }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} style={{ ...hCell, fontSize: fz(6) }}>#</th>
            <th rowSpan={2} style={{ ...hCell, textAlign: 'left', fontSize: fz(6) }}>Code</th>
            <th rowSpan={2} style={{ ...hCell, textAlign: 'left', fontSize: fz(6) }}>Module Title</th>
            <th rowSpan={2} style={{ ...hCell, fontSize: fz(6) }}>Max</th>
            {termsToRender.map(t => (
              <th key={`hdr-${t}`} colSpan={4} style={{ ...hCell, background: '#d8e3ee', fontSize: fz(7) }}>{termShortLabel(t)}</th>
            ))}
            <th colSpan={3} style={{ ...hCell, background: '#b8cfe0', fontSize: fz(7) }}>{finalLabel}</th>
          </tr>
          <tr>
            {termsToRender.map((t) => {
              const ti = TERMS.indexOf(t);
              return (
                <Fragment key={`h${ti}`}>
                  <th style={{ ...vHeaderCell, background: ti % 2 === 0 ? '#dde8f0' : '#d4e1ec' }}><VLabel text="FA" /></th>
                  <th style={{ ...vHeaderCell, background: ti % 2 === 0 ? '#dde8f0' : '#d4e1ec' }}><VLabel text="IA" /></th>
                  <th style={{ ...vHeaderCell, background: ti % 2 === 0 ? '#dde8f0' : '#d4e1ec' }}><VLabel text="CA" /></th>
                  <th style={{ ...vHeaderCell, background: '#c8d8e8' }}><VLabel text="Average" bg="#c8d8e8" /></th>
                </Fragment>
              );
            })}
            <th style={{ ...vHeaderCell, background: '#b0c8dc' }}><VLabel text={isAnnualView ? 'Annual %' : 'Term %'} bg="#b0c8dc" /></th>
            <th style={{ ...vHeaderCell, background: '#b0c8dc' }}><VLabel text={isAnnualView ? 'Annual Marks' : 'Term Marks'} bg="#b0c8dc" /></th>
            <th style={{ ...vHeaderCell, background: '#b0c8dc' }}><VLabel text="Decision" bg="#b0c8dc" /></th>
          </tr>
          <tr style={{ background: '#f5f7fa' }}>
            <td style={{ ...hCell, fontSize: fz(6) }} />
            <td style={{ ...cellLeft, fontWeight: 700, fontSize: fz(6) }} colSpan={2}>Behaviour</td>
            <td style={{ ...cell, fontWeight: 700, fontSize: fz(6) }}>{behaviourMarks?.annualMax || 20}</td>
            {termsToRender.map((t) => {
              const ti = TERMS.indexOf(t);
              return (
                <Fragment key={`b${ti}`}>
                  <td style={{ ...cell, color: '#9ca3af', fontSize: fz(6) }}>{behaviourMarks?.terms?.[ti]?.FA ?? 'N/A'}</td>
                  <td style={{ ...cell, color: '#9ca3af', fontSize: fz(6) }}>N/A</td>
                  <td style={{ ...cell, color: '#9ca3af', fontSize: fz(6) }}>N/A</td>
                  <td style={{ ...cell, fontWeight: 700, fontSize: fz(6) }}>{behaviourMarks?.terms?.[ti]?.avg ?? '—'}</td>
                </Fragment>
              );
            })}
            <td style={{ ...cell, fontWeight: 700, background: '#f0f4f8', fontSize: fz(6) }}>{isAnnualView ? (behaviourMarks?.annualPct ?? '—') : (behaviourMarks?.terms?.[selTermIdx]?.avg ?? '—')}</td>
            <td style={{ ...cell, fontWeight: 700, background: '#f0f4f8', fontSize: fz(6) }}>{isAnnualView ? (behaviourMarks?.annualMarks ?? '—') : (behaviourMarks?.terms?.[selTermIdx]?.FA ?? '—')}</td>
            <td style={{ ...cell, fontWeight: 700, color: (() => {
              const shownPct = isAnnualView ? behaviourMarks?.annualPct : behaviourMarks?.terms?.[selTermIdx]?.avg;
              return shownPct == null ? '#9ca3af' : (shownPct >= 50 ? '#059669' : '#dc2626');
            })(), background: '#f0f4f8', fontSize: fz(6) }}>
              {(() => {
                const shownPct = isAnnualView ? behaviourMarks?.annualPct : behaviourMarks?.terms?.[selTermIdx]?.avg;
                return shownPct == null ? '—' : (shownPct >= 50 ? 'C' : 'NYC');
              })()}
            </td>
          </tr>
        </thead>

        <tbody>
          {ALL_MODULE_CATEGORIES.map(cat => {
            const catRows = grouped[cat] || [];
            if (catRows.length === 0) return null;
            const cb = catBadge(cat);
            return (
              <Fragment key={`cat-${cat}`}>
                <tr style={{ background: cb.bg }}>
                  <td colSpan={4 + termsToRender.length * 4 + 3} style={{ padding: '2px 6px', fontSize: fz(7), fontWeight: 900, color: cb.text, letterSpacing: '0.05em', borderBottom: border, textTransform: 'uppercase', borderTop: `2px solid ${cb.dot}` }}>{cat}</td>
                </tr>
                {catRows.map((row, i) => {
                  const finalRowSrc = isAnnualView
                    ? { avg: row.annualAvg, marks: row.annualMarks, decision: row.decision }
                    : { avg: row.terms[selTermIdx]?.avg ?? null, marks: row.terms[selTermIdx]?.obtained ?? null, decision: getRwandanDecision(row.terms[selTermIdx]?.avg ?? null, row.category) };
                  return (
                    <tr key={row._id} style={{ background: i % 2 === 0 ? '#fff' : '#f9fafc' }}>
                      <td style={{ ...cell, color: '#9ca3af', fontSize: fz(6) }}>{i + 1}</td>
                      <td style={{ ...cellLeft, fontWeight: 700, color: cb.text, fontFamily: 'monospace', fontSize: fz(6), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.code}</td>
                      <td style={{ ...cellLeft, fontWeight: 500, textTransform: 'uppercase', fontSize: fz(6), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.name}>{row.name}</td>
                      <td style={{ ...cell, fontWeight: 700, fontSize: fz(6) }}>{row.weight}</td>
                      {termsToRender.map((t) => {
                        const ti = TERMS.indexOf(t);
                        const td_ = row.terms[ti];
                        return (
                          <Fragment key={`r${row._id}t${ti}`}>
                            <td style={{ ...cell, color: td_.FA != null ? '#404040' : '#ccc', fontSize: fz(6) }}>{td_.FA != null ? td_.FA : 'N/A'}</td>
                            <td style={{ ...cell, color: td_.IA != null ? '#404040' : '#ccc', fontSize: fz(6) }}>{td_.IA != null ? td_.IA : 'N/A'}</td>
                            <td style={{ ...cell, color: td_.CA != null ? '#404040' : '#ccc', fontSize: fz(6) }}>{td_.CA != null ? td_.CA : 'N/A'}</td>
                            <td style={{ ...cell, fontWeight: 700, color: pctColor(td_.avg), background: '#f8f9fc', fontSize: fz(6) }}>{td_.avg != null ? td_.avg + '%' : '—'}</td>
                          </Fragment>
                        );
                      })}
                      <td style={{ ...cell, fontWeight: 800, color: pctColor(finalRowSrc.avg), background: '#f0f4f8', fontSize: fz(6) }}>{finalRowSrc.avg != null ? finalRowSrc.avg + '%' : '—'}</td>
                      <td style={{ ...cell, fontWeight: 800, color: pctColor(finalRowSrc.avg), background: '#f0f4f8', fontSize: fz(6) }}>{finalRowSrc.marks != null ? finalRowSrc.marks : '—'}</td>
                      <td style={{ ...cell, fontWeight: 800, color: decColor(finalRowSrc.decision), background: '#f0f4f8', fontSize: fz(6) }}>{finalRowSrc.avg != null ? finalRowSrc.decision : '—'}</td>
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>

        <tfoot>
          <tr style={{ background: '#f5f7fa' }}>
            <td colSpan={3} style={{ ...hCell, textAlign: 'right', fontSize: fz(6) }}>TOTAL :</td>
            <td style={{ ...hCell, fontSize: fz(6) }}>{moduleRows.reduce((s, r) => s + r.weight, 0)}</td>
            {termsToRender.map((t) => {
              const ti = TERMS.indexOf(t);
              const tt = termTotals[ti];
              return (
                <Fragment key={`tf2${ti}`}>
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...hCell, color: pctColor(tt.pct), fontSize: fz(6) }}>{tt.obtained || 0}</td>
                </Fragment>
              );
            })}
            <td style={{ ...hCell, background: '#b0c8dc', color: pctColor(finalPct), fontSize: fz(6) }}>{finalPct != null ? finalPct + '%' : '—'}</td>
            <td style={{ ...hCell, background: '#b0c8dc', color: pctColor(finalPct), fontSize: fz(6) }}>{finalObtained}</td>
            <td style={{ ...hCell, background: '#b0c8dc', fontSize: fz(6) }}>{finalMax}</td>
          </tr>
          <tr>
            <td colSpan={3} style={{ ...hCell, textAlign: 'right', fontSize: fz(6) }}>PERCENTAGE :</td>
            <td style={{ ...cell, fontSize: fz(6) }} />
            {termsToRender.map((t) => {
              const ti = TERMS.indexOf(t);
              const tt = termTotals[ti];
              return (
                <Fragment key={`pf${ti}`}>
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...hCell, color: pctColor(tt.pct), fontSize: fz(6) }}>{tt.pct != null ? tt.pct + '%' : '—'}</td>
                </Fragment>
              );
            })}
            <td colSpan={3} style={{ ...hCell, background: '#b0c8dc', color: decColor(finalDecision), fontWeight: 900, fontSize: fz(7) }}>
              {finalPct != null ? `${finalPct.toFixed(2)}%  —  ${finalDecision}` : '—'}
            </td>
          </tr>
          <tr>
            <td colSpan={3} style={{ ...hCell, textAlign: 'right', fontSize: fz(6) }}>POSITION :</td>
            <td style={{ ...cell, fontSize: fz(6) }} />
            {termsToRender.map((t) => {
              const ti = TERMS.indexOf(t);
              const tr_ = termRanks[t];
              const posLabel = tr_ ? `${tr_.rank}/${tr_.total}` : '—';
              return (
                <Fragment key={`pos${ti}`}>
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...cell, fontSize: fz(6) }} />
                  <td style={{ ...hCell, fontSize: fz(6), color: tr_ ? '#c2410c' : '#9ca3af' }}>{posLabel}</td>
                </Fragment>
              );
            })}
            <td colSpan={3} style={{ ...hCell, background: '#b0c8dc', fontSize: fz(7), fontWeight: 900, color: finalRankEntry?.rank ? '#c2410c' : '#9ca3af' }}>
              {finalRankEntry?.rank ? `${finalRankEntry.rank}/${finalRankEntry.total}` : '—'}
            </td>
          </tr>
          <tr>
            <td colSpan={4} style={{ padding: '6px 8px', borderBottom: border, background: `linear-gradient(135deg, ${pc}0d, ${pc}02)`, borderTop: `2px solid ${pc}`, verticalAlign: 'middle' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 4, height: 13, background: pc, borderRadius: 2, display: 'inline-block', flexShrink: 0 }} />
                <span style={{ fontSize: fz(7), fontWeight: 800, color: '#1a1a2e', lineHeight: 1.3 }}>
                  {cls?.teacher?.name || config?.classTrainer || 'Class Trainer'}
                  <br /><span style={{ fontWeight: 500, color: '#6b7280', fontSize: fz(6.5) }}>Class Teacher</span>
                </span>
              </div>
            </td>
            {isAnnualView ? (
              <>
                {termsToRender.map((t, i) => (
                  <td key={`sig-${t}`} colSpan={4} style={{ padding: '6px 8px', borderBottom: border, borderLeft: '1px solid #64748b', background: `linear-gradient(135deg, ${pc}0d, ${pc}02)`, borderTop: `2px solid ${pc}`, verticalAlign: 'bottom' }}>
                    <div style={{ height: 18, borderBottom: '1px solid #9aa5b1' }} />
                    <div style={{ fontSize: fz(6.5), color: '#6b7280', marginTop: 3, textAlign: 'center', fontWeight: 700, letterSpacing: 0.3 }}>
                      {{ 'Term 1': '1st Term', 'Term 2': '2nd Term', 'Term 3': '3rd Term' }[t] || t}
                    </div>
                  </td>
                ))}
                <td colSpan={3} style={{ padding: '6px 8px', borderBottom: border, borderLeft: '1px solid #64748b', background: `linear-gradient(135deg, ${pc}0d, ${pc}02)`, borderTop: `2px solid ${pc}`, verticalAlign: 'bottom' }}>
                  <div style={{ height: 18, borderBottom: '1px solid #9aa5b1' }} />
                  <div style={{ fontSize: fz(6.5), color: '#6b7280', marginTop: 3, textAlign: 'center', fontWeight: 700, letterSpacing: 0.3 }}>Annual</div>
                </td>
              </>
            ) : (
              <td colSpan={4 + 3} style={{ padding: '6px 8px', borderBottom: border, borderLeft: '1px solid #64748b', background: `linear-gradient(135deg, ${pc}0d, ${pc}02)`, borderTop: `2px solid ${pc}`, verticalAlign: 'bottom' }}>
                <div style={{ height: 18, borderBottom: '1px solid #9aa5b1' }} />
                <div style={{ fontSize: fz(6.5), color: '#6b7280', marginTop: 3, textAlign: 'center', fontWeight: 700, letterSpacing: 0.3 }}>
                  {{ 'Term 1': '1st Term', 'Term 2': '2nd Term', 'Term 3': '3rd Term' }[selectedTerm] || selectedTerm}
                </div>
              </td>
            )}
          </tr>
        </tfoot>
      </table>

      {/*
       * FOOTER WIDTH FIX:
       * This used to be a <table> with borderCollapse:'separate' and
       * borderSpacing:6. In the separate-border table model, that spacing
       * is added ON TOP OF the percentage column widths (and even adds
       * spacing outside the first/last cell), so the rendered footer ends
       * up wider than the 100%-wide grid above it — visible as the
       * date/stamp box overhanging past the table's right edge.
       * Flexbox with an explicit `gap` never does this: gap is subtracted
       * from the available width before flex-basis percentages are
       * resolved, so the three boxes below are guaranteed to sum to
       * exactly 100% of the same container width as the table above,
       * both on screen and when printed/exported to PDF.
       */}
      <div style={{ margin: '8px -14px -12px -14px', padding: '8px 14px 10px', background: '#fafbfc', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', gap: 6, width: '100%', boxSizing: 'border-box', alignItems: 'stretch' }}>
          <div style={{ flex: isAnnualView ? '1 1 52%' : '1 1 78%', minWidth: 0, boxSizing: 'border-box' }}>
            <div style={{ border: '1.2px solid #64748b', borderRadius: 8, padding: '7px 10px', background: '#fbfbfc', height: '100%', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                <span style={{ width: 4, height: 12, background: '#64748b', borderRadius: 2, display: 'inline-block' }} />
                <span style={{ fontSize: fz(7.5), fontWeight: 800, color: '#1a1a2e' }}>Grading Notes</span>
              </div>
              <div style={{ fontSize: fz(7), color: '#4b5563', lineHeight: 1.95 }}>
                <div><strong>N/A:</strong> Not Applicable · <strong style={{ color: '#059669' }}>C:</strong> Competent · <strong style={{ color: '#dc2626' }}>NYC:</strong> Not Yet Competent</div>
                <div><strong>Passing Line:</strong> 50% for General &amp; Complementary modules; <strong>70%</strong> for Specific modules.</div>
                <div><strong>Term Average:</strong> (Formative Assessment% + Comprehensive Assessment%) ÷ 2.</div>
                <div><strong>Annual Average:</strong> Mean of all 3 terms — an unrecorded term counts as 0%.</div>
                <div><strong>Position:</strong> Ranked within class per term and annually.</div>
              </div>
            </div>
          </div>
          {isAnnualView && (
            <div style={{ flex: '1 1 26%', minWidth: 0, boxSizing: 'border-box' }}>
              <div style={{ border: `1.2px solid ${pc}`, borderRadius: 8, padding: '7px 10px', background: `${pc}08`, height: '100%', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <span style={{ width: 4, height: 12, background: pc, borderRadius: 2, display: 'inline-block' }} />
                  <span style={{ fontSize: fz(7.5), fontWeight: 800, color: '#1a1a2e' }}>Deliberation</span>
                </div>
                {deliberationOptions.map(opt => {
                  const checked = opt === autoDeliberation;
                  return (
                    <div key={opt} style={{
                      display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, fontSize: fz(7),
                      padding: '2px 4px', borderRadius: 5, background: checked ? `${pc}18` : 'transparent',
                    }}>
                      <div style={{
                        width: 11, height: 11, borderRadius: '50%', flexShrink: 0,
                        border: `1.5px solid ${checked ? pc : '#94a3b8'}`, background: checked ? pc : '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        {checked && <span style={{ color: '#fff', fontSize: 7.5, lineHeight: 1, fontWeight: 900 }}>✓</span>}
                      </div>
                      <span style={{ fontWeight: checked ? 800 : 500, color: checked ? pc : '#4b5563' }}>{opt}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div style={{ flex: '1 1 22%', minWidth: 0, boxSizing: 'border-box' }}>
            <div style={{ border: '1.2px solid #64748b', borderRadius: 8, padding: '8px 10px', background: '#fbfbfc', textAlign: 'center', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
              <div style={{ fontSize: fz(6.5), color: '#9ca3af', fontWeight: 600, letterSpacing: 0.3 }}>DATE: {reportDate}</div>
              <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 8, margin: '8px 0 6px', minHeight: 46 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
                  border: `1.5px dashed ${pc}80`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <span style={{ fontSize: fz(5.5), color: `${pc}90`, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}>Stamp</span>
                </div>
                <div style={{ flex: 1, height: 44 }} />
              </div>
              <div style={{ borderTop: `1.5px solid ${pc}`, paddingTop: 5 }}>
                <div style={{ fontSize: fz(8), fontWeight: 800, color: '#1a1a2e' }}>{config?.managerName || 'School Principal'}</div>
                <div style={{ fontSize: fz(6.5), color: pc, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 1 }}>{config?.managerTitle || 'School Principal'}</div>
              </div>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 5, textAlign: 'center', fontSize: fz(6.5), color: '#9ca3af' }}>
          Report generated by {config?.schoolName || 'EDUPLA'} - with EDUPLA academic Management System · {reportDate}
        </div>
      </div>
    </div>
  );
}