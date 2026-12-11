/**
 * AnnouncementLetter — an announcement shown as a clean, formal letter in
 * EDUPLA's own look (the same cards and orange accent as My Marks).
 *
 *   ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬ (orange bar)
 *   [📣] EDUPLA                              December 2, 2026
 *        CLASS ANNOUNCEMENT                  Ref. EDU/ANN/2281D4
 *
 *   Python Modal Questions Uploaded
 *   (To: Students of L5 SOD)  (From: Name, Teacher)
 *   ─────────────────────────────────────────────
 *   Dear Students, …paragraphs · numbered headings · steps · facts cards · notice…
 *   Kind regards, NAME
 *
 * The letter text is parsed by utils/letterParser (no HTML is ever injected).
 * Used by the student feed, the teacher list (which passes `actions`) and the
 * live preview while composing.
 */
import { useMemo, useRef, useState, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone, CalendarDays, Users, User, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { parseLetter } from '../../utils/letterParser';
import { ACCENT, ACCENT_GRAD, INK, MUTED, LINE, mmCardStyle } from './marksTheme';

const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";
const COLLAPSED_PX = 520;

const body = { fontFamily: FONT, fontSize: 15, lineHeight: 1.75, color: INK };

// Emoji are for chat, not for a formal letter.
const clean = (s) => String(s || '').replace(/\p{Extended_Pictographic}[\uFE0F\u200D]*/gu, '').replace(/[ \t]{2,}/g, ' ').trim();

const formatDate = (d, lang) => {
  const date = d ? new Date(d) : new Date();
  const opts = { day: 'numeric', month: 'long', year: 'numeric' };
  try { return date.toLocaleDateString(lang === 'rw' ? 'en-GB' : lang, opts); }
  catch { return date.toLocaleDateString('en-GB', opts); }
};

const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

const Heading = ({ n, children }) => (
  <h4 className="flex items-center gap-2.5 font-display font-extrabold" style={{ ...body, fontSize: 16, marginBottom: 4 }}>
    {n ? (
      <span className="w-6 h-6 rounded-lg flex items-center justify-center text-[12px] text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}>{n}</span>
    ) : null}
    {clean(children)}
  </h4>
);

function Items({ items, ordered }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className={`${ordered ? 'list-decimal' : 'list-disc'} pl-7 space-y-1 marker:text-orange-600 marker:font-bold`} style={body}>
      {items.map((it, i) => <li key={i} className="pl-1">{clean(it)}</li>)}
    </Tag>
  );
}

function Block({ b, n }) {
  switch (b.type) {
    case 'paragraph':
      return <p style={body}>{clean(b.text)}</p>;

    case 'labelled':
      return <p style={body}><strong>{clean(b.label)}:</strong> {clean(b.text)}</p>;

    case 'section':
      return (
        <div>
          <Heading n={n}>{b.heading}</Heading>
          {b.items ? <Items items={b.items} ordered={b.ordered} />
            : b.text ? <p style={body}>{clean(b.text)}</p> : null}
        </div>
      );

    case 'steps':
      return (
        <div>
          <Heading n={n}>{b.heading}</Heading>
          <Items items={b.items} ordered />
        </div>
      );

    case 'list':
      return <Items items={b.items} ordered={b.ordered} />;

    case 'warning':
      return (
        <div className="flex items-start gap-3 rounded-2xl p-3.5" style={{ background: 'rgba(234,88,12,0.08)', border: '1px solid rgba(234,88,12,0.28)' }}>
          <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(234,88,12,0.16)', color: ACCENT }}>
            <AlertTriangle className="w-4 h-4" />
          </span>
          <p style={{ ...body, fontSize: 14.5 }}>
            {b.heading && <strong style={{ color: 'var(--mm-accent-text)' }}>{clean(b.heading)}: </strong>}{clean(b.text)}
          </p>
        </div>
      );

    default:
      return null;
  }
}

/* Consecutive facts (deadline, date, venue…) become a small grid of cards. */
function Facts({ facts }) {
  return (
    <dl className="grid gap-2 sm:grid-cols-2">
      {facts.map((f, i) => (
        <div key={i} className="rounded-2xl px-4 py-3 min-w-0" style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}` }}>
          <dt className="text-[10.5px] font-extrabold uppercase tracking-[0.12em]" style={{ color: MUTED }}>{clean(f.label)}</dt>
          <dd className="font-bold break-words mt-0.5" style={{ ...body, fontSize: 15, lineHeight: 1.5 }}>{clean(f.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chip({ icon: Icon, label, children }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] px-3.5 py-1.5 rounded-full max-w-full"
      style={{ background: 'var(--mm-soft)', border: `1px solid ${LINE}`, color: INK, fontFamily: FONT }}>
      <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: ACCENT }} />
      <span className="font-extrabold flex-shrink-0">{label}</span>
      <span className="truncate" style={{ color: MUTED }}>{children}</span>
    </span>
  );
}

export default function AnnouncementLetter({ announcement: a, senderName, actions, flash = false, forceOpen = false, collapsible = true }) {
  const { t, i18n } = useTranslation();
  const parsed = useMemo(() => parseLetter(a.content), [a.content]);
  const bodyRef = useRef(null);
  const [tall, setTall] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!collapsible || !bodyRef.current) return;
    setTall(bodyRef.current.scrollHeight > COLLAPSED_PX + 80);
  }, [a.content, collapsible]);

  const expanded = !collapsible || open || forceOpen || !tall;
  const sender = senderName || a.teacher_name || '';
  const recipient = a.class_name ? t('announcementLetter.classStudents', { name: a.class_name }) : t('announcementLetter.allStudents');
  const subject = clean(a.title) || a.title;
  const ref = `EDU/ANN/${String(a.id || a._id || 'DRAFT').slice(-6).toUpperCase()}`;
  const fromText = sender ? `${sender}, ${t('announcementLetter.teacher')}` : t('announcementLetter.teacher');

  // Group consecutive facts; number the headed parts when there are at least two.
  const groups = [];
  parsed.blocks.forEach(b => {
    const prev = groups[groups.length - 1];
    if (b.type === 'fact') { if (prev && prev.facts) prev.facts.push(b); else groups.push({ facts: [b] }); }
    else groups.push({ block: b });
  });
  const headed = (b) => b && (b.type === 'steps' || (b.type === 'section' && b.heading));
  const numbered = parsed.blocks.filter(headed).length >= 2;
  let counter = 0;

  return (
    <article className="mm-ann-card rounded-3xl overflow-hidden relative"
      style={{
        ...mmCardStyle,
        boxShadow: flash ? '0 0 0 3px rgba(234,88,12,0.55), 0 18px 44px rgba(234,88,12,0.3)' : mmCardStyle.boxShadow,
        transition: 'box-shadow .4s ease',
      }}>
      <div style={{ height: 4, background: ACCENT_GRAD }} />

      {/* Letterhead */}
      <header className="px-5 sm:px-8 pt-5 flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: ACCENT_GRAD, boxShadow: '0 12px 24px -14px #ea580c' }}>
            <Megaphone className="w-5 h-5" />
          </span>
          <div>
            <p className="font-display font-extrabold text-xl leading-none tracking-tight" style={{ color: INK }}>
              EDU<span style={{ color: ACCENT }}>PLA</span>
            </p>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] mt-1.5" style={{ color: MUTED }}>
              {a.class_name ? t('announcementLetter.classAnnouncement') : t('announcementLetter.generalAnnouncement')}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ fontFamily: FONT, color: INK }}>
            <CalendarDays className="w-4 h-4" style={{ color: ACCENT }} /> {formatDate(a.created_at, i18n.language)}
          </p>
          <p className="text-[11px] mt-0.5 tracking-wide" style={{ color: MUTED }}>{t('announcementLetter.ref')} {ref}</p>
          {actions && <div className="mt-2 flex sm:justify-end gap-2">{actions}</div>}
        </div>
      </header>

      {/* Subject + recipients */}
      <div className="px-5 sm:px-8 pt-5">
        <h3 className="font-display font-extrabold text-xl sm:text-2xl leading-snug break-words" style={{ color: INK }}>{subject}</h3>
        <div className="flex flex-wrap gap-2 mt-3">
          <Chip icon={Users} label={`${t('announcementLetter.to')}:`}>{recipient}</Chip>
          <Chip icon={User} label={`${t('announcementLetter.from')}:`}>{fromText}</Chip>
        </div>
      </div>
      <div className="mx-5 sm:mx-8 mt-5" style={{ height: 1, background: LINE }} />

      {/* Body */}
      <div className="relative">
        <div ref={bodyRef} className="px-5 sm:px-8 pt-6 pb-7 space-y-4"
          style={!expanded ? { maxHeight: COLLAPSED_PX, overflow: 'hidden' } : undefined}>
          <p style={body}>{parsed.salutation || t('announcementLetter.dearFallback')}</p>

          {groups.map((g, i) => (
            <div key={i}>
              {g.facts ? <Facts facts={g.facts} /> : <Block b={g.block} n={numbered && headed(g.block) ? ++counter : null} />}
            </div>
          ))}

          {parsed.closing && <p style={body}>{clean(parsed.closing)}</p>}

          <div className="pt-2">
            {!parsed.hasSignoff && <p style={body}>{t('announcementLetter.kindRegards')}</p>}
            <p className="mt-5 font-display font-extrabold" style={{ ...body, fontSize: 16 }}>{sender || t('announcementLetter.teacher')}</p>
            <p className="text-[12px]" style={{ fontFamily: FONT, color: MUTED }}>
              {t('announcementLetter.teacher')}{a.class_name ? `, ${a.class_name}` : ''}
            </p>
          </div>
        </div>
        {!expanded && (
          <div className="absolute inset-x-0 bottom-0 h-32 flex items-end justify-center pb-4 pointer-events-none"
            style={{ background: 'linear-gradient(to top, var(--mm-card-b) 35%, transparent)' }}>
            <button type="button" onClick={() => setOpen(true)} className="mm-chip-btn pointer-events-auto"
              style={{ borderColor: 'rgba(234,88,12,0.55)', color: 'var(--mm-accent-text)', background: 'var(--mm-card-b)' }}>
              {t('announcementLetter.readFull')} <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3 flex-wrap" style={{ borderTop: `1px solid ${LINE}`, background: 'var(--mm-soft)' }}>
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white flex-shrink-0" style={{ background: ACCENT_GRAD }}>{initials(sender)}</span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold truncate" style={{ color: INK }}>{sender || t('announcementLetter.teacher')}</span>
            <span className="block text-[11px]" style={{ color: MUTED }}>{t('announcementLetter.sentVia')}</span>
          </span>
        </span>
        {tall && collapsible && open && !forceOpen
          ? <button type="button" onClick={() => setOpen(false)} className="mm-chip-btn">{t('announcementLetter.showLess')} <ChevronUp className="w-3.5 h-3.5" /></button>
          : <span className="text-[11px] font-bold" style={{ color: MUTED }}>{recipient}</span>}
      </footer>
    </article>
  );
}
