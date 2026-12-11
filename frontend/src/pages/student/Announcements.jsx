/**
 * Student → Announcements. Letters from the teachers of the student's classes,
 * in EDUPLA's My Marks look: page card, orange accents, search + class filter,
 * letter-shaped loading skeletons and a friendly empty state.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Pagination from '../../components/common/Pagination';
import AnnouncementLetter from '../../components/common/AnnouncementLetter';
import { Search, Megaphone, X, ChevronDown, Filter } from 'lucide-react';
import { ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, MMSkel } from '../../components/common/marksTheme';

const PAGE_SIZE = 10;

function LetterSkeleton() {
  return (
    <div className="rounded-3xl overflow-hidden" style={mmCardStyle} aria-hidden>
      <div style={{ height: 4, background: 'var(--mm-soft2)' }} />
      <div className="p-5 sm:p-8 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><MMSkel className="w-11 h-11" style={{ borderRadius: 16 }} /><div><MMSkel className="h-5 w-24 mb-2" /><MMSkel className="h-3 w-32" /></div></div>
          <MMSkel className="h-4 w-28" />
        </div>
        <MMSkel className="h-7 w-2/3" />
        <div className="flex gap-2"><MMSkel className="h-8 w-44" style={{ borderRadius: 99 }} /><MMSkel className="h-8 w-52" style={{ borderRadius: 99 }} /></div>
        <MMSkel className="h-4 w-full" /><MMSkel className="h-4 w-11/12" /><MMSkel className="h-4 w-4/5" />
      </div>
    </div>
  );
}

export default function StudentAnnouncements() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [announcements, setAnnouncements] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState(searchParams.get('classId') || '');
  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState([]);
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
    } catch { toast.error(t('announcementsPage.loadFailed')); }
    finally { setLoading(false); }
  }, [search, page, filterClass]);

  useEffect(() => { fetchAnnouncements(); }, [fetchAnnouncements]);
  useEffect(() => {
    api.get('/classes/my').then(r => setClasses(r.data.classes || [])).catch(() => {});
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

  const filtered = !!(search || filterClass);

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{MM_THEME_CSS}</style>

      {/* Header */}
      <header className="flex items-center gap-3 px-1 pt-1 mb-4">
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px #ea580c' }}><Megaphone className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">{t('announcementsPage.title')}</h1>
          <p className="text-sm" style={{ color: MUTED }}>{t('announcementsPage.subtitle')}</p>
        </div>
        {!loading && total > 0 && (
          <span className="hidden sm:inline-flex items-center text-xs font-extrabold px-3.5 py-2 rounded-full flex-shrink-0"
            style={{ color: 'var(--mm-accent-text)', background: 'rgba(234,88,12,0.10)', border: '1px solid rgba(234,88,12,0.25)' }}>{total}</span>
        )}
      </header>

      {/* Search + class filter */}
      <div className="rounded-3xl p-3 sm:p-4 mb-4 flex flex-col sm:flex-row gap-3" style={mmCardStyle}>
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MUTED }} />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder={t('announcementsPage.searchPlaceholder')} aria-label={t('announcementsPage.searchPlaceholder')}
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
          <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setPage(1); }} aria-label={t('announcementsPage.allClasses')}
            className="mm-field appearance-none w-full h-12 rounded-full pl-11 pr-10 text-sm font-bold cursor-pointer" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK }}>
            <option value="">{t('announcementsPage.allClasses')}</option>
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
          <p className="font-display font-extrabold text-lg">{t('announcementsPage.noAnnouncements')}</p>
          <p className="text-sm mt-1 max-w-md mx-auto" style={{ color: MUTED }}>{t('announcementsPage.noAnnouncementsDesc')}</p>
          {filtered && (
            <button type="button" onClick={() => { setSearch(''); setFilterClass(''); setPage(1); }} className="mm-chip-btn mt-5">
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((a, i) => (
            <div key={a.id} ref={el => { itemRefs.current[a.id] = el; }} className="mm-rise" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
              <AnnouncementLetter announcement={a} flash={flashId === a.id} forceOpen={flashId === a.id} />
            </div>
          ))}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="mt-5"><Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} onPageChange={setPage} /></div>
      )}
    </div>
  );
}
