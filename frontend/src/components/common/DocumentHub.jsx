import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import FileViewer, { downloadFile, getFileType, withToken } from './FileViewer';
import { uploadFilesDirect, saveErrorMessage, MAX_FILE_BYTES } from '../../utils/directUpload';
import {
  Package, PackageOpen, ClipboardCheck, ListChecks, HelpCircle, BookMarked, FileText,
  Download, Eye, Edit2, Trash2, Plus, ChevronDown, CloudUpload, X, Search, Loader2, Archive, Clock, Sparkles, Link2, Check,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   DOCUMENT HUB
   Everything a teacher shares with a class — notes, assessments, marking
   schemes, model questions, past papers — lives in named PACKS, one category
   per pack (e.g. "Unit 1 Notes", "Term 1 Assessment").

     • Teacher: create a pack with several files at once (choosing its
       category), add more files to a pack, rename / replace / remove a file,
       edit or delete a whole pack.
     • Student: see every pack of a module (filter by category), preview or
       download a single file, or download the whole pack as one ZIP.
══════════════════════════════════════════════════════════════════════ */

export const MAX_PACK_UPLOAD = 10; // files per upload (server limit)

export function formatSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const diff = Math.floor((Date.now() - d) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/* The five kinds of document a teacher can share. Each has its own colour and
   icon so students can tell notes from a marking scheme at a glance. */
export const DOC_CATEGORIES = [
  { key: 'notes',           label: 'Notes',           Icon: FileText,       a: '#3b82f6', b: '#1d4ed8', hint: 'Lesson notes, handouts',
    placeholder: 'e.g. Unit 1 Notes',            ideas: ['Unit Notes', 'Handouts', 'Revision Notes'] },
  { key: 'assessment',      label: 'Assess & Exams',  Icon: ClipboardCheck, a: '#f97316', b: '#c2410c', hint: 'Assessments and exams given to students',
    placeholder: 'e.g. Term 1 Exam',             ideas: ['Formative Assessment', 'Integrated Assessment', 'Comprehensive Assessment', 'Exam'] },
  { key: 'marking_scheme',  label: 'Marking Scheme',  Icon: ListChecks,     a: '#10b981', b: '#047857', hint: 'Answers and marking guides',
    placeholder: 'e.g. Term 1 Marking Scheme',   ideas: ['Marking Scheme', 'Answers'] },
  { key: 'model_questions', label: 'Model Questions', Icon: HelpCircle,     a: '#8b5cf6', b: '#6d28d9', hint: 'Practice and sample questions',
    placeholder: 'e.g. Model Questions',         ideas: ['Model Questions', 'Practice Questions'] },
  { key: 'past_papers',     label: 'Past Papers',     Icon: BookMarked,     a: '#0ea5e9', b: '#0369a1', hint: 'Papers from earlier years',
    placeholder: 'e.g. 2025 Past Papers',        ideas: ['Past Papers'] },
];
export function categoryMeta(key) {
  const c = DOC_CATEGORIES.find(x => x.key === key) || DOC_CATEGORIES[1];
  return { ...c, tag: c.label };
}

/* Pick one of the categories (create pack / edit pack). */
function CategoryPicker({ value, onChange, disabled }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {DOC_CATEGORIES.map(c => {
        const on = value === c.key;
        return (
          <button key={c.key} type="button" disabled={disabled} onClick={() => onChange(c.key)}
            className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-left border-2 transition-all"
            style={{ borderColor: on ? c.a : 'var(--card-border)', background: on ? `${c.a}1a` : 'var(--card-bg)' }}>
            <c.Icon className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: on ? c.a : 'var(--text-secondary)' }} />
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>{c.label}</span>
              <span className="block text-[11px] text-muted leading-tight">{c.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

const KIND_COLORS = {
  pdf: '#dc2626', word: '#2563eb', excel: '#059669', powerpoint: '#ea580c',
  image: '#8b5cf6', video: '#db2777', audio: '#0891b2', text: '#64748b', other: '#64748b',
};
function FileBadge({ name, mime, size = 40 }) {
  const kind = getFileType(name, mime);
  const color = KIND_COLORS[kind] || KIND_COLORS.other;
  const ext = ((name || '').split('.').pop() || 'file').slice(0, 4).toUpperCase();
  return (
    <div className="flex-shrink-0 flex items-center justify-center rounded-xl font-extrabold"
      style={{ width: size, height: size, fontSize: size > 36 ? 11 : 10, color, background: `${color}1f`, border: `1px solid ${color}33` }}>
      {ext}
    </div>
  );
}

const titleFromName = (name) => String(name || 'File').replace(/\.[^/.]+$/, '').replace(/_+/g, ' ').trim() || 'File';

/* ── Marking schemes ↔ assessments ─────────────────────────────────────────
   Every marking-scheme file is linked to the assessment / exam it answers, so
   students get "View Answers" on the assessment and "View Questions" on the
   marking scheme. The options are the files of this module's Assess & Exams packs. */
function useAssessmentOptions(classId, courseId, enabled) {
  const [options, setOptions] = useState(null);   // null = still loading
  useEffect(() => {
    if (!enabled) { setOptions([]); return undefined; }
    let off = false;
    setOptions(null);
    api.get('/documents/packs', { params: { classId, courseId } })
      .then(({ data }) => {
        if (off) return;
        setOptions((data.packs || []).filter(p => p.category === 'assessment')
          .flatMap(p => p.files.map(f => ({ id: f.id, pack: p.name, title: f.title, name: f.original_name, mime: f.mime_type, label: `${p.name} — ${f.title}` }))));
      })
      .catch(() => { if (!off) setOptions([]); });
    return () => { off = true; };
  }, [classId, courseId, enabled]);
  return options;
}

/* A small custom drop-down (instead of the browser's plain <select>): the options are
   grouped by pack, searchable when there are many, and the menu floats above the
   modal so it is never clipped. */
function LinkPicker({ options, value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [rect, setRect] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find(o => String(o.id) === String(value));
  const GREEN = '#10b981';

  const toggle = () => {
    if (disabled) return;
    if (open) { setOpen(false); return; }
    setRect(btnRef.current.getBoundingClientRect());
    setQ('');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    const reposition = () => { if (btnRef.current) setRect(btnRef.current.getBoundingClientRect()); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  const needle = q.trim().toLowerCase();
  const shown = needle ? options.filter(o => (o.title + ' ' + o.pack + ' ' + o.name).toLowerCase().includes(needle)) : options;
  const groups = [];
  shown.forEach(o => {
    let g = groups.find(x => x.pack === o.pack);
    if (!g) { g = { pack: o.pack, items: [] }; groups.push(g); }
    g.items.push(o);
  });

  let menuStyle = null;
  if (open && rect) {
    const below = window.innerHeight - rect.bottom;
    const up = below < 260 && rect.top > below;
    menuStyle = {
      position: 'fixed', left: rect.left, width: rect.width, zIndex: 10000,
      maxHeight: Math.max(160, Math.min(340, (up ? rect.top : below) - 16)),
      ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    };
  }

  return (
    <>
      <button ref={btnRef} type="button" onClick={toggle} disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all"
        style={{
          background: selected ? 'rgba(16,185,129,0.08)' : 'var(--card-bg)',
          border: `1.5px solid ${open ? GREEN : selected ? 'rgba(16,185,129,0.45)' : 'var(--input-border)'}`,
          boxShadow: open ? '0 0 0 3px rgba(16,185,129,0.15)' : 'none',
          opacity: disabled ? 0.6 : 1,
        }}>
        <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(16,185,129,0.14)', color: GREEN }}>
          {selected ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
        </span>
        <span className="flex-1 min-w-0">
          {selected ? (
            <>
              <span className="block text-[10px] font-extrabold uppercase tracking-wider truncate" style={{ color: '#f97316' }}>{selected.pack}</span>
              <span className="block text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{selected.title}</span>
            </>
          ) : (
            <>
              <span className="block text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Choose the assessment or exam</span>
              <span className="block text-[11px] text-muted">The question paper this marking scheme answers</span>
            </>
          )}
        </span>
        <ChevronDown className="w-4 h-4 flex-shrink-0 transition-transform" style={{ color: 'var(--text-secondary)', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && menuStyle && createPortal(
        <div ref={menuRef} role="listbox" className="rounded-2xl overflow-hidden flex flex-col"
          style={{ ...menuStyle, background: 'var(--card-bg)', border: '1px solid var(--card-border)', boxShadow: '0 24px 60px -16px rgba(0,0,0,0.65)' }}>
          {options.length > 6 && (
            <div className="p-2" style={{ borderBottom: '1px solid var(--card-border)' }}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search assessments…"
                  className="input-field w-full text-xs" style={{ paddingLeft: '2rem', paddingTop: 7, paddingBottom: 7 }} />
              </div>
            </div>
          )}
          <div className="overflow-y-auto p-1.5">
            {groups.length === 0 ? (
              <p className="text-xs text-muted text-center py-5">No assessment matches “{q}”.</p>
            ) : groups.map(g => (
              <div key={g.pack} className="mb-1 last:mb-0">
                <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: '#f97316' }}>
                  <ClipboardCheck className="w-3 h-3" /> <span className="truncate">{g.pack}</span>
                </div>
                {g.items.map(o => {
                  const on = String(o.id) === String(value);
                  return (
                    <button key={o.id} type="button" role="option" aria-selected={on}
                      onClick={() => { onChange(String(o.id)); setOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ background: on ? 'rgba(16,185,129,0.12)' : undefined }}>
                      <FileBadge name={o.name} mime={o.mime} size={30} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{o.title}</span>
                        <span className="block text-[11px] text-muted truncate">{o.name}</span>
                      </span>
                      {on && <Check className="w-4 h-4 flex-shrink-0" style={{ color: GREEN }} />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function LinkNotice({ options }) {
  if (options === null) return <p className="text-xs text-muted">Loading the assessments of this module…</p>;
  if (options.length === 0) {
    return (
      <div className="p-3 rounded-xl text-xs" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', color: '#b45309' }}>
        <strong>No assessment or exam has been uploaded in this module yet.</strong> Add it first under “Assess &amp; Exams”, then come back to upload its marking scheme so it can be linked.
      </div>
    );
  }
  return <p className="text-xs text-muted">Link each marking scheme to the assessment or exam it answers — students will see <strong>View Answers</strong> on that assessment.</p>;
}

/* "View Answers" on an assessment / exam file (a small menu when several marking schemes are linked) */
function AnswersButton({ answers, onOpen }) {
  const [menu, setMenu] = useState(false);
  const style = { background: 'rgba(16,185,129,0.14)', color: '#059669', border: '1px solid rgba(16,185,129,0.4)' };
  const cls = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold';
  if (answers.length === 1) {
    return <button type="button" onClick={() => onOpen(answers[0])} className={cls} style={style}><ListChecks className="w-3.5 h-3.5" /> View Answers</button>;
  }
  return (
    <div className="relative">
      <button type="button" onClick={() => setMenu(m => !m)} className={cls} style={style}>
        <ListChecks className="w-3.5 h-3.5" /> View Answers <ChevronDown className="w-3 h-3" />
      </button>
      {menu && (
        <div className="absolute right-0 z-20 mt-1 min-w-[210px] rounded-xl p-1 shadow-xl" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
          {answers.map(a => (
            <button key={a.id} type="button" onClick={() => { setMenu(false); onOpen(a); }}
              className="block w-full text-left px-3 py-2 rounded-lg text-xs font-bold hover:bg-black/10" style={{ color: 'var(--text-primary)' }}>{a.title}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── multi-file drop zone + list (shared by create / add-files) ─────────── */
function FileQueue({ items, setItems, max = MAX_PACK_UPLOAD, disabled, linkOptions }) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const room = max - items.length;
    if (room <= 0) { toast.error(`You can add up to ${max} files at a time.`); return; }
    const tooBig = incoming.find(f => f.size > MAX_FILE_BYTES);
    if (tooBig) { toast.error(`"${tooBig.name}" is larger than 100 MB.`); return; }
    if (incoming.length > room) toast(`Only ${room} more file${room === 1 ? '' : 's'} fit in this upload — extra files were skipped.`);
    setItems(prev => [...prev, ...incoming.slice(0, room).map(f => ({
      key: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`, file: f, title: titleFromName(f.name), link: '',
    }))]);
  };

  return (
    <div>
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => { e.preventDefault(); setDragOver(false); if (!disabled) addFiles(e.dataTransfer.files); }}
        onClick={() => !disabled && inputRef.current?.click()}
        className="rounded-2xl border-2 border-dashed text-center cursor-pointer transition-all"
        style={{
          padding: items.length ? '14px' : '26px 14px',
          borderColor: dragOver ? '#ea580c' : 'var(--input-border)',
          background: dragOver ? 'rgba(234,88,12,0.08)' : 'transparent',
          opacity: disabled ? 0.6 : 1,
        }}>
        <input ref={inputRef} type="file" multiple className="hidden"
          onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
        <CloudUpload className="w-7 h-7 mx-auto mb-1.5" style={{ color: 'var(--text-secondary)' }} />
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Drop files here or <span className="font-bold" style={{ color: '#ea580c' }}>browse</span>
          {' '}— select several at once
        </p>
        <p className="text-[11px] text-muted mt-0.5">PDF, DOCX, XLSX, images and more · up to {max} files, 100 MB each</p>
      </div>

      {items.length > 0 && (
        <ul className={`mt-3 space-y-2 overflow-y-auto pr-1 ${linkOptions ? 'max-h-80' : 'max-h-56'}`}>
          {items.map(it => (
            <li key={it.key} className="p-2.5 rounded-xl"
              style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
              <div className="flex items-center gap-2.5">
                <FileBadge name={it.file.name} mime={it.file.type} size={36} />
                <div className="flex-1 min-w-0">
                  <input value={it.title} disabled={disabled}
                    onChange={e => setItems(prev => prev.map(p => p.key === it.key ? { ...p, title: e.target.value } : p))}
                    className="w-full bg-transparent text-sm font-bold outline-none truncate" style={{ color: 'var(--text-primary)' }}
                    aria-label="File name shown to students" />
                  <p className="text-[11px] text-muted truncate">{it.file.name} · {formatSize(it.file.size)}</p>
                </div>
                <button type="button" disabled={disabled} onClick={() => setItems(prev => prev.filter(p => p.key !== it.key))}
                  className="p-1.5 rounded-lg hover:bg-red-500/10" aria-label="Remove file">
                  <X className="w-4 h-4 text-red-500" />
                </button>
              </div>
              {linkOptions && (
                <div className="mt-2.5 pt-2.5" style={{ borderTop: '1px dashed var(--card-border)' }}>
                  <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider mb-1.5" style={{ color: '#059669' }}>
                    <ListChecks className="w-3 h-3" /> Answers to <span style={{ color: '#ef4444' }}>*</span>
                  </p>
                  <LinkPicker options={linkOptions} value={it.link} disabled={disabled}
                    onChange={v => setItems(prev => prev.map(p => p.key === it.key ? { ...p, link: v } : p))} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProgressBar({ value }) {
  return (
    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--card-border)' }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${value}%`, background: 'linear-gradient(90deg,#f97316,#ea580c)' }} />
    </div>
  );
}

/* ── Create a pack (used inside the teacher's upload modal) ─────────────── */
export function PackUploadForm({ classId, courseId, onSuccess, onCancel, defaultCategory = 'notes', lockedCategory }) {
  // `lockedCategory`: the teacher already chose the category (the active tab of the
  // Document Hub), so it is not asked again.
  const [category, setCategory] = useState(lockedCategory || defaultCategory);
  useEffect(() => { if (lockedCategory) setCategory(lockedCategory); }, [lockedCategory]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const needsLink = category === 'marking_scheme';
  const linkOptions = useAssessmentOptions(classId, courseId, needsLink);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Give the pack a name students will recognise.');
    if (!items.length) return toast.error('Add at least one file to the pack.');
    if (needsLink && items.some(i => !i.link)) return toast.error('Choose the assessment or exam each marking scheme belongs to.');
    setSaving(true); setProgress(0);
    try {
      const uploaded = await uploadFilesDirect(items.map(i => i.file), setProgress, 'documents');
      await api.post('/documents/packs', {
        name: name.trim(), description, category, classId, courseId,
        files: uploaded.map((u, i) => ({ ...u, title: items[i].title, linked_doc_id: needsLink ? items[i].link : undefined })),
      });
      toast.success('Pack created — students can see it now');
      onSuccess?.();
    } catch (err) {
      toast.error(saveErrorMessage(err, 'Could not create the pack'));
    } finally { setSaving(false); }
  };

  const theme = categoryMeta(category);
  return (
    <form onSubmit={submit} className="space-y-4">
      {!lockedCategory && (
        <div>
          <label className="label">What are you sharing? *</label>
          <CategoryPicker value={category} onChange={setCategory} disabled={saving} />
        </div>
      )}
      <div>
        <label className="label">Pack name *</label>
        <div className="flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 text-white transition-all"
            style={{ background: `linear-gradient(135deg, ${theme.a}, ${theme.b})` }}>
            <theme.Icon className="w-5 h-5" />
          </div>
          <input value={name} onChange={e => setName(e.target.value)} className="input-field" maxLength={80}
            placeholder={theme.placeholder} autoFocus disabled={saving} />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {theme.ideas.map(n => (
            <button key={n} type="button" disabled={saving} onClick={() => setName(n)}
              className="text-[11px] font-bold px-2.5 py-1 rounded-full transition-all hover:-translate-y-0.5"
              style={{ background: 'var(--card-border)', color: 'var(--text-secondary)' }}>
              + {n}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label">Description</label>
        <textarea value={description} onChange={e => setDescription(e.target.value)} className="input-field" rows={2}
          placeholder="Optional — what is inside this pack?" disabled={saving} />
      </div>
      <div>
        <label className="label">Files * <span className="text-muted font-normal">({items.length}/{MAX_PACK_UPLOAD})</span></label>
        {needsLink && <div className="mb-2"><LinkNotice options={linkOptions} /></div>}
        <FileQueue items={items} setItems={setItems} disabled={saving} linkOptions={needsLink ? (linkOptions || []) : undefined} />
      </div>
      {saving && <ProgressBar value={progress} />}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn-secondary" disabled={saving}>Cancel</button>
        <button type="submit" className="btn-primary flex items-center gap-2" disabled={saving || (needsLink && !(linkOptions && linkOptions.length))}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
          {saving ? `Uploading… ${progress}%` : `Create pack${items.length ? ` (${items.length} file${items.length === 1 ? '' : 's'})` : ''}`}
        </button>
      </div>
    </form>
  );
}

/* ── Add more files to an existing pack ─────────────────────────────────── */
function AddFilesModal({ pack, onClose, onDone }) {
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => { if (pack) { setItems([]); setProgress(0); } }, [pack]);
  const needsLink = pack?.category === 'marking_scheme';
  const linkOptions = useAssessmentOptions(pack?.class_id, pack?.course_id, !!pack && needsLink);

  const submit = async (e) => {
    e.preventDefault();
    if (!items.length) return toast.error('Choose at least one file.');
    if (needsLink && items.some(i => !i.link)) return toast.error('Choose the assessment or exam each marking scheme belongs to.');
    setSaving(true); setProgress(0);
    try {
      const uploaded = await uploadFilesDirect(items.map(i => i.file), setProgress, 'documents');
      await api.post(`/documents/packs/${pack.id}/files`, { files: uploaded.map((u, i) => ({ ...u, title: items[i].title, linked_doc_id: needsLink ? items[i].link : undefined })) });
      toast.success(`${items.length} file${items.length === 1 ? '' : 's'} added to the pack`);
      onDone();
    } catch (err) { toast.error(saveErrorMessage(err, 'Could not add the files')); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen={!!pack} onClose={saving ? () => {} : onClose} title={`Add files to “${pack?.name || ''}”`}>
      <form onSubmit={submit} className="space-y-4">
        {needsLink && <LinkNotice options={linkOptions} />}
        <FileQueue items={items} setItems={setItems} disabled={saving} linkOptions={needsLink ? (linkOptions || []) : undefined} />
        {saving && <ProgressBar value={progress} />}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>Cancel</button>
          <button type="submit" className="btn-primary flex items-center gap-2" disabled={saving || (needsLink && !(linkOptions && linkOptions.length))}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {saving ? `Uploading… ${progress}%` : 'Add to pack'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ── Rename / replace one file in a pack ────────────────────────────────── */
function EditFileModal({ pack, file, onClose, onDone }) {
  const [title, setTitle] = useState('');
  const [replacement, setReplacement] = useState(null);
  const [link, setLink] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);
  const needsLink = pack?.category === 'marking_scheme';
  const linkOptions = useAssessmentOptions(pack?.class_id, pack?.course_id, !!file && needsLink);
  useEffect(() => { if (file) { setTitle(file.title || ''); setReplacement(null); setLink(file.linked_doc_id ? String(file.linked_doc_id) : ''); } }, [file]);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return toast.error('The file needs a name.');
    if (needsLink && !link) return toast.error('Choose the assessment or exam this marking scheme belongs to.');
    setSaving(true);
    try {
      const body = { title: title.trim() };
      if (needsLink) body.linked_doc_id = link;
      if (replacement) {
        if (replacement.size > MAX_FILE_BYTES) throw new Error(`"${replacement.name}" is larger than 100 MB.`);
        const [up] = await uploadFilesDirect([replacement], null, 'documents');
        body.file = up;
      }
      await api.put(`/documents/packs/${pack.id}/files/${file.id}`, body);
      toast.success('File updated');
      onDone();
    } catch (err) { toast.error(saveErrorMessage(err, 'Could not update the file')); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen={!!file} onClose={saving ? () => {} : onClose} title="Edit file">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">Name shown to students *</label>
          <input value={title} onChange={e => setTitle(e.target.value)} className="input-field" autoFocus disabled={saving} />
        </div>
        <div>
          <label className="label">File</label>
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
            <FileBadge name={replacement ? replacement.name : file?.original_name} mime={replacement ? replacement.type : file?.mime_type} size={36} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{replacement ? replacement.name : file?.original_name}</p>
              <p className="text-[11px] text-muted">{replacement ? `New file · ${formatSize(replacement.size)}` : `Current file · ${formatSize(file?.file_size)}`}</p>
            </div>
            <input ref={inputRef} type="file" className="hidden" onChange={e => { setReplacement(e.target.files?.[0] || null); e.target.value = ''; }} />
            <button type="button" disabled={saving} onClick={() => inputRef.current?.click()} className="btn-secondary text-xs">Replace file</button>
          </div>
        </div>
        {needsLink && (
          <div>
            <label className="label">Answers to *</label>
            {linkOptions && linkOptions.length > 0
              ? <LinkPicker options={linkOptions} value={link} onChange={setLink} disabled={saving} />
              : <LinkNotice options={linkOptions} />}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>Cancel</button>
          <button type="submit" className="btn-primary flex items-center gap-2" disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ── Rename a pack ──────────────────────────────────────────────────────── */
function EditPackModal({ pack, onClose, onDone }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('notes');
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (pack) { setName(pack.name || ''); setDescription(pack.description || ''); setCategory(pack.category || 'assessment'); } }, [pack]);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('The pack needs a name.');
    setSaving(true);
    try {
      await api.put(`/documents/packs/${pack.id}`, { name: name.trim(), description, category });
      toast.success('Pack updated');
      onDone();
    } catch (err) { toast.error(saveErrorMessage(err, 'Could not update the pack')); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen={!!pack} onClose={onClose} title="Edit pack">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">Category</label>
          <CategoryPicker value={category} onChange={setCategory} />
        </div>
        <div>
          <label className="label">Pack name *</label>
          <input value={name} onChange={e => setName(e.target.value)} className="input-field" maxLength={80} autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} className="input-field" rows={3} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

/* ── Category tabs: one big colourful tab per kind of document ─────────── */
function CategoryTabs({ keys, value, onChange, counts }) {
  return (
    <div role="tablist" aria-label="Document category"
      className="flex gap-3 overflow-x-auto pb-2 pt-1 -mx-1 px-1" style={{ scrollSnapType: 'x proximity' }}>
      {keys.map(key => {
        const c = categoryMeta(key);
        const on = value === key;
        const n = counts[key] || 0;
        return (
          <button key={key} type="button" role="tab" aria-selected={on} onClick={() => onChange(key)}
            className="relative flex-1 min-w-[150px] sm:min-w-[165px] flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all active:scale-95"
            style={{
              scrollSnapAlign: 'start',
              ...(on
                ? { background: `linear-gradient(135deg, ${c.a}, ${c.b})`, color: '#fff', border: `1px solid ${c.a}` }
                : { background: `linear-gradient(135deg, ${c.a}14, transparent 70%)`, color: 'var(--text-primary)', border: `1px solid ${c.a}40` }),
            }}>
            <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={on ? { background: 'rgba(255,255,255,0.22)', color: '#fff' } : { background: `${c.a}26`, color: c.a }}>
              <c.Icon className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-sm leading-tight truncate">{c.label}</span>
              <span className="block text-[11px] mt-0.5" style={{ opacity: on ? 0.9 : 0.7 }}>
                {n === 0 ? 'Nothing yet' : `${n} pack${n === 1 ? '' : 's'}`}
              </span>
            </span>
            {n > 0 && (
              <span className="text-xs font-extrabold px-2 py-0.5 rounded-full flex-shrink-0"
                style={on ? { background: 'rgba(255,255,255,0.25)', color: '#fff' } : { background: `${c.a}26`, color: c.a }}>{n}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── One pack ───────────────────────────────────────────────────────────── */
function PackCard({ pack, isTeacher, highlighted, handlers }) {
  const [open, setOpen] = useState(!!highlighted);   // packs start collapsed; a notification link opens its pack
  const theme = categoryMeta(pack.category);
  const exts = [...new Set(pack.files.map(f => ((f.original_name || '').split('.').pop() || '').toUpperCase()).filter(Boolean))].slice(0, 4);
  useEffect(() => { if (highlighted) setOpen(true); }, [highlighted]);

  const ghostBtn = {
    background: 'var(--card-border)', color: 'var(--text-primary)', border: '1px solid var(--input-border)',
  };

  return (
    <article id={`pack-${pack.id}`} className="relative rounded-3xl overflow-hidden transition-all"
      style={{
        background: 'var(--card-bg)',
        border: `1px solid ${highlighted ? theme.a : 'var(--card-border)'}`,
        boxShadow: highlighted ? `0 0 0 3px ${theme.a}55` : '0 10px 30px -18px rgba(0,0,0,0.5)',
      }}>
      {/* coloured header */}
      <div className="relative p-4 sm:p-5"
        style={{ background: `linear-gradient(135deg, ${theme.a}26 0%, ${theme.b}0d 60%, transparent 100%)` }}>
        <span aria-hidden className="absolute left-0 top-0 bottom-0 w-1.5" style={{ background: `linear-gradient(180deg, ${theme.a}, ${theme.b})` }} />
        <div className="flex items-start gap-3.5 pl-1.5">
          <button type="button" onClick={() => setOpen(o => !o)} aria-label={open ? 'Close pack' : 'Open pack'}
            className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 text-white transition-transform hover:scale-105"
            style={{ background: `linear-gradient(135deg, ${theme.a}, ${theme.b})`, boxShadow: `0 12px 24px -10px ${theme.a}` }}>
            <theme.Icon className="w-7 h-7" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-extrabold text-base sm:text-lg leading-tight break-words" style={{ color: 'var(--text-primary)' }}>{pack.name}</h3>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full"
                style={{ background: `${theme.a}22`, color: theme.a }}>{theme.tag}</span>
            </div>
            {pack.description && <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>{pack.description}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--text-primary)' }}>
                <FileText className="w-3.5 h-3.5" /> {pack.file_count} file{pack.file_count === 1 ? '' : 's'}
              </span>
              <span>{formatSize(pack.total_size)}</span>
              <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {timeAgo(pack.updated_at)}</span>
              {isTeacher && <span className="inline-flex items-center gap-1"><Download className="w-3 h-3" /> {pack.download_count} downloads</span>}
              {!isTeacher && pack.teacher_name && <span>by {pack.teacher_name}</span>}
              {exts.map(x => (
                <span key={x} className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold" style={{ background: 'var(--card-border)', color: 'var(--text-secondary)' }}>{x}</span>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 flex-shrink-0">
            <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white transition-all hover:-translate-y-0.5 active:scale-95"
              style={{ background: `linear-gradient(135deg, ${theme.a}, ${theme.b})`, boxShadow: `0 10px 20px -10px ${theme.a}` }}>
              <span>{open ? 'Hide' : 'Show'} {theme.label}</span>
              <ChevronDown className="w-4 h-4 transition-transform" style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
            </button>
            {/* "Download All" only makes sense when there is more than one file */}
            {pack.file_count > 1 && (
              <button type="button" onClick={() => handlers.downloadPack(pack)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all hover:-translate-y-0.5 active:scale-95"
                style={{ background: `${theme.a}1f`, color: theme.a, border: `1px solid ${theme.a}55` }}>
                <Archive className="w-4 h-4" /> Download All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* files */}
      {open && (
        <div className="px-3 sm:px-4 pb-4 pt-3">
          {isTeacher && (
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <button type="button" onClick={() => handlers.addFiles(pack)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: `${theme.a}22`, color: theme.a }}>
                <Plus className="w-3.5 h-3.5" /> Add files
              </button>
              <button type="button" onClick={() => handlers.editPack(pack)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold" style={ghostBtn}>
                <Edit2 className="w-3.5 h-3.5" /> Edit pack
              </button>
              <button type="button" onClick={() => handlers.deletePack(pack)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-500 hover:bg-red-500/10">
                <Trash2 className="w-3.5 h-3.5" /> Delete pack
              </button>
            </div>
          )}
          {pack.files.length === 0 ? (
            <p className="text-sm text-muted text-center py-5">
              {isTeacher ? 'This pack is empty — add files to share them with students.' : 'No files in this pack yet.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {pack.files.map(f => (
                <li key={f.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-2.5 rounded-2xl transition-colors"
                  style={{ background: 'var(--bg-secondary, rgba(127,127,127,0.06))', border: '1px solid var(--card-border)' }}>
                  <FileBadge name={f.original_name} mime={f.mime_type} />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate" style={{ color: 'var(--text-primary)' }}>{f.title}</p>
                    <p className="text-[11px] text-muted truncate">{f.original_name} · {formatSize(f.file_size)}{isTeacher ? ` · ${f.download_count} downloads` : ''}</p>
                    {pack.category === 'marking_scheme' && (f.question
                      ? <p className="text-[11px] font-bold truncate" style={{ color: '#059669' }}>Answers to: {f.question.title}</p>
                      : isTeacher && <p className="text-[11px] font-bold text-amber-500">Not linked to an assessment yet — use Edit to link it</p>)}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 flex-shrink-0">
                    <button type="button" onClick={() => handlers.preview(f)} title="Preview"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold" style={ghostBtn}>
                      <Eye className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Preview</span>
                    </button>
                    <button type="button" onClick={() => handlers.downloadFile(f)} title="Download"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white"
                      style={{ background: `linear-gradient(135deg, ${theme.a}, ${theme.b})` }}>
                      <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Download</span>
                    </button>
                    {/* Assess & Exams file → its marking scheme(s) */}
                    {f.answers?.length > 0 && <AnswersButton answers={f.answers} onOpen={handlers.preview} />}
                    {/* Marking-scheme file → the questions it answers */}
                    {f.question && (
                      <button type="button" onClick={() => handlers.preview(f.question)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold"
                        style={{ background: 'rgba(249,115,22,0.14)', color: '#ea580c', border: '1px solid rgba(249,115,22,0.4)' }}>
                        <ClipboardCheck className="w-3.5 h-3.5" /> View Questions
                      </button>
                    )}
                    {isTeacher && (
                      <>
                        <button type="button" onClick={() => handlers.editFile(pack, f)} title="Rename or replace"
                          className="p-1.5 rounded-lg hover:bg-black/10" style={{ color: 'var(--text-secondary)' }}><Edit2 className="w-4 h-4" /></button>
                        <button type="button" onClick={() => handlers.deleteFile(pack, f)} title="Remove from pack"
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"><Trash2 className="w-4 h-4" /></button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

/* ── The Assessment Hub list ────────────────────────────────────────────── */
export default function DocumentHub({
  role = 'student', classId, courseId, reloadKey = 0, highlightId = null,
  onLoaded, onCreate, onCategoryChange,
}) {
  const isTeacher = role === 'teacher';
  const [packs, setPacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('notes');           // active category tab — Notes first
  const [viewing, setViewing] = useState(null);
  const [addTo, setAddTo] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [editing, setEditing] = useState(null);       // { pack, file }
  const [delPack, setDelPack] = useState(null);
  const [delFile, setDelFile] = useState(null);       // { pack, file }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    try {
      const params = { search };
      if (classId) params.classId = classId;
      if (courseId) params.courseId = courseId;
      const { data } = await api.get('/documents/packs', { params });
      setPacks(data.packs || []);
      if (!search) {
        const list = data.packs || [];
        onLoaded?.({
          packs: list.length,
          files: list.reduce((n, p) => n + (p.file_count || 0), 0),
          latest: list.reduce((m, p) => Math.max(m, new Date(p.updated_at || 0).getTime()), 0) || null,
          byCourse: list.reduce((acc, p) => { const k = String(p.course_id || ''); acc[k] = acc[k] || { packs: 0, files: 0 }; acc[k].packs += 1; acc[k].files += p.file_count || 0; return acc; }, {}),
        });
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load assessment packs');
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, courseId, search]);

  useEffect(() => {
    const t = setTimeout(() => load(), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, reloadKey, search]);

  // A notification may point at a pack, or (older ones) at a single file in it.
  const isHighlighted = (p) => !!highlightId && (String(p.id) === String(highlightId) || p.files.some(f => String(f.id) === String(highlightId)));
  const highlightedPackId = packs.find(isHighlighted)?.id || null;
  // …and make sure the tab holding that pack is the active one before scrolling to it.
  const highlightedCat = packs.find(isHighlighted)?.category;
  useEffect(() => { if (highlightedCat) setCat(highlightedCat); }, [highlightedCat, highlightedPackId]);
  useEffect(() => {
    if (!highlightedPackId || loading) return;
    const el = document.getElementById(`pack-${highlightedPackId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightedPackId, loading, cat]);

  const downloadPack = (pack) => {
    // A normal browser download of the streamed ZIP (the token rides in the URL
    // because a plain link cannot send headers).
    const a = document.createElement('a');
    a.href = withToken(`/api/documents/packs/${pack.id}/download`);
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success(`Downloading “${pack.name}” (${pack.file_count} file${pack.file_count === 1 ? '' : 's'})…`);
  };

  const handlers = {
    downloadPack,
    downloadFile: (f) => downloadFile(f),
    preview: (f) => setViewing(f),
    addFiles: (p) => setAddTo(p),
    editPack: (p) => setRenaming(p),
    deletePack: (p) => setDelPack(p),
    editFile: (pack, file) => setEditing({ pack, file }),
    deleteFile: (pack, file) => setDelFile({ pack, file }),
  };

  const confirmDeletePack = async () => {
    setBusy(true);
    try {
      await api.delete(`/documents/packs/${delPack.id}`);
      toast.success('Pack deleted');
      setDelPack(null); load(true);
    } catch (err) { toast.error(err?.response?.data?.message || 'Could not delete the pack'); }
    finally { setBusy(false); }
  };
  const confirmDeleteFile = async () => {
    setBusy(true);
    try {
      await api.delete(`/documents/${delFile.file.id}`);
      toast.success('File removed from the pack');
      setDelFile(null); load(true);
    } catch (err) { toast.error(err?.response?.data?.message || 'Could not remove the file'); }
    finally { setBusy(false); }
  };

  const catCounts = {};
  packs.forEach(p => { catCounts[p.category] = (catCounts[p.category] || 0) + 1; });
  const presentKeys = DOC_CATEGORIES.map(c => c.key).filter(k => catCounts[k]);
  const tabKeys = DOC_CATEGORIES.map(c => c.key);   // every kind is shown to everyone, even when empty
  useEffect(() => { onCategoryChange?.(cat); }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const visiblePacks = packs.filter(p => p.category === cat);

  // While searching, if the active tab has no match but another kind does, jump to
  // it (Notes preferred). Otherwise the tab stays where the user put it, even if empty.
  const presentSig = presentKeys.join(',');
  useEffect(() => {
    if (loading || !search || !presentKeys.length || presentKeys.includes(cat)) return;
    setCat(presentKeys.includes('notes') ? 'notes' : presentKeys[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, presentSig, search]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
        <input value={search} onChange={e => setSearch(e.target.value)} className="input-field w-full"
          style={{ paddingLeft: '2.6rem', borderRadius: 18 }} placeholder="Search packs and files…" />
      </div>

      {/* Category tabs — students see the kinds that have something; teachers see all five */}
      {tabKeys.length > 0 && <CategoryTabs keys={tabKeys} value={cat} onChange={setCat} counts={catCounts} />}

      {loading ? (
        <div className="space-y-3">{[0, 1].map(i => <div key={i} className="h-28 rounded-3xl animate-pulse" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }} />)}</div>
      ) : visiblePacks.length === 0 ? (
        <div className="text-center rounded-3xl py-14 px-6" style={{ background: 'var(--card-bg)', border: '1px dashed var(--input-border)' }}>
          <div className="w-16 h-16 rounded-2xl mx-auto mb-3 flex items-center justify-center text-white"
            style={{ background: 'linear-gradient(135deg,#f97316,#c2410c)' }}>
            <PackageOpen className="w-8 h-8" />
          </div>
          <h3 className="font-display font-extrabold text-lg" style={{ color: 'var(--text-primary)' }}>
            {search ? 'No packs match your search' : packs.length > 0 ? `No ${categoryMeta(cat).label} yet` : 'Nothing shared in this module yet'}
          </h3>
          <p className="text-sm text-muted mt-1 max-w-md mx-auto">
            {search ? `Nothing matches “${search}”.`
              : packs.length > 0 ? (isTeacher ? `Create a pack to share ${categoryMeta(cat).label} with your students.` : `Your teacher hasn’t shared any ${categoryMeta(cat).label} for this module yet.`)
              : isTeacher ? 'Create a pack to share notes, assessments, marking schemes, model questions or past papers with your students — several files at once.'
              : 'When your teacher shares notes, assessments, marking schemes, model questions or past papers for this module, they will appear here.'}
          </p>
          {isTeacher && !search && onCreate && (
            <button type="button" onClick={onCreate}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 active:scale-95"
              style={{ background: 'linear-gradient(135deg,#f97316,#c2410c)', boxShadow: '0 10px 22px -10px #f97316' }}>
              <Sparkles className="w-4 h-4" /> Create a pack
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePacks.map((p) => (
            <PackCard key={p.id} pack={p} isTeacher={isTeacher} handlers={handlers}
              highlighted={isHighlighted(p)} />
          ))}
        </div>
      )}

      {isTeacher && (
        <>
          <AddFilesModal pack={addTo} onClose={() => setAddTo(null)} onDone={() => { setAddTo(null); load(true); }} />
          <EditPackModal pack={renaming} onClose={() => setRenaming(null)} onDone={() => { setRenaming(null); load(true); }} />
          <EditFileModal pack={editing?.pack} file={editing?.file} onClose={() => setEditing(null)} onDone={() => { setEditing(null); load(true); }} />
          <ConfirmDialog isOpen={!!delPack} onClose={() => setDelPack(null)} onConfirm={confirmDeletePack} loading={busy}
            title="Delete pack" confirmText="Delete pack" variant="danger"
            message={`Delete “${delPack?.name}” and all ${delPack?.file_count || 0} file${delPack?.file_count === 1 ? '' : 's'} in it? Students will lose access. This cannot be undone.`} />
          <ConfirmDialog isOpen={!!delFile} onClose={() => setDelFile(null)} onConfirm={confirmDeleteFile} loading={busy}
            title="Remove file" confirmText="Remove" variant="danger"
            message={`Remove “${delFile?.file?.title}” from “${delFile?.pack?.name}”? This cannot be undone.`} />
        </>
      )}
      {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}