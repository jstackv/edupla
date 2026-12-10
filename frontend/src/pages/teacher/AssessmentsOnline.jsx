/**
 * AssessmentsOnline.jsx  ("Assessments" menu — independent from Marks Recording)
 *
 * Flow: pick a class you're assigned to → pick a module assigned in that
 * class → see every online assessment created for that module in that
 * class, with actions to create a new one, build its questions, share it
 * with the class, and view results/mark sheet.
 *
 * These records are mode:'quiz' Assessment documents — a completely
 * separate set from the mode:'marks' records used by the Marks Recording
 * page, even when they share the same module/class/type/term/year.
 *
 * A module/class/term/year can now hold MULTIPLE assessments of the same
 * type (e.g. two or more Formative Assessments in one term) — each one just
 * needs its own title, which is auto-numbered by the backend when left blank.
 *
 * Editing (type/term/year/class/title) is only allowed before an assessment
 * is shared; once shared, "Unshare" is how a teacher gets back into editing
 * the question paper — it voids every submission recorded so far (they no
 * longer count towards results/marks) and re-shared attempts start fresh.
 * "Add attempt" and "Update sharing" are the ways to adjust a still-shared
 * assessment further without unsharing it.
 *
 * API contract:
 *   GET  /assessment/teacher/courses                                   -> modules + their assigned classes
 *   GET  /assessment/teacher/assessments?course_id=&class_id=&mode=quiz -> assessments for one module+class
 *   POST /assessment/teacher/assessments            (mode: 'quiz')     -> create
 *   PUT  /assessment/teacher/assessments/:id                            -> edit (pre-share only)
 *   DELETE /assessment/teacher/assessments/:id                          -> delete
 *   POST /assessment/teacher/assessments/:id/unshare                    -> unshare + void submissions, unlocks questions
 *   POST /assessment/teacher/assessments/:id/attempts/add               -> add attempt(s), optionally with new duration/expiry
 */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/MMModal';
import ConfirmModal from '../../components/common/ConfirmModal';
import QuizBuilderModal from '../../components/common/QuizBuilderModal';
import ShareAssessmentModal from '../../components/common/ShareAssessmentModal';
import AddAttemptModal from '../../components/common/AddAttemptModal';
import AssessmentAttemptsModal from '../../components/common/AssessmentAttemptsModal';
import ResultsPickerModal from '../../components/common/ResultsPickerModal';
import OverallResultsModal from '../../components/common/OverallResultsModal';
import {
  ACCENT, ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, tint,
  MMChart, MMResultCard, MMBtn, MMStat, MMTilesSkeleton, MMOverviewSkeleton, MMRowsSkeleton,
} from '../../components/common/marksTheme';
import {
  ClipboardCheck, School, BookOpen, ChevronRight, Plus, Loader2,
  ListChecks, Share2, BarChart3, Edit2, Trash2, ArrowLeft, Inbox,
  Lock, PlusCircle, Sparkles, Award, FileEdit, Users, Scale, Undo2,
  CheckCircle2, Clock, X, Layers, CalendarRange, PenSquare,
} from 'lucide-react';

const TERMS = ['Term 1', 'Term 2', 'Term 3'];
const ASSESSMENT_TYPES = [
  { key: 'FA', label: 'Formative Assessment', color: '#c2410c', icon: FileEdit },
  { key: 'IA', label: 'Integrated Assessment', color: '#c2410c', icon: Layers },
  { key: 'CA', label: 'Comprehensive Assessment', color: '#f59e0b', icon: Award },
];

function courseClasses(course) {
  return (Array.isArray(course.class_ids) && course.class_ids.length > 0)
    ? course.class_ids
    : (course.class_id ? [course.class_id] : []);
}

/* ── helpers ─────────────────────────────────────────────────────── */
function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

/* Builds the toast's headline as { name, rest } so the JSX can bold just
   the most recent submitter's name, e.g.:
   { name: "Hakizimana Xavin", rest: " has submitted assessment" }
   { name: "Hakizimana Xavin", rest: "'s assessment was submitted" }  (auto)
   { name: "Hakizimana Xavin", rest: " and 5 others have submitted" } */
function submittersTitleParts(submitters, submittedCount) {
  if (submittedCount === 0) return null;
  const [latest] = submitters;
  if (submittedCount === 1) {
    return { name: latest.name, rest: latest.auto_submitted ? "'s assessment was submitted" : ' has submitted assessment' };
  }
  const others = submittedCount - 1;
  return { name: latest.name, rest: ` and ${others} other${others > 1 ? 's' : ''} have submitted` };
}

/* Hover-triggered toast previewing only the most recent submitter (plus a
   tally of everyone else) — portal-rendered to document.body with a fixed
   position anchored under the card, so the card's own `overflow: hidden`
   corner-glow decoration never clips it. Clicking anywhere on it jumps
   straight to that assessment's results, where ungraded submissions can be
   marked. */
function SubmittersTooltip({ submitters, submittedCount, pos, onMouseEnter, onMouseLeave, onOpenResults, onClose }) {
  const parts = submittersTitleParts(submitters, submittedCount);
  if (!parts || !pos) return null;
  const [latest] = submitters;
  const accent = latest.auto_submitted ? '#b45309' : '#0f766e';
  const Icon = latest.auto_submitted ? Clock : CheckCircle2;

  return createPortal(
    <div
      className="assessment-submitters-tooltip fixed w-96 z-[70] cursor-pointer flex items-center gap-3.5"
      style={{ bottom: pos.bottom, left: pos.left, '--toast-accent': accent }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onOpenResults}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenResults?.(); }}
    >
      <span className="assessment-toast-icon">
        <span className="assessment-toast-icon-ring" />
        <Icon className="w-5 h-5 relative z-10" style={{ color: '#fff' }} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="assessment-toast-title"><strong>{parts.name}</strong>{parts.rest}</p>
        <p className="assessment-toast-subtitle">
          {latest.auto_submitted ? 'Auto-submitted' : 'Submitted'} · {timeAgo(latest.submitted_at)}
        </p>
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onClose?.(); }}
        className="assessment-toast-close flex-shrink-0"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>,
    document.body
  );
}

/* One assessment's card — ambient status glow + a clear read on where its
   marks currently stand (auto-computed max, capped by the module weight). */
function AssessmentCard({ a, i, onQuestions, onShare, onAddAttempt, onEdit, onDelete, onUnshare, onViewResults }) {
  const [showSubmitters, setShowSubmitters] = useState(false);
  const [tooltipPos, setTooltipPos] = useState(null);
  const cardRef = useRef(null);
  const closeTimer = useRef(null);
  const statusColor = a.is_shared ? '#10b981' : '#9ca3af';
  const hasQuestions = (a.max_marks || 0) > 0;
  const submittedCount = a.submitted_count || 0;
  const recentSubmitters = a.recent_submitters || [];
  // Once an assessment expires there's nothing new to be notified about —
  // students can no longer submit, so the toast stops appearing entirely,
  // even if past submissions are still sitting there ungraded.
  const canToast = a.is_shared && !a.expired && submittedCount > 0;

  // A small delay before closing lets the cursor travel from the card up
  // into the portal-rendered toast without it flickering shut mid-move.
  // Anchored with `bottom` (not `top`) so it grows upward from the card's
  // top edge regardless of the toast's own (variable) height.
  const openTooltip = () => {
    if (!canToast) return;
    clearTimeout(closeTimer.current);
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      setTooltipPos({ bottom: window.innerHeight - rect.top + 8, left: rect.left });
    }
    setShowSubmitters(true);
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setShowSubmitters(false), 120);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const subPct = a.is_shared && a.student_count > 0 ? Math.round((submittedCount / a.student_count) * 100) : null;
  const chip = (Icon, text, color, props = {}) => (
    <span {...props} className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${props.onClick ? 'cursor-pointer hover:brightness-110' : ''}`}
      style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: color || MUTED }}>
      <Icon className="w-3.5 h-3.5" /> {text}
    </span>
  );

  return (
    <div ref={cardRef} className="mm-rise rounded-3xl p-4 sm:p-5 flex flex-col gap-4 relative" style={{ ...mmCardStyle, animationDelay: `${Math.min(i, 8) * 40}ms` }}
      onMouseEnter={openTooltip} onMouseLeave={scheduleClose}>
      <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
        <span className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: tint(14), color: a.is_shared ? 'var(--mm-ok)' : MUTED }}>
          <ClipboardCheck className="w-6 h-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-display font-extrabold text-base sm:text-lg leading-snug">{a.title}</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full"
              style={{ background: a.is_shared ? 'rgba(16,185,129,0.14)' : 'var(--mm-soft2)', color: a.is_shared ? 'var(--mm-ok)' : MUTED }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'currentColor' }} />{a.is_shared ? 'Shared' : 'Draft'}
            </span>
          </div>
          <p className="text-xs mt-1" style={{ color: MUTED }}>{a.term} · {a.academic_year}</p>
          <div className="flex items-center gap-2 flex-wrap mt-3">
            {chip(Scale, hasQuestions ? `${a.max_marks} / ${a.course_id?.total_marks || 100} MW` : `Awaiting questions (MW ${a.course_id?.total_marks || 100})`)}
            {a.is_shared && chip(Users, `${a.max_attempts} attempt${a.max_attempts > 1 ? 's' : ''}`)}
            {a.student_count > 0 && chip(Award, `${a.marked_count}/${a.student_count} marked`, a.marked_count === a.student_count ? 'var(--mm-ok)' : undefined)}
          </div>
        </div>

        {subPct != null && (
          <button type="button" onClick={() => submittedCount > 0 && onViewResults?.(a)} disabled={submittedCount === 0}
            className="w-full sm:w-52 flex-shrink-0 text-left rounded-2xl p-3 transition hover:brightness-110 disabled:cursor-default"
            style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }} title={submittedCount > 0 ? 'Open results' : 'No submissions yet'}>
            <span className="flex items-baseline justify-between">
              <span className="font-display font-extrabold text-2xl leading-none tabular-nums">{submittedCount}<span className="text-xs font-bold" style={{ color: MUTED }}> / {a.student_count}</span></span>
              <span className="text-xs font-extrabold" style={{ color: 'var(--mm-accent-text)' }}>{subPct}%</span>
            </span>
            <span className="block h-2 rounded-full mt-2" style={{ background: 'var(--mm-track)' }}>
              <span className="block h-full rounded-full" style={{ width: `${subPct}%`, background: ACCENT_GRAD, transition: 'width .6s' }} />
            </span>
            <span className="block text-[11px] mt-1.5" style={{ color: MUTED }}>submissions</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-3" style={{ borderTop: `1px solid ${LINE}` }}>
        <MMBtn variant="soft" icon={ListChecks} onClick={() => onQuestions(a)}>Questions</MMBtn>
        <MMBtn variant="soft" icon={Share2} onClick={() => onShare(a)}>{a.is_shared ? 'Update Sharing' : 'Share'}</MMBtn>
        {a.is_shared && <MMBtn variant="soft" icon={PlusCircle} onClick={() => onAddAttempt(a)}>Add Attempt</MMBtn>}
        {a.is_shared && submittedCount > 0 && <MMBtn variant="primary" icon={BarChart3} onClick={() => onViewResults?.(a)}>Results</MMBtn>}
        {a.is_shared && (
          <MMBtn variant="soft" icon={Undo2} onClick={() => onUnshare(a)} title="Unshare to edit questions — voids current student submissions" style={{ color: 'var(--mm-warn)' }}>Unshare</MMBtn>
        )}
        <MMBtn variant="soft" icon={a.is_shared ? Lock : Edit2} onClick={() => onEdit(a)} title={a.is_shared ? 'Unshare to edit type/term/year/title' : 'Edit'} style={a.is_shared ? { opacity: 0.55 } : undefined}>Edit</MMBtn>
        <MMBtn variant="danger" icon={Trash2} onClick={() => onDelete(a)} className="sm:ml-auto">Delete</MMBtn>
      </div>

      {showSubmitters && canToast && (
        <SubmittersTooltip
          submitters={recentSubmitters}
          submittedCount={submittedCount}
          pos={tooltipPos}
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={scheduleClose}
          onOpenResults={() => { setShowSubmitters(false); onViewResults?.(a); }}
          onClose={() => { clearTimeout(closeTimer.current); setShowSubmitters(false); }}
        />
      )}
    </div>
  );
}

/* ── Create / edit an assessment (type, term, year, title, max marks) ──
   Multiple assessments of the same type/term/year are allowed now, so the
   title is what tells them apart — left blank, the backend auto-numbers it
   ("Formative Assessment 2", "…3", …). Only reachable pre-share for edits;
   the parent never opens this for an already-shared assessment. */
function AssessmentFormModal({ course, cls, editing, existingAssessments, activeYear, onClose, onSaved }) {
  const [type, setType] = useState(editing?.type || 'FA');
  const [term, setTerm] = useState(editing?.term || TERMS[0]);
  // Never chosen by the teacher — always the School Manager's active year
  // (or, if editing, the year the assessment was originally created under).
  const academicYear = editing?.academic_year || activeYear?.name || '—';
  const [title, setTitle] = useState(editing?.title || '');
  const [saving, setSaving] = useState(false);

  const typeLabel = ASSESSMENT_TYPES.find(t => t.key === type)?.label || 'Assessment';
  const siblingCount = useMemo(() => {
    if (editing) return 0;
    return existingAssessments.filter(a => a.type === type && a.term === term && a.academic_year === academicYear).length;
  }, [editing, existingAssessments, type, term, academicYear]);
  const suggestedTitle = siblingCount > 0 ? `${typeLabel} ${siblingCount + 1}` : typeLabel;

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/assessment/teacher/assessments/${editing.id}`, {
          type, term, title: title.trim() || undefined,
        });
      } else {
        await api.post('/assessment/teacher/assessments', {
          course_id: course.id, class_id: cls.id || cls._id, type, term,
          mode: 'quiz', title: title.trim() || undefined,
        });
      }
      toast.success(editing ? 'Assessment updated' : 'Assessment created');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save assessment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={true} onClose={onClose}
      title={editing ? 'Edit Assessment' : 'Create Assessment'}
      icon={ClipboardCheck} accent="#c2410c" accent2="#c2410c"
    >
      <div className="space-y-4">
        <p className="text-sm flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <BookOpen className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{course.name}</span>
          <span>·</span>
          <School className="w-3.5 h-3.5 flex-shrink-0" />
          {cls.name}
        </p>

        <div>
          <label className="text-xs font-extrabold uppercase tracking-wide mb-2 block" style={{ color: 'var(--text-secondary)' }}>Assessment type</label>
          <div className="grid grid-cols-1 gap-2">
            {ASSESSMENT_TYPES.map(t => {
              const selected = type === t.key;
              return (
                <button key={t.key} type="button" onClick={() => setType(t.key)} aria-pressed={selected}
                  className="mm-opt text-left px-4 py-3 rounded-2xl text-sm font-bold flex items-center gap-3"
                  style={{
                    border: `1.5px solid ${selected ? 'rgba(234,88,12,0.65)' : 'var(--mm-line)'}`,
                    background: selected ? 'rgba(234,88,12,0.10)' : 'var(--mm-soft)',
                    boxShadow: selected ? '0 10px 24px -16px rgba(234,88,12,0.7)' : 'none',
                    color: 'var(--mm-ink)',
                  }}>
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={selected ? { background: ACCENT_GRAD, color: '#fff' } : { background: 'var(--mm-soft2)', color: 'var(--mm-muted)' }}>
                    <t.icon className="w-4 h-4" />
                  </span>
                  <span className="flex-1">{t.label}</span>
                  {selected && <CheckCircle2 className="w-5 h-5 flex-shrink-0" style={{ color: ACCENT }} />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
            <label className="text-xs font-semibold mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span className="qm-field-icon-wrap"><Clock className="w-3.5 h-3.5" /></span> Term
            </label>
            <select value={term} onChange={e => setTerm(e.target.value)} className="chat-form-field qm-field w-full text-sm">
              {TERMS.map(t => {
                const closed = (activeYear?.disabled_terms || []).includes(t);
                return <option key={t} value={t} disabled={closed}>{t}{closed ? ' (Disabled)' : ''}</option>;
              })}
            </select>
          </div>
          <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
            <label className="text-xs font-semibold mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span className="qm-field-icon-wrap"><CalendarRange className="w-3.5 h-3.5" /></span> Academic year
            </label>
            <div
              className="chat-form-field qm-field w-full text-sm flex items-center gap-1.5"
              style={{ cursor: 'not-allowed', opacity: 0.85 }}
              title="Set by your School Manager — you can't change this"
            >
              {academicYear}
            </div>
          </div>
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><PenSquare className="w-3.5 h-3.5" /></span> Title
          </label>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder={suggestedTitle}
            className="chat-form-field qm-field w-full text-sm"
          />
          {!editing && siblingCount > 0 && (
            <p className="text-xs mt-1 flex items-center gap-1" style={{ color: '#c2410c' }}>
              <Sparkles className="w-3.5 h-3.5" />
              You already have {siblingCount} {typeLabel.toLowerCase()}{siblingCount > 1 ? 's' : ''} in {term} — leave blank to auto-name this "{suggestedTitle}".
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <MMBtn variant="soft" onClick={onClose} disabled={saving} className="!h-11 !px-5 !text-sm">Cancel</MMBtn>
          <MMBtn icon={editing ? CheckCircle2 : Plus} busy={saving} busyText={editing ? 'Saving…' : 'Creating…'} onClick={handleSave} className="!h-11 !px-6 !text-sm">
            {editing ? 'Save Changes' : 'Create Assessment'}
          </MMBtn>
        </div>
      </div>
    </Modal>
  );
}

export default function AssessmentsOnline() {
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [courses, setCourses] = useState([]);

  /* ── Academic Year: set by the School Manager, never by the teacher. ── */
  const [activeYear, setActiveYear] = useState(null); // { id, name }

  const [selectedClass, setSelectedClass] = useState(null);   // { _id/id, name }
  const [selectedCourse, setSelectedCourse] = useState(null); // module

  const [assessments, setAssessments] = useState([]);
  const [loadingAssessments, setLoadingAssessments] = useState(false);

  const [formModal, setFormModal] = useState(null);   // { editing } | null when creating fresh (use {} sentinel)
  const [questionsModal, setQuestionsModal] = useState(null);
  const [shareModal, setShareModal] = useState(null);
  const [addAttemptModal, setAddAttemptModal] = useState(null);
  const [resultsPickerOpen, setResultsPickerOpen] = useState(false);
  const [attemptsModal, setAttemptsModal] = useState(null);   // single-assessment results
  const [overallModal, setOverallModal] = useState(null);     // combined ("Overall") results for a type/term/year group
  const [confirmModal, setConfirmModal] = useState({ open: false });

  useEffect(() => {
    api.get('/academic-years/active')
      .then(({ data }) => { if (data?.academicYear) setActiveYear(data.academicYear); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      setLoadingCourses(true);
      try {
        const { data } = await api.get('/assessment/teacher/courses');
        setCourses(data.courses);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load your modules');
      } finally {
        setLoadingCourses(false);
      }
    })();
  }, []);

  /* Unique classes derived from every module assigned to this teacher */
  const classes = useMemo(() => {
    const map = new Map();
    courses.forEach(c => courseClasses(c).forEach(cl => { if (cl?._id) map.set(String(cl._id), cl); }));
    return Array.from(map.values());
  }, [courses]);

  /* Modules assigned in the selected class */
  const modulesInClass = useMemo(() => {
    if (!selectedClass) return [];
    return courses.filter(c => courseClasses(c).some(cl => String(cl._id) === String(selectedClass._id)));
  }, [courses, selectedClass]);

  const loadAssessments = useCallback(async () => {
    if (!selectedClass || !selectedCourse) return;
    setLoadingAssessments(true);
    try {
      const { data } = await api.get('/assessment/teacher/assessments', {
        params: { course_id: selectedCourse.id, class_id: selectedClass._id, mode: 'quiz' },
      });
      setAssessments(data.assessments);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load assessments');
    } finally {
      setLoadingAssessments(false);
    }
  }, [selectedClass, selectedCourse]);

  useEffect(() => { loadAssessments(); }, [loadAssessments]);

  const handleDelete = (a) => {
    setConfirmModal({
      open: true,
      variant: 'danger',
      title: 'Delete Assessment',
      message: `Delete "${a.title}"? Any student attempts and results recorded for it will be removed as well. This cannot be undone.`,
      confirmText: 'Delete',
      onConfirm: async () => {
        setConfirmModal(cm => ({ ...cm, loading: true }));
        try {
          await api.delete(`/assessment/teacher/assessments/${a.id}`);
          toast.success('Assessment deleted');
          loadAssessments();
        } catch (err) {
          toast.error(err.response?.data?.message || 'Failed to delete assessment');
        } finally {
          setConfirmModal({ open: false });
        }
      },
    });
  };

  const handleUnshare = (a) => {
    setConfirmModal({
      open: true,
      variant: 'danger',
      title: 'Unshare Assessment',
      message: `Unshare "${a.title}"? Students will no longer be able to start or continue it, and every submission recorded so far will be voided — it won't count towards results or marks anymore. You'll then be able to edit the questions freely. This can't be undone, though you can re-share it again afterwards with fresh attempts.`,
      confirmText: 'Unshare',
      onConfirm: async () => {
        setConfirmModal(cm => ({ ...cm, loading: true }));
        try {
          const { data } = await api.post(`/assessment/teacher/assessments/${a.id}/unshare`);
          toast.success(data.message || 'Assessment unshared');
          loadAssessments();
        } catch (err) {
          toast.error(err.response?.data?.message || 'Failed to unshare assessment');
        } finally {
          setConfirmModal({ open: false });
        }
      },
    });
  };

  const handleEditClick = (a) => {
    if (a.is_shared) {
      toast.error('This assessment has already been shared. Unshare it first if you need to change its type, term, year or title.');
      return;
    }
    setFormModal({ editing: a });
  };

  /* Fired when a teacher clicks the submissions badge/tooltip on a card —
     jumps straight into that assessment's results view, where grading
     (manual marking of ungraded submissions) happens. A short toast
     confirms the jump, matching the vocabulary of the destination screen. */
  const handleViewResults = (a) => {
    setAttemptsModal(a);
    toast.success(`Opening results for ${a.title}`, {
      icon: '📊',
      className: 'assessment-toast-live',
    });
  };

  const [activeChartId, setActiveChartId] = useState(null);
  const overview = useMemo(() => {
    const shared = assessments.filter(x => x.is_shared);
    const studentSlots = shared.reduce((sum, x) => sum + (x.student_count || 0), 0);
    const marked = assessments.reduce((sum, x) => sum + (x.marked_count || 0), 0);
    return {
      total: assessments.length, shared: shared.length, drafts: assessments.length - shared.length, marked, studentSlots,
      markedPct: studentSlots > 0 ? Math.min(100, Math.round((marked / studentSlots) * 100)) : null,
      chartRows: shared.filter(x => x.student_count > 0).map(x => ({
        id: x.id, title: x.title, pct: Math.round(((x.submitted_count || 0) / x.student_count) * 100), marks: x.submitted_count || 0, max_marks: x.student_count,
      })),
    };
  }, [assessments]);

  const step = !selectedClass ? 'classes' : !selectedCourse ? 'modules' : 'assessments';

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5 mm-page" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{MM_THEME_CSS}</style>

      {/* Header */}
      <header className="flex items-center gap-3 px-1 pt-1 mb-4">
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}><ClipboardCheck className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">Assessments</h1>
          <p className="text-sm" style={{ color: MUTED }}>Build and share online assessments students attempt digitally</p>
        </div>
        <span title="Set by your School Manager — you can't change this"
          className="hidden sm:inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2 rounded-full flex-shrink-0"
          style={{ color: 'var(--mm-accent-text)', background: 'rgba(234,88,12,0.10)', border: '1px solid rgba(234,88,12,0.25)' }}>
          <CalendarRange className="w-3.5 h-3.5" /> {activeYear?.name || '—'}
        </span>
      </header>

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-5 flex-wrap">
        {[
          { label: 'Classes', icon: School, on: !selectedClass, go: () => { setSelectedClass(null); setSelectedCourse(null); } },
          selectedClass && { label: selectedClass.name, icon: BookOpen, on: !selectedCourse, go: () => setSelectedCourse(null) },
          selectedCourse && { label: selectedCourse.name, icon: ListChecks, on: true, go: null },
        ].filter(Boolean).map((c, idx) => (
          <span key={idx} className="inline-flex items-center gap-2">
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5" style={{ color: MUTED }} />}
            <button type="button" onClick={c.go || undefined} disabled={!c.go}
              className="inline-flex items-center gap-2 px-3.5 h-9 rounded-full text-sm font-bold transition-colors"
              style={c.on ? { background: ACCENT, color: '#fff', boxShadow: '0 12px 24px -12px #ea580c' } : { background: 'var(--mm-soft)', color: 'var(--mm-nav)', border: `1px solid ${LINE}` }}>
              <c.icon className="w-4 h-4" /> <span className="max-w-[16rem] truncate">{c.label}</span>
            </button>
          </span>
        ))}
      </nav>

      {loadingCourses ? (
        <MMTilesSkeleton count={6} />
      ) : step === 'classes' ? (
        classes.length === 0 ? (
          <div className="rounded-3xl py-16 px-6 text-center" style={mmCardStyle}>
            <Inbox className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--mm-accent-text)' }} />
            <p className="font-extrabold text-lg">No classes yet</p>
            <p className="text-sm mt-1" style={{ color: MUTED }}>Ask an admin to assign a module to one of your classes first.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {classes.map((cl, i) => (
              <button key={cl._id} onClick={() => setSelectedClass(cl)} className="mm-lift mm-rise rounded-3xl p-5 text-left"
                style={{ ...mmCardStyle, animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <span className="w-11 h-11 rounded-2xl flex items-center justify-center mb-4" style={{ background: tint(14), color: ACCENT }}><School className="w-5 h-5" /></span>
                <p className="font-display font-extrabold text-base">{cl.name}</p>
                <p className="text-xs mt-1 inline-flex items-center gap-1" style={{ color: MUTED }}>View modules <ChevronRight className="w-3.5 h-3.5" /></p>
              </button>
            ))}
          </div>
        )
      ) : step === 'modules' ? (
        <>
          <button onClick={() => setSelectedClass(null)} className="text-sm font-bold inline-flex items-center gap-1.5 mb-4 hover:opacity-80" style={{ color: MUTED }}>
            <ArrowLeft className="w-4 h-4" /> Back to classes
          </button>
          {modulesInClass.length === 0 ? (
            <div className="rounded-3xl py-16 px-6 text-center" style={mmCardStyle}>
              <Inbox className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--mm-accent-text)' }} />
              <p className="font-extrabold text-lg">No modules here</p>
              <p className="text-sm mt-1" style={{ color: MUTED }}>No modules are assigned to you in this class yet.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {modulesInClass.map((c, i) => (
                <button key={c.id} onClick={() => setSelectedCourse(c)} className="mm-lift mm-rise rounded-3xl p-5 text-left"
                  style={{ ...mmCardStyle, animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                  <span className="w-11 h-11 rounded-2xl flex items-center justify-center mb-4" style={{ background: tint(14), color: ACCENT }}><BookOpen className="w-5 h-5" /></span>
                  <p className="font-display font-extrabold text-base leading-snug">{c.name}</p>
                  {c.code && <p className="text-xs mt-0.5" style={{ color: MUTED }}>{c.code}</p>}
                  <p className="text-xs mt-2 inline-flex items-center gap-1" style={{ color: MUTED }}>View assessments <ChevronRight className="w-3.5 h-3.5" /></p>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <button onClick={() => setSelectedCourse(null)} className="text-sm font-bold inline-flex items-center gap-1.5 hover:opacity-80 self-start" style={{ color: MUTED }}>
              <ArrowLeft className="w-4 h-4" /> Back to modules
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {assessments.some(a => a.is_shared) && (
                <MMBtn variant="soft" icon={BarChart3} onClick={() => setResultsPickerOpen(true)} className="!h-11 !px-5 !text-sm">View Results</MMBtn>
              )}
              <MMBtn icon={Plus} onClick={() => setFormModal({})} className="!h-11 !px-5 !text-sm">Create New Assessment</MMBtn>
            </div>
          </div>

          {loadingAssessments ? (
            <div className="space-y-4"><MMOverviewSkeleton /><MMRowsSkeleton rows={3} /></div>
          ) : assessments.length === 0 ? (
            <div className="rounded-3xl py-16 px-6 text-center" style={mmCardStyle}>
              <Inbox className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--mm-accent-text)' }} />
              <p className="font-extrabold text-lg">No assessments yet</p>
              <p className="text-sm mt-1" style={{ color: MUTED }}>Nothing created for this module in {selectedClass.name}. You can create several formative assessments in the same term — each just needs its own title.</p>
              <div className="mt-5 inline-block"><MMBtn icon={Plus} onClick={() => setFormModal({})} className="!h-11 !px-6 !text-sm">Create your first assessment</MMBtn></div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
                <MMResultCard label="Marking progress" pct={overview.markedPct} line={null} decision={null} waiting="Nothing to mark yet"
                  rows={[
                    { label: 'Assessments', value: overview.total },
                    { label: 'Shared with class', value: overview.shared },
                    { label: 'Drafts', value: overview.drafts },
                    { label: 'Marks recorded', value: overview.marked },
                  ]}
                  note={overview.studentSlots > 0 ? `${overview.marked} of ${overview.studentSlots} student marks recorded across your shared assessments.` : 'Share an assessment to start collecting marks.'} />
                <section className="rounded-3xl p-4 sm:p-5 min-w-0" style={mmCardStyle}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                    <h2 className="font-display font-extrabold text-lg">Submissions</h2>
                    <span className="text-xs" style={{ color: MUTED }}>Share of the class that has submitted</span>
                  </div>
                  {overview.chartRows.length === 0 ? (
                    <p className="text-sm text-center py-16" style={{ color: MUTED }}>Submissions will appear here once a shared assessment receives its first attempt.</p>
                  ) : (
                    <MMChart rows={overview.chartRows} line={null} activeId={activeChartId} onActive={setActiveChartId} label="Submissions per assessment" />
                  )}
                </section>
              </div>

              <div className="space-y-3">
                {assessments.map((a, i) => (
                  <AssessmentCard
                    key={a.id} a={a} i={i}
                    onQuestions={setQuestionsModal}
                    onShare={setShareModal}
                    onAddAttempt={setAddAttemptModal}
                    onEdit={handleEditClick}
                    onDelete={handleDelete}
                    onUnshare={handleUnshare}
                    onViewResults={handleViewResults}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {formModal && selectedCourse && selectedClass && (
        <AssessmentFormModal
          course={selectedCourse}
          cls={selectedClass}
          editing={formModal.editing}
          existingAssessments={assessments}
          activeYear={activeYear}
          onClose={() => setFormModal(null)}
          onSaved={loadAssessments}
        />
      )}
      {questionsModal && (
        <QuizBuilderModal assessment={questionsModal} onClose={() => setQuestionsModal(null)} onSaved={loadAssessments} />
      )}
      {shareModal && (
        <ShareAssessmentModal assessment={shareModal} onClose={() => setShareModal(null)} onShared={loadAssessments} />
      )}
      {addAttemptModal && (
        <AddAttemptModal assessment={addAttemptModal} onClose={() => setAddAttemptModal(null)} onAdded={loadAssessments} />
      )}
      {resultsPickerOpen && (
        <ResultsPickerModal
          assessments={assessments}
          onClose={() => setResultsPickerOpen(false)}
          onSelectAssessment={(a) => { setResultsPickerOpen(false); setAttemptsModal(a); }}
          onSelectOverall={(g) => { setResultsPickerOpen(false); setOverallModal(g); }}
        />
      )}
      {attemptsModal && (
        <AssessmentAttemptsModal assessment={attemptsModal} onClose={() => setAttemptsModal(null)} />
      )}
      {overallModal && selectedCourse && selectedClass && (
        <OverallResultsModal
          courseId={selectedCourse.id}
          classId={selectedClass._id}
          type={overallModal.type}
          term={overallModal.term}
          academicYear={overallModal.academic_year}
          typeLabel={ASSESSMENT_TYPES.find(t => t.key === overallModal.type)?.label || overallModal.type}
          onClose={() => setOverallModal(null)}
        />
      )}

      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false })}
        onConfirm={confirmModal.onConfirm}
        loading={confirmModal.loading}
        variant={confirmModal.variant}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText="Cancel"
      />
    </div>
  );
}