/**
 * User Guide — the PDF guides for the signed-in user's role.
 *   student → Student guide · teacher → Teacher guide · school admin → Administrator guide
 *   super admin → Platform guide + Complete handbook, plus the Administrator, Teacher and Student guides.
 * The PDFs live in /public/guides/<role>/ and are described by data/userGuides.json
 * (both are produced by tools/user-guide). The PDFs are written in English.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, FileText, Download, Eye, ExternalLink, Library } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import guides from '../data/userGuides.json';
import { ACCENT, ACCENT_GRAD, INK, MUTED, LINE, MM_THEME_CSS, mmCardStyle, tint, MMSheet } from '../components/common/marksTheme';

const mb = (b) => `${(b / 1e6).toFixed(1)} MB`;
const isNew = (g) => g.built && (Date.now() - new Date(g.built).getTime()) < 60 * 86400000;

function GuideRow({ g, onPreview }) {
  const { t } = useTranslation();
  const topics = (g.chapters || []).slice(0, 5);
  return (
    <li className="mm-ann-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4" style={mmCardStyle}>
      <span className="flex items-start gap-4 min-w-0 lg:flex-1">
        <span className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 text-white" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px #ea580c' }}>
          <FileText className="w-7 h-7" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-extrabold text-lg leading-snug">{g.title}</span>
            {isNew(g) && <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full" style={{ background: 'rgba(245,158,11,0.16)', color: 'var(--mm-warn)' }}>{t('userGuide.new')}</span>}
          </span>
          <span className="block text-sm mt-1" style={{ color: MUTED }}>{g.subtitle}</span>
          <span className="block text-xs mt-1.5 font-mono truncate" style={{ color: MUTED }}>{g.file}</span>
          <span className="flex flex-wrap gap-1.5 mt-2.5">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: MUTED }}>{t('userGuide.pages', { count: g.pages })} · {mb(g.bytes)}</span>
            {topics.map(c => <span key={c} className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background: tint(10), color: 'var(--mm-accent-text)' }}>{c.replace(/^[A-Za-z ]+ — /, '')}</span>)}
            {(g.chapters || []).length > 5 && <span className="text-[11px] font-semibold px-2 py-1" style={{ color: MUTED }}>+{g.chapters.length - 5}</span>}
          </span>
        </span>
      </span>
      <span className="flex gap-2 flex-shrink-0">
        <button type="button" onClick={() => onPreview(g)} className="mm-chip-btn primary" style={{ height: 42, padding: '0 1.1rem', fontSize: 13 }}><Eye className="w-4 h-4" /> {t('userGuide.preview')}</button>
        <a href={g.url} download={g.file} className="mm-chip-btn" style={{ height: 42, padding: '0 1.1rem', fontSize: 13, textDecoration: 'none' }}><Download className="w-4 h-4" /> {t('userGuide.download')}</a>
      </span>
    </li>
  );
}

export default function UserGuide() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(null);

  const sets = user?.is_super_admin
    ? [{ title: t('userGuide.yourGuides'), keys: ['superadmin', 'handbook'] }, { title: t('userGuide.otherGuides'), keys: ['admin', 'teacher', 'student'] }]
    : [{ title: null, keys: [user?.role === 'teacher' ? 'teacher' : user?.role === 'student' ? 'student' : 'admin'] }];

  return (
    <div className="mm-root rounded-[2rem] p-3 sm:p-5" style={{ background: 'var(--mm-page)', color: INK }}>
      <style>{MM_THEME_CSS}</style>
      <header className="flex items-center gap-3 px-1 pt-1 mb-5">
        <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px #ea580c' }}><BookOpen className="w-6 h-6" /></span>
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">{t('userGuide.title')}</h1>
          <p className="text-sm" style={{ color: MUTED }}>{t('userGuide.subtitle')}</p>
        </div>
      </header>

      {sets.map((s, i) => (
        <section key={i} className="mb-6">
          {s.title && <h2 className="font-display font-extrabold text-lg mb-3 px-1 flex items-center gap-2"><Library className="w-5 h-5" style={{ color: ACCENT }} /> {s.title}</h2>}
          {!s.title && <h2 className="font-display font-extrabold text-lg mb-3 px-1">{t('userGuide.materials')}</h2>}
          <ul className="space-y-3">
            {s.keys.filter(k => guides[k]).map(k => <GuideRow key={k} g={guides[k]} onPreview={setOpen} />)}
          </ul>
        </section>
      ))}
      <p className="text-xs px-2 mt-2" style={{ color: MUTED }}>{t('userGuide.englishOnly')}</p>

      {open && (
        <MMSheet title={open.title} subtitle={`${t('userGuide.pages', { count: open.pages })} · ${mb(open.bytes)}`} onClose={() => setOpen(null)} maxWidth="max-w-6xl" icon={FileText}
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <a href={open.url} target="_blank" rel="noreferrer" className="mm-chip-btn" style={{ height: 42, padding: '0 1.1rem', fontSize: 13, textDecoration: 'none' }}><ExternalLink className="w-4 h-4" /> {t('userGuide.openNewTab')}</a>
              <a href={open.url} download={open.file} className="mm-cta" style={{ height: 42, fontSize: 13, textDecoration: 'none' }}><Download className="w-4 h-4" /> {t('userGuide.download')}</a>
            </div>
          )}>
          <iframe title={open.title} src={`${open.url}#view=FitH`} className="w-full rounded-2xl" style={{ height: '70vh', border: `1px solid ${LINE}`, background: '#fff' }} />
          <p className="text-xs mt-2" style={{ color: MUTED }}>{t('userGuide.previewHint')}</p>
        </MMSheet>
      )}
    </div>
  );
}
