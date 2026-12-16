/* "Need help getting started?" strip shown above each role's dashboard until it is dismissed. */
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, ArrowRight, X } from 'lucide-react';
import { ACCENT_GRAD, INK, MUTED, MM_THEME_CSS, mmCardStyle, tint, ACCENT } from './marksTheme';

const KEY = 'edupla_guide_banner_dismissed';
const DASHBOARDS = ['/student/dashboard', '/teacher/dashboard', '/admin/dashboard'];

export default function GuideBanner() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (hidden || !DASHBOARDS.includes(pathname)) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } };
  return (
    <div className="mm-root rounded-3xl p-3 sm:p-4 mb-4 flex items-center gap-3 sm:gap-4" style={{ ...mmCardStyle, color: INK }}>
      <style>{MM_THEME_CSS}</style>
      <span className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: tint(14), color: ACCENT }}><BookOpen className="w-5 h-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-display font-extrabold text-base leading-snug">{t('userGuide.bannerTitle')}</span>
        <span className="block text-xs sm:text-sm" style={{ color: MUTED }}>{t('userGuide.bannerText')}</span>
      </span>
      <Link to="/user-guide" className="mm-cta flex-shrink-0" style={{ height: 40, fontSize: 13, textDecoration: 'none' }}>
        <span className="hidden sm:inline">{t('userGuide.bannerButton')}</span><ArrowRight className="w-4 h-4" />
      </Link>
      <button type="button" onClick={dismiss} aria-label={t('userGuide.dismiss')} className="mm-icon-btn flex-shrink-0"><X className="w-4 h-4" /></button>
    </div>
  );
}
