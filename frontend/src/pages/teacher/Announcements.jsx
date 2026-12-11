/**
 * Teacher → Announcements. Compose letters for the students of your classes,
 * start from a ready-made template (assessments, marks, reminders, …) and see
 * a live preview exactly as students will read it. EDUPLA My Marks look.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import MMModal from '../../components/common/MMModal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import AnnouncementLetter from '../../components/common/AnnouncementLetter';
import { useAuth } from '../../context/AuthContext';
import {
  Plus, Search, Megaphone, Edit2, Trash2, Eye, X, ChevronDown, Filter, Send, Save,
  ClipboardCheck, BellRing, RotateCcw, Award, BarChart3, PartyPopper, FileText, GraduationCap, BookOpen,
  CalendarClock, BookMarked, Library, Users, ArrowLeftRight, Sparkles, Sun, LogIn,
} from 'lucide-react';
import { ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, MMSkel } from '../../components/common/marksTheme';

const PAGE_SIZE = 10;

// Templates, grouped. Texts live in the locale files: announcementLetter.tpl<Key>, tpl<Key>Title, tpl<Key>Body.
const TEMPLATE_GROUPS = [
  { label: 'tplGroupAssess', items: [
    ['AssessmentPublished', ClipboardCheck], ['AssessmentReminder', BellRing], ['ExtraAttempt', RotateCcw],
    ['MarksPublished', Award], ['Results', BarChart3], ['Congratulations', PartyPopper],
  ] },
  { label: 'tplGroupWork', items: [
    ['Test', FileText], ['Exam', GraduationCap], ['Homework', BookOpen],
    ['Extension', CalendarClock], ['Revision', BookMarked], ['StudyMaterial', Library],
  ] },
  { label: 'tplGroupGeneral', items: [
    ['Meeting', Users], ['ClassChange', ArrowLeftRight], ['Event', Sparkles],
    ['Holiday', Sun], ['SignInReminder', LogIn], ['General', Megaphone],
  ] },
];

function LetterSkeleton() {
  return (
    <div className="rounded-3xl overflow-hidden" style={mmCardStyle} aria-hidden>
      <div style={{ height: 4, background: 'var(--mm-soft2)' }} />
      <div className="p-5 sm:p-8 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><MMSkel className="w-11 h-11" style={{ borderRadius: 16 }} /><div><MMSkel className="h-5 w-24 mb-2" /><MMSkel className="h-3 w-32" /></div></div>
          <div className="flex gap-2"><MMSkel className="w-9 h-9" style={{ borderRadius: 12 }} /><MMSkel className="w-9 h-9" style={{ borderRadius: 12 }} /></div>
        </div>
        <MMSkel className="h-7 w-2/3" />
        <MMSkel className="h-4 w-full" /><MMSkel className="h-4 w-11/12" /><MMSkel className="h-4 w-4/5" />
      </div>
    </div>
  );
}

export default function TeacherAnnouncements() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [announcements, setAnnouncements] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState(searchParams.get('classId') || '');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ title: '', content: '', classId: '' });
  const [pendingTemplate, setPendingTemplate] = useState(null);
  const [flashId, setFlashId] = useState(searchParams.get('highlight') || null);
  const itemRefs = useRef({});

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const params = { search, page, limit: PAGE_SIZE };
      if (filterClass) params.classId = filterClass;
      const res = await api.get('/announcements', { params });
      setAnnouncements(res.data.announcements || []);
      setTotal(res.data.total ?? res.data.announcements?.length ?? 0);
    } catch { toast.error(t('teacherAnnouncements.loadFailed')); }
    finally { setLoading(false); }
  }, [search, page, filterClass]);

  useEffect(() => { fetchAnnouncements(); }, [fetchAnnouncements]);
  useEffect(() => {
    api.get('/classes?limit=100').then(r => setClasses(r.data.classes || [])).catch(() => {});
  }, []);

  /* ── jump to & highlight the announcement a notification pointed to ── */
  useEffect(() => {
    if (!flashId || loading || !announcements.length) return;
    const el = itemRefs.current[flashId];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = setTimeout(() => {
      setFlashId(null);
      const next = new URLSearchParams(searchParams);
      next.delete('highlight');
      setSearchParams(next, { replace: true });
    }, 3500);
    return () => clearTimeout(timer);
  }, [flashId, loading, announcements]);

  const openModal = (a = null) => {
    setEditing(a);
    setPendingTemplate(null);
    setForm(a ? { title: a.title, content: a.content, classId: a.class_id ? String(a.class_id) : '' }
             : { title: '', content: '', classId: '' });
    setModal(true);
  };
  const closeModal = () => { if (!saving) { setModal(false); setPendingTemplate(null); } };

  const fillTemplate = (key) => {
    setForm(f => ({ ...f, title: t(`announcementLetter.tpl${key}Title`), content: t(`announcementLetter.tpl${key}Body`) }));
    setPendingTemplate(null);
  };
  // Fills the form with a ready-made letter. If that would overwrite typed text, ask inside the dialog first.
  const applyTemplate = (key) => {
    if (form.content.trim() || form.title.trim()) setPendingTemplate(key);
    else fillTemplate(key);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/announcements/${editing.id}`, form);
        toast.success(t('teacherAnnouncements.updated'));
      } else {
        await api.post('/announcements', form);
        toast.success(t('teacherAnnouncements.posted'));
      }
      setModal(false);
      fetchAnnouncements();
    } catch (err) { toast.error(err.response?.data?.message || t('teacherAnnouncements.saveFailed')); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.delete(`/announcements/${deleteTarget.id}`);
      toast.success(t('teacherAnnouncements.deleted'));
      setDeleteTarget(null);
      fetchAnnouncements();
    } catch { toast.error(t('teacherAnnouncements.deleteFailed')); }
    finally { setDeleting(false); }
  };

  const filtered = !!(search || filterClass);

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{MM_THEME_CSS}</style>

      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center gap-3 px-1 pt-1 mb-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px #ea580c' }}><Megaphone className="w-5 h-5" /></span>
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">{t('teacherAnnouncements.title')}</h1>
            <p className="text-sm" style={{ color: MUTED }}>{t('teacherAnnouncements.subtitle')}</p>
          </div>
        </div>
        <button type="button" onClick={() => openModal()} className="mm-cta self-start sm:self-auto">
          <Plus className="w-4 h-4" /> {t('teacherAnnouncements.newAnnouncement')}
        </button>
      </header>

      {/* Search + class filter */}
      <div className="rounded-3xl p-3 sm:p-4 mb-4 flex flex-col sm:flex-row gap-3" style={mmCardStyle}>
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder={t('teacherAnnouncements.searchPlaceholder')} aria-label={t('teacherAnnouncements.searchPlaceholder')}
            className="mm-field w-full pl-11 pr-10 h-12 rounded-full text-sm" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }} />
          {search && (
            <button type="button" onClick={() => { setSearch(''); setPage(1); }} aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center" style={{ background: 'var(--mm-soft2)' }}>
              <X className="w-3.5 h-3.5" style={{ color: MUTED }} />
            </button>
          )}
        </div>
        <div className="relative sm:w-60 flex-shrink-0">
          <Filter className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
          <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setPage(1); }} aria-label={t('teacherAnnouncements.allClasses')}
            className="mm-field appearance-none w-full h-12 rounded-full pl-11 pr-10 text-sm font-bold cursor-pointer" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }}>
            <option value="">{t('teacherAnnouncements.allClasses')}</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <ChevronDown className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
        </div>
      </div>

      {/* Announcements */}
      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading"><LetterSkeleton /><LetterSkeleton /></div>
      ) : announcements.length === 0 ? (
        <div className="rounded-3xl py-16 px-6 text-center" style={mmCardStyle}>
          <span className="w-16 h-16 rounded-3xl mx-auto mb-4 flex items-center justify-center" style={{ background: 'rgba(234,88,12,0.10)', color: 'var(--mm-accent-text)' }}>
            <Megaphone className="w-8 h-8" />
          </span>
          <p className="font-display font-extrabold text-lg">{t('teacherAnnouncements.noAnnouncementsYet')}</p>
          <p className="text-sm mt-1 mb-5" style={{ color: MUTED }}>{t('teacherAnnouncements.postToInform')}</p>
          {filtered ? (
            <button type="button" onClick={() => { setSearch(''); setFilterClass(''); setPage(1); }} className="mm-chip-btn"><X className="w-3.5 h-3.5" /> Clear filters</button>
          ) : (
            <button type="button" onClick={() => openModal()} className="mm-cta mx-auto"><Plus className="w-4 h-4" /> {t('teacherAnnouncements.postAnnouncement')}</button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((a, i) => (
            <div key={a.id} ref={el => { itemRefs.current[a.id] = el; }} className="mm-rise" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
              <AnnouncementLetter announcement={a} senderName={a.teacher_name || user?.name}
                flash={flashId === a.id} forceOpen={flashId === a.id}
                actions={(
                  <>
                    <button type="button" onClick={() => openModal(a)} className="mm-icon-btn" title={t('teacherAnnouncements.edit')} aria-label={t('teacherAnnouncements.edit')}>
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(a)} className="mm-icon-btn danger" title={t('teacherAnnouncements.delete')} aria-label={t('teacherAnnouncements.delete')}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )} />
            </div>
          ))}
        </div>
      )}

      {total > PAGE_SIZE && <div className="mt-5"><Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} onPageChange={setPage} /></div>}

      {/* Compose: templates + form on the left, the letter as students will see it on the right */}
      <MMModal isOpen={modal} onClose={closeModal} size="3xl" icon={Megaphone}
        title={editing ? t('teacherAnnouncements.editTitle') : t('teacherAnnouncements.newTitle')}
        footer={(
          <div className="flex justify-end gap-3">
            <button type="button" onClick={closeModal} disabled={saving} className="h-12 px-6 rounded-full text-sm font-extrabold transition hover:brightness-110 disabled:opacity-60"
              style={{ background: 'var(--mm-soft2)', color: INK, border: `1px solid ${LINE}` }}>{t('teacherAnnouncements.cancel')}</button>
            <button type="submit" form="ann-form" disabled={saving} className="mm-cta">
              {saving
                ? <span className="w-4 h-4 rounded-full border-2 mm-spin" style={{ borderColor: '#fff', borderTopColor: 'transparent' }} />
                : (editing ? <Save className="w-4 h-4" /> : <Send className="w-4 h-4" />)}
              {editing ? t('teacherAnnouncements.update') : t('teacherAnnouncements.post')}
            </button>
          </div>
        )}>
        <form id="ann-form" onSubmit={handleSubmit}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-5 min-w-0">
              {!editing && (
                <div>
                  <label className="label">{t('announcementLetter.templates')}</label>
                  <div className="space-y-3">
                    {TEMPLATE_GROUPS.map(g => (
                      <div key={g.label}>
                        <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] mb-1.5" style={{ color: MUTED }}>{t(`announcementLetter.${g.label}`)}</p>
                        <div className="flex flex-wrap gap-2">
                          {g.items.map(([key, Icon]) => (
                            <button key={key} type="button" onClick={() => applyTemplate(key)} className="mm-chip-btn">
                              <Icon className="w-3.5 h-3.5" /> {t(`announcementLetter.tpl${key}`)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {pendingTemplate && (
                    <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl p-3" style={{ background: 'rgba(234,88,12,0.08)', border: '1px solid rgba(234,88,12,0.35)' }}>
                      <p className="text-sm font-semibold flex-1 min-w-[12rem]">{t('announcementLetter.replaceInline')}</p>
                      <button type="button" onClick={() => fillTemplate(pendingTemplate)} className="mm-chip-btn" style={{ background: 'rgba(234,88,12,0.14)', borderColor: 'rgba(234,88,12,0.55)', color: 'var(--mm-accent-text)' }}>{t('announcementLetter.replaceYes')}</button>
                      <button type="button" onClick={() => setPendingTemplate(null)} className="mm-chip-btn">{t('announcementLetter.replaceNo')}</button>
                    </div>
                  )}
                </div>
              )}
              <div>
                <label className="label">{t('teacherAnnouncements.titleLabel')}</label>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  className="input-field" placeholder={t('teacherAnnouncements.titlePlaceholder')} required />
              </div>
              <div>
                <label className="label">{t('teacherAnnouncements.contentLabel')}</label>
                <textarea value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  className="input-field resize-y" rows={13} style={{ lineHeight: 1.6, borderRadius: 20 }}
                  placeholder={t('announcementLetter.contentPlaceholderLetter')} required />
              </div>
              <div>
                <label className="label">{t('teacherAnnouncements.targetClass')}</label>
                <select value={form.classId} onChange={e => setForm(f => ({ ...f, classId: e.target.value }))} className="input-field">
                  <option value="">{t('teacherAnnouncements.allMyClasses')}</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <p className="text-xs mt-1.5" style={{ color: MUTED }}>{t('teacherAnnouncements.leaveBlankNote')}</p>
              </div>
            </div>

            <div className="min-w-0">
              <label className="label flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" /> {t('announcementLetter.livePreview')}</label>
              <div className="lg:max-h-[64vh] overflow-y-auto rounded-3xl lg:sticky lg:top-0">
                <AnnouncementLetter collapsible={false} senderName={user?.name}
                  announcement={{
                    id: editing?.id, title: form.title || t('teacherAnnouncements.titlePlaceholder'), content: form.content,
                    class_name: classes.find(c => String(c.id) === String(form.classId))?.name,
                    teacher_name: user?.name, created_at: editing?.created_at,
                  }} />
              </div>
            </div>
          </div>
        </form>
      </MMModal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={t('teacherAnnouncements.deleteTitle')}
        message={t('teacherAnnouncements.deleteMessage', { title: deleteTarget?.title })}
        confirmText={t('teacherAnnouncements.deleteConfirm')}
        variant="danger"
      />
    </div>
  );
}
