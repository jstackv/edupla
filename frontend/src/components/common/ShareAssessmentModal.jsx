/**
 * ShareAssessmentModal.jsx
 *
 * Lets the teacher publish an assessment's question paper to its class:
 * set the attempt duration, an optional start time, an expiry date/time,
 * how many attempts a student gets, and instructions shown before the
 * student starts.
 *
 * "Available from" vs "Expiry date & time": the assessment is shared (and
 * visible to students) the moment this form is submitted — students always
 * see it right away and can read the instructions. "Available from" only
 * gates when they're allowed to actually START an attempt; leave it blank
 * (or set it in the past) to let students start immediately, same as
 * before this field existed. Whatever duration_minutes is set to is still
 * fully respected once an attempt begins — available_from only decides
 * when the clock is allowed to start, not how long it runs once it does.
 *
 * When re-sharing an already-shared assessment ("Update Sharing"), the form
 * is pre-filled with its current settings instead of resetting them — so
 * bumping one field (say, the expiry) doesn't silently reset the others,
 * like attempts, back to their defaults.
 *
 * For just adding an extra attempt without touching anything else, use
 * AddAttemptModal instead — it's the lighter-weight, more direct action.
 *
 * API contract: POST /assessment/teacher/assessments/:id/share
 *   body: { duration_minutes, available_from, expires_at, max_attempts, shuffle_questions, instructions }
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './MMModal';
import { MMBtn } from './marksTheme';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { Send, Loader2, Clock, CalendarClock, CalendarPlus, RotateCcw, FileText, Plus, Minus, Shuffle } from 'lucide-react';

/* Small +/- stepper — same pattern used in QuizBuilderModal, kept local
   to avoid a cross-file import for one tiny component. */
function Stepper({ value, onChange, min = 0, max, step = 1, className = '', title }) {
  const clamp = (v) => {
    let n = parseFloat(v);
    if (Number.isNaN(n)) n = min;
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    return Math.round(n);
  };
  return (
    <div className={`qm2-stepper ${className}`} title={title}>
      <button type="button" onClick={() => onChange(clamp((Number(value) || 0) - step))} aria-label="Decrease">
        <Minus className="w-4 h-4" />
      </button>
      <input
        type="number" value={value} step={step} min={min} max={max}
        onChange={e => onChange(e.target.value)}
        onBlur={e => onChange(clamp(e.target.value))}
      />
      <button type="button" onClick={() => onChange(clamp((Number(value) || 0) + step))} aria-label="Increase">
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}

function defaultExpiry() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(23, 59, 0, 0);
  // format for <input type="datetime-local">
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDatetimeLocal(value) {
  if (!value) return defaultExpiry();
  const d = new Date(value);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Unlike expiry (which always defaults to something 7 days out), "available
// from" defaults to blank — blank means "students can start right away",
// which is the same behavior the assessment had before this field existed.
function toDatetimeLocalOrEmpty(value) {
  if (!value) return '';
  const d = new Date(value);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ShareAssessmentModal({ assessment, onClose, onShared }) {
  const { t } = useTranslation();
  const isReshare = assessment.is_shared;

  const [durationMinutes, setDurationMinutes] = useState(assessment.duration_minutes || 30);
  const [availableFrom, setAvailableFrom] = useState(isReshare ? toDatetimeLocalOrEmpty(assessment.available_from) : '');
  const [expiresAt, setExpiresAt] = useState(isReshare ? toDatetimeLocal(assessment.expires_at) : defaultExpiry());
  const [maxAttempts, setMaxAttempts] = useState(assessment.max_attempts || 1);
  const [instructions, setInstructions] = useState(
    assessment.instructions || t('shareAssessment.defaultInstructions')
  );
  // On by default: every student gets their own question order, re-shuffled on each new attempt.
  const [shuffleQuestions, setShuffleQuestions] = useState(assessment.shuffle_questions !== false);
  const [saving, setSaving] = useState(false);

  const handleShare = async () => {
    if (!durationMinutes || Number(durationMinutes) <= 0) return toast.error(t('shareAssessment.durationRequired'));
    if (availableFrom && expiresAt && new Date(availableFrom) >= new Date(expiresAt)) {
      return toast.error(t('shareAssessment.startBeforeExpiry'));
    }
    setSaving(true);
    try {
      await api.post(`/assessment/teacher/assessments/${assessment.id}/share`, {
        duration_minutes: Number(durationMinutes),
        available_from: availableFrom ? new Date(availableFrom).toISOString() : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        max_attempts: Number(maxAttempts) || 1,
        shuffle_questions: shuffleQuestions,
        instructions,
      });
      toast.success(t('shareAssessment.sharedWith', { class: assessment.class_id?.name || t('shareAssessment.theClass') }));
      onShared?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || t('shareAssessment.shareFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={true} onClose={onClose}
      title={`${isReshare ? t('shareAssessment.updateSharing') : t('shareAssessment.share')} — ${assessment.title}`}
      icon={Send} accent="#c2410c" accent2="#c2410c"
    >
      <div className="space-y-4">
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {isReshare ? t('shareAssessment.willRepublish') : t('shareAssessment.willPublish')} <strong style={{ color: 'var(--text-primary)' }}>{assessment.class_id?.name || t('shareAssessment.theClass')}</strong>{t('shareAssessment.notifyNote')}
        </p>
        {isReshare && (
          <p className="qm-note text-xs px-3 py-2 rounded-xl" style={{ background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.2)', color: 'var(--text-secondary)' }}>
            {t('shareAssessment.extraAttemptNote1')} <strong style={{ color: 'var(--text-primary)' }}>{t('shareAssessment.addAttempt')}</strong> {t('shareAssessment.extraAttemptNote2')}
          </p>
        )}

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><Clock className="w-3.5 h-3.5" /></span> {t('shareAssessment.duration')}
          </label>
          <Stepper value={durationMinutes} onChange={setDurationMinutes} min={5} step={5} className="w-full" title={t('shareAssessment.durationTitle')} />
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><CalendarPlus className="w-3.5 h-3.5" /></span> {t('shareAssessment.availableFrom')} <span className="font-normal normal-case" style={{ color: 'var(--text-secondary)' }}>{t('shareAssessment.optional')}</span>
          </label>
          <input type="datetime-local" value={availableFrom} onChange={e => setAvailableFrom(e.target.value)} className="chat-form-field qm-field w-full text-sm" />
          <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>
            {t('shareAssessment.availableFromNote')}
          </p>
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><CalendarClock className="w-3.5 h-3.5" /></span> {t('shareAssessment.expiryDateTime')}
          </label>
          <input type="datetime-local" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} className="chat-form-field qm-field w-full text-sm" />
          <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>{t('shareAssessment.expiryNote')}</p>
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><RotateCcw className="w-3.5 h-3.5" /></span> {t('shareAssessment.numberOfAttempts')}
          </label>
          <Stepper value={maxAttempts} onChange={setMaxAttempts} min={1} step={1} className="w-full" title={t('shareAssessment.attemptsTitle')} />
          <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>{t('shareAssessment.attemptsNote')}</p>
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <button type="button" role="switch" aria-checked={shuffleQuestions} onClick={() => setShuffleQuestions(v => !v)}
            className="w-full flex items-center gap-3 text-left p-3.5 rounded-2xl transition"
            style={{ background: shuffleQuestions ? 'rgba(234,88,12,0.08)' : 'var(--mm-soft)', border: `1px solid ${shuffleQuestions ? 'rgba(234,88,12,0.45)' : 'var(--mm-line)'}` }}>
            <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
              style={shuffleQuestions ? { background: 'linear-gradient(135deg, #ea580c, #c2410c)', color: '#fff' } : { background: 'var(--mm-soft2)', color: 'var(--mm-muted)' }}>
              <Shuffle className="w-4 h-4" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{t('shareAssessment.shuffleLabel')}</span>
              <span className="block text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>{shuffleQuestions ? t('shareAssessment.shuffleOnNote') : t('shareAssessment.shuffleOffNote')}</span>
            </span>
            <span className="relative w-11 h-6 rounded-full flex-shrink-0 transition-colors" style={{ background: shuffleQuestions ? '#ea580c' : 'var(--mm-track)' }}>
              <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all" style={{ left: shuffleQuestions ? 22 : 2, boxShadow: '0 2px 6px rgba(0,0,0,0.3)' }} />
            </span>
          </button>
        </div>

        <div className="qm-field-group" style={{ '--qm-accent': '#c2410c' }}>
          <label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="qm-field-icon-wrap"><FileText className="w-3.5 h-3.5" /></span> {t('shareAssessment.instructionsLabel')}
          </label>
          <textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={3} className="chat-form-field qm-field w-full text-sm" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <MMBtn variant="soft" onClick={onClose} disabled={saving} className="!h-11 !px-5 !text-sm">{t('shareAssessment.cancel')}</MMBtn>
          <MMBtn icon={Send} busy={saving} busyText={isReshare ? 'Updating…' : 'Sharing…'} onClick={handleShare} className="!h-11 !px-6 !text-sm">
            {isReshare ? t('shareAssessment.updateRenotify') : t('shareAssessment.shareAssessment')}
          </MMBtn>
        </div>
      </div>
    </Modal>
  );
}