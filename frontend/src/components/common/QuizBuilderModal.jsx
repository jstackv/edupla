/**
 * QuizBuilderModal.jsx
 *
 * Lets a teacher build the question paper for an assessment: pick a
 * question type per question (Multiple Choice, True/False, Fill in the
 * Gap, Matching, Open), enter marks and the expected answer, then save
 * the whole set in one go.
 *
 * API contract:
 *   GET  /assessment/teacher/assessments/:id/questions  -> { questions, locked }
 *   POST /assessment/teacher/assessments/:id/questions  -> body: { questions }
 */
import { useState, useEffect } from 'react';
import Modal from './MMModal';
import { MMSkel } from './marksTheme';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  Plus, Trash2, Save, GripVertical, ListChecks, ToggleLeft,
  PenLine, Shuffle, MessageSquareText, Lock, Loader2, Sparkles, PencilLine,
  Scale, ClipboardList, Minus, Sprout, Flame, Zap, CheckCircle2,
} from 'lucide-react';

const QUESTION_TYPES = [
  { key: 'mcq',        label: 'Multiple Choice', icon: ListChecks,        color: '#c2410c' },
  { key: 'true_false',  label: 'True / False',    icon: ToggleLeft,        color: '#0d9488' },
  { key: 'fill_gap',    label: 'Fill in the Gap', icon: PenLine,           color: '#c2410c' },
  { key: 'matching',    label: 'Matching',        icon: Shuffle,           color: '#f59e0b' },
  { key: 'open',        label: 'Open Question',   icon: MessageSquareText, color: '#ec4899' },
];

const COMPLEXITY_LEVELS = [
  { key: 'easy',     label: 'Easy',     subtitle: 'Recall & basics',          icon: Sprout, color: '#10b981', dots: 1 },
  { key: 'medium',   label: 'Medium',   subtitle: 'Applied understanding',    icon: Flame,  color: '#f59e0b', dots: 2 },
  { key: 'advanced', label: 'Advanced', subtitle: 'Analysis & synthesis',     icon: Zap,    color: '#ef4444', dots: 3 },
];

/* Small +/- stepper used for anything mark- or count-related — nicer to
   tap than a bare number input, while still accepting typed values. */
function Stepper({ value, onChange, min = 0, max, step = 1, className = '', title }) {
  const clamp = (v) => {
    let n = parseFloat(v);
    if (Number.isNaN(n)) n = min;
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    return step >= 1 ? Math.round(n) : Math.round(n * 100) / 100;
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

function blankQuestion(type = 'mcq') {
  const base = { _key: Math.random().toString(36).slice(2), type, question_text: '', marks: 1 };
  if (type === 'mcq') return { ...base, options: [{ key: 'A', text: '' }, { key: 'B', text: '' }], correct_answer: [] };
  if (type === 'true_false') return { ...base, correct_answer: 'true' };
  if (type === 'fill_gap') return { ...base, correct_answer: [''] };
  if (type === 'matching') return { ...base, pairs: [{ left: '', right: '' }, { left: '', right: '' }] };
  return { ...base, correct_answer: '' }; // open — reference answer only, for the teacher's own use while grading
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function QuizBuilderModal({ assessment, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [questions, setQuestions] = useState([]);

  // 'manual' shows the question-by-question editor (existing behaviour).
  // 'ai' shows the generation form; once generation succeeds we drop back
  // to 'manual' so the teacher reviews/edits the AI output with the exact
  // same controls used for hand-built questions.
  const [builderMode, setBuilderMode] = useState('manual');
  const [generating, setGenerating] = useState(false);
  const [justGenerated, setJustGenerated] = useState(false);
  const [bulkMarks, setBulkMarks] = useState(1);
  const [aiForm, setAiForm] = useState({
    topic: assessment.course_id?.name || assessment.title || '',
    references: '',
    complexity: 'medium',
    counts: { mcq: 0, true_false: 0, fill_gap: 0, matching: 0, open: 0 },
  });

  const moduleWeight = assessment.course_id?.total_marks || 100;
  const aiQuestionTotal = Object.values(aiForm.counts).reduce((s, n) => s + (Number(n) || 0), 0);

  const updateAiCount = (type, value) => {
    setAiForm(f => ({ ...f, counts: { ...f.counts, [type]: value } }));
  };

  const handleGenerate = async () => {
    if (!aiForm.topic.trim()) return toast.error('Enter a topic for the AI to write questions about.');
    if (aiQuestionTotal === 0) return toast.error('Set at least one question count in the mix below.');

    setGenerating(true);
    try {
      const { data } = await api.post(`/assessment/teacher/assessments/${assessment.id}/questions/generate`, {
        topic: aiForm.topic.trim(),
        references: aiForm.references.trim(),
        complexity: aiForm.complexity,
        counts: aiForm.counts,
      });
      const generated = (data.questions || []).map(q => ({ ...blankQuestion(q.type), ...q, _key: Math.random().toString(36).slice(2) }));
      if (!generated.length) return toast.error('The AI did not return any questions — try adjusting the topic or mix.');
      setQuestions(generated);
      setBuilderMode('manual');
      setJustGenerated(true);
      toast.success(`Generated ${generated.length} question${generated.length !== 1 ? 's' : ''}. Review and edit before saving.`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate questions');
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get(`/assessment/teacher/assessments/${assessment.id}/questions`);
        if (!alive) return;
        setLocked(!!data.locked);
        setQuestions(
          data.questions.length
            ? data.questions.map(q => ({ ...q, _key: q.id }))
            : [blankQuestion('mcq')]
        );
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load questions');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [assessment.id]);

  const totalMarks = questions.reduce((s, q) => s + (Number(q.marks) || 0), 0);

  const updateQuestion = (key, patch) => {
    setQuestions(qs => qs.map(q => (q._key === key ? { ...q, ...patch } : q)));
  };
  const changeType = (key, type) => {
    setQuestions(qs => qs.map(q => (q._key === key ? { ...blankQuestion(type), _key: key, question_text: q.question_text, marks: q.marks } : q)));
  };
  const addQuestion = () => setQuestions(qs => [...qs, blankQuestion('mcq')]);
  const removeQuestion = (key) => setQuestions(qs => (qs.length > 1 ? qs.filter(q => q._key !== key) : qs));

  const addOption = (key) => {
    setQuestions(qs => qs.map(q => {
      if (q._key !== key) return q;
      const nextKey = OPTION_KEYS[q.options.length] || `Opt${q.options.length + 1}`;
      return { ...q, options: [...q.options, { key: nextKey, text: '' }] };
    }));
  };
  const removeOption = (key, optKey) => {
    setQuestions(qs => qs.map(q => (q._key === key
      ? { ...q, options: q.options.filter(o => o.key !== optKey), correct_answer: (q.correct_answer || []).filter(k => k !== optKey) }
      : q)));
  };
  const toggleCorrectOption = (key, optKey) => {
    setQuestions(qs => qs.map(q => {
      if (q._key !== key) return q;
      const has = (q.correct_answer || []).includes(optKey);
      return { ...q, correct_answer: has ? q.correct_answer.filter(k => k !== optKey) : [...(q.correct_answer || []), optKey] };
    }));
  };

  const addPair = (key) => setQuestions(qs => qs.map(q => (q._key === key ? { ...q, pairs: [...q.pairs, { left: '', right: '' }] } : q)));
  const removePair = (key, idx) => setQuestions(qs => qs.map(q => (q._key === key ? { ...q, pairs: q.pairs.filter((_, i) => i !== idx) } : q)));
  const updatePair = (key, idx, side, value) => setQuestions(qs => qs.map(q => {
    if (q._key !== key) return q;
    const pairs = q.pairs.map((p, i) => (i === idx ? { ...p, [side]: value } : p));
    return { ...q, pairs };
  }));

  const handleSave = async () => {
    for (const q of questions) {
      if (!q.question_text.trim()) return toast.error('Every question needs question text.');
      if (!q.marks || Number(q.marks) <= 0) return toast.error('Every question needs marks greater than 0.');
      if (q.type === 'mcq' && (!q.correct_answer || q.correct_answer.length === 0)) return toast.error('Select the correct option for every multiple choice question.');
      if (q.type === 'fill_gap' && !(q.correct_answer || []).some(a => a.trim())) return toast.error('Add at least one expected answer for every fill-in-the-gap question.');
      if (q.type === 'matching' && q.pairs.some(p => !p.left.trim() || !p.right.trim())) return toast.error('Fill in every matching pair.');
    }

    setSaving(true);
    try {
      const payload = questions.map(({ _key, id, ...q }) => ({
        ...q,
        marks: Number(q.marks),
        correct_answer: q.type === 'fill_gap' ? (q.correct_answer || []).filter(a => a.trim()) : q.correct_answer,
      }));
      await api.post(`/assessment/teacher/assessments/${assessment.id}/questions`, { questions: payload });
      toast.success('Questions saved.');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save questions');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={true} onClose={onClose}
      title={`Build Questions — ${assessment.title}`} size="xl"
      icon={ClipboardList} accent="#c2410c" accent2="#c2410c"
    >
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
          <MMSkel className="h-11 w-full" style={{ borderRadius: 16 }} />
          {[0, 1, 2].map(i => (
            <div key={i} className="card p-4 space-y-3"><MMSkel className="h-4 w-2/3" /><MMSkel className="h-10 w-full" style={{ borderRadius: 14 }} /><MMSkel className="h-10 w-full" style={{ borderRadius: 14 }} /></div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {!locked && (
            <div className="qm2-segmented">
              <span className="qm2-segmented-thumb" style={{ left: builderMode === 'manual' ? '4px' : 'calc(50% + 1px)', width: 'calc(50% - 5px)' }} />
              <button type="button" onClick={() => setBuilderMode('manual')} className={builderMode === 'manual' ? 'active' : ''}>
                <PencilLine className="w-4 h-4 flex-shrink-0" />
                <span className="hidden min-[420px]:inline">Manual Creation</span>
                <span className="min-[420px]:hidden">Manual</span>
              </button>
              <button type="button" onClick={() => setBuilderMode('ai')} className={builderMode === 'ai' ? 'active' : ''}>
                <Sparkles className="w-4 h-4 flex-shrink-0" />
                <span className="hidden min-[420px]:inline">AI Generation</span>
                <span className="min-[420px]:hidden">AI Gen</span>
              </button>
            </div>
          )}

          {builderMode === 'ai' && !locked && (
            <div className="card p-4 space-y-4">
              <div>
                <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--text-secondary)' }}>Topic</label>
                <input
                  value={aiForm.topic}
                  onChange={e => setAiForm(f => ({ ...f, topic: e.target.value }))}
                  placeholder="e.g. Cell division and mitosis"
                  className="chat-form-field qm-field w-full text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--text-secondary)' }}>References (optional)</label>
                <textarea
                  value={aiForm.references}
                  onChange={e => setAiForm(f => ({ ...f, references: e.target.value }))}
                  placeholder="Paste links, textbook chapters, or notes to keep the questions precise — one per line"
                  rows={2}
                  className="chat-form-field qm-field w-full text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Question mix</label>
                  {aiQuestionTotal > 0 && (
                    <span className="qm3-mix-total">
                      <ClipboardList className="w-3 h-3" />
                      <span key={aiQuestionTotal} className="qm2-count">{aiQuestionTotal}</span> total
                    </span>
                  )}
                </div>

                {aiQuestionTotal > 0 && (
                  <div className="qm3-mix-bar">
                    {QUESTION_TYPES.filter(t => (Number(aiForm.counts[t.key]) || 0) > 0).map(t => (
                      <div key={t.key} className="qm3-mix-bar-seg"
                        style={{ width: `${(Number(aiForm.counts[t.key]) / aiQuestionTotal) * 100}%`, background: t.color }}
                        title={`${t.label}: ${aiForm.counts[t.key]}`} />
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {QUESTION_TYPES.map(t => {
                    const active = (Number(aiForm.counts[t.key]) || 0) > 0;
                    return (
                      <div key={t.key} className={`qm3-mix-card ${active ? 'active' : ''}`} style={{ '--qm3-c': t.color }}>
                        <div className="flex items-center gap-2 mb-2.5">
                          <span className="qm3-mix-icon flex-shrink-0"><t.icon className="w-4 h-4" /></span>
                          <span className="text-xs font-semibold leading-tight min-w-0" style={{ color: 'var(--text-primary)' }}>{t.label}</span>
                        </div>
                        <Stepper
                          value={aiForm.counts[t.key]}
                          onChange={v => updateAiCount(t.key, v)}
                          min={0} step={1}
                          className="w-full"
                          title={`Number of ${t.label} questions`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-2" style={{ color: 'var(--text-secondary)' }}>Complexity</label>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
                  {COMPLEXITY_LEVELS.map(c => {
                    const active = aiForm.complexity === c.key;
                    return (
                      <button key={c.key} type="button" onClick={() => setAiForm(f => ({ ...f, complexity: c.key }))}
                        className={`qm3-level-card ${active ? 'active' : ''}`}
                        style={{ '--qm3-c': c.color }}>
                        {active && <CheckCircle2 className="qm3-level-check w-4 h-4" style={{ color: c.color }} />}
                        <span className="qm3-level-icon"><c.icon className="w-[18px] h-[18px]" /></span>
                        <span className="qm3-level-label">{c.label}</span>
                        <span className="qm3-level-subtitle">{c.subtitle}</span>
                        <span className="qm3-level-dots">
                          {[1, 2, 3].map(n => <span key={n} className={`qm3-level-dot ${n <= c.dots ? 'filled' : ''}`} />)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button type="button" onClick={handleGenerate} disabled={generating}
                className="btn-primary w-full flex items-center justify-center gap-2">
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {generating ? 'Creating...' : `Create ${aiQuestionTotal || ''} Question${aiQuestionTotal !== 1 ? 's' : ''}`}
              </button>
            </div>
          )}

          {builderMode === 'manual' && locked && (
            <div className="p-3 rounded-xl text-sm flex items-start gap-2"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)' }}>
              <Lock className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <p style={{ color: 'var(--text-secondary)' }}>
                Questions are locked — one or more students have already submitted an attempt for this assessment.
              </p>
            </div>
          )}

          {builderMode === 'manual' && (
          <>
          {justGenerated && !locked && (
            <div className="p-3 rounded-xl text-sm flex flex-wrap items-center gap-2"
              style={{ background: 'rgba(194, 65, 12,0.08)', border: '1px solid rgba(194, 65, 12,0.25)' }}>
              <Sparkles className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--text-secondary)' }} />
              <span style={{ color: 'var(--text-secondary)' }}>Set marks for every generated question at once:</span>
              <Stepper value={bulkMarks} onChange={setBulkMarks} min={0.5} step={0.5} className="w-36" title="Marks per question" />
              <button type="button"
                onClick={() => {
                  const m = Number(bulkMarks);
                  if (!m || m <= 0) return toast.error('Enter a mark value greater than 0.');
                  setQuestions(qs => qs.map(q => ({ ...q, marks: m })));
                  toast.success(`Set ${m} mark${m !== 1 ? 's' : ''} on every question.`);
                }}
                className="btn-secondary text-sm py-1 px-3"
              >
                Apply to all
              </button>
              <button type="button" onClick={() => setJustGenerated(false)}
                className="ml-auto text-xs underline" style={{ color: 'var(--text-secondary)' }}>
                Dismiss
              </button>
            </div>
          )}
          <div className="flex items-center justify-between text-sm">
            <span style={{ color: 'var(--text-secondary)' }}>{questions.length} question{questions.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Total Marks (what you've built so far) vs Module Weight (the fixed
             ceiling results get scaled onto) — kept as two distinctly styled
             chips on purpose, so they never read as the same number. */}
          <div className="qm-stats-row">
            <div className="qm-stat-chip qm-stat-chip-marks">
              <span className="qm-stat-icon"><PenLine className="w-4 h-4" /></span>
              <div className="min-w-0">
                <span className="qm-stat-label">Total Marks (this paper)</span>
                <span className="qm-stat-value"><span key={totalMarks} className="qm2-count">{totalMarks}</span></span>
              </div>
            </div>
            <div className="qm-stat-chip qm-stat-chip-weight">
              <span className="qm-stat-icon"><Scale className="w-4 h-4" /></span>
              <div className="min-w-0">
                <span className="qm-stat-label">Module Weight (fixed)</span>
                <span className="qm-stat-value"><span key={moduleWeight} className="qm2-count">{moduleWeight}</span></span>
              </div>
            </div>
          </div>

          {totalMarks > moduleWeight ? (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Your questions add up to more than the module weight — that's fine, a student's raw score is automatically scaled down onto the {moduleWeight}-mark module weight when results are calculated.
            </p>
          ) : totalMarks > 0 && totalMarks < moduleWeight ? (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Your questions add up to less than the module weight — that's fine too, a student's raw score is automatically scaled up onto the {moduleWeight}-mark module weight when results are calculated.
            </p>
          ) : (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Total Marks is calculated automatically from each question below — it doesn't need to match the Module Weight exactly; results are always scaled onto it.
            </p>
          )}

          <fieldset disabled={locked} className="space-y-4">
            {questions.map((q, idx) => {
              const qColor = QUESTION_TYPES.find(t => t.key === q.type)?.color || '#c2410c';
              return (
              <div key={q._key} className="qm-question-card card p-4" style={{ '--qi': idx, '--qm-q-color': qColor }}>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                    <GripVertical className="qm-drag-handle w-4 h-4 flex-shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="text-xs font-bold flex-shrink-0" style={{ color: qColor }}>Q{idx + 1}</span>
                    <select
                      value={q.type}
                      onChange={e => changeType(q._key, e.target.value)}
                      className="chat-form-field qm-field text-sm py-1.5 px-2 flex-1 min-w-0"
                    >
                      {QUESTION_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
                    <Stepper
                      value={q.marks}
                      onChange={v => updateQuestion(q._key, { marks: v })}
                      min={0.5} step={0.5}
                      className="w-36 flex-shrink-0"
                      title="Marks for this question"
                    />
                    <button type="button" onClick={() => removeQuestion(q._key)}
                      className="p-1.5 rounded-lg hover:bg-red-50 hover:text-red-500 transition-colors flex-shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  value={q.question_text}
                  onChange={e => updateQuestion(q._key, { question_text: e.target.value })}
                  placeholder="Type the question here…"
                  rows={2}
                  className="chat-form-field w-full text-sm mb-3"
                />

                {q.type === 'mcq' && (
                  <div className="space-y-2">
                    {q.options.map(opt => (
                      <div key={opt.key} className="flex items-center gap-2">
                        <button type="button" onClick={() => toggleCorrectOption(q._key, opt.key)}
                          className={`qm-correct-toggle w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold border-2 ${(q.correct_answer || []).includes(opt.key) ? 'qm-correct-toggle-active' : ''}`}
                          style={{
                            borderColor: (q.correct_answer || []).includes(opt.key) ? '#10b981' : 'var(--card-border)',
                            background: (q.correct_answer || []).includes(opt.key) ? '#10b981' : 'transparent',
                            color: (q.correct_answer || []).includes(opt.key) ? '#fff' : 'var(--text-secondary)',
                          }}
                          title="Mark as correct answer">{opt.key}</button>
                        <input
                          value={opt.text}
                          onChange={e => updateQuestion(q._key, { options: q.options.map(o => (o.key === opt.key ? { ...o, text: e.target.value } : o)) })}
                          placeholder={`Option ${opt.key}`}
                          className="chat-form-field flex-1 text-sm"
                        />
                        {q.options.length > 2 && (
                          <button type="button" onClick={() => removeOption(q._key, opt.key)} className="p-1 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                        )}
                      </div>
                    ))}
                    {q.options.length < 6 && (
                      <button type="button" onClick={() => addOption(q._key)} className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                        <Plus className="w-3.5 h-3.5" /> Add option
                      </button>
                    )}
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Click a letter to mark it as a correct answer (select more than one for multi-select).</p>
                  </div>
                )}

                {q.type === 'true_false' && (
                  <div className="flex gap-2">
                    {['true', 'false'].map(v => (
                      <button key={v} type="button" onClick={() => updateQuestion(q._key, { correct_answer: v })}
                        className="px-4 py-1.5 rounded-xl text-sm font-semibold border-2 transition-colors capitalize"
                        style={{
                          borderColor: q.correct_answer === v ? '#10b981' : 'var(--card-border)',
                          background: q.correct_answer === v ? 'rgba(16,185,129,0.12)' : 'transparent',
                          color: q.correct_answer === v ? '#10b981' : 'var(--text-secondary)',
                        }}>{v}</button>
                    ))}
                  </div>
                )}

                {q.type === 'fill_gap' && (
                  <div className="space-y-2">
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Accepted answer(s) — student's answer matches if it exactly matches any one of these (not case-sensitive).</p>
                    {(q.correct_answer || ['']).map((ans, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          value={ans}
                          onChange={e => updateQuestion(q._key, { correct_answer: q.correct_answer.map((a, ai) => (ai === i ? e.target.value : a)) })}
                          placeholder="Expected answer"
                          className="chat-form-field flex-1 text-sm"
                        />
                        {q.correct_answer.length > 1 && (
                          <button type="button" onClick={() => updateQuestion(q._key, { correct_answer: q.correct_answer.filter((_, ai) => ai !== i) })} className="p-1 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={() => updateQuestion(q._key, { correct_answer: [...(q.correct_answer || []), ''] })} className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                      <Plus className="w-3.5 h-3.5" /> Add alternative answer
                    </button>
                  </div>
                )}

                {q.type === 'matching' && (
                  <div className="space-y-2">
                    {q.pairs.map((p, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input value={p.left} onChange={e => updatePair(q._key, i, 'left', e.target.value)} placeholder="Item" className="chat-form-field flex-1 text-sm" />
                        <span style={{ color: 'var(--text-secondary)' }}>→</span>
                        <input value={p.right} onChange={e => updatePair(q._key, i, 'right', e.target.value)} placeholder="Correct match" className="chat-form-field flex-1 text-sm" />
                        {q.pairs.length > 2 && (
                          <button type="button" onClick={() => removePair(q._key, i)} className="p-1 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={() => addPair(q._key)} className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                      <Plus className="w-3.5 h-3.5" /> Add pair
                    </button>
                  </div>
                )}

                {q.type === 'open' && (
                  <div className="space-y-1">
                    <textarea
                      value={q.correct_answer || ''}
                      onChange={e => updateQuestion(q._key, { correct_answer: e.target.value })}
                      placeholder="Model answer (for your reference only — not shared with students, not auto-graded)"
                      rows={2}
                      className="chat-form-field w-full text-sm"
                    />
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Open questions are graded manually by you after a student submits.</p>
                  </div>
                )}
              </div>
              );
            })}

            <button type="button" onClick={addQuestion}
              className="qm-add-question-btn w-full py-2.5 rounded-xl border-2 border-dashed text-sm font-semibold flex items-center justify-center gap-2"
              style={{ borderColor: 'var(--card-border)', color: 'var(--text-secondary)' }}>
              <Plus className="w-4 h-4" /> Add question
            </button>
          </fieldset>
          </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="btn-secondary">Cancel</button>
            {!locked && builderMode === 'manual' && (
              <button onClick={handleSave} disabled={saving} className={`btn-primary flex items-center gap-2 ${!saving ? 'qm2-cta-ready' : ''}`}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Saving…' : 'Save Questions'}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}