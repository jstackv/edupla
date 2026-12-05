import { FileText, ClipboardCheck } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   MaterialTabs — the two-sided switch used by the teacher Resource Library
   and the student Study Material pages:

     • Notes                → ordinary study notes            (category "note")
     • Assessment Hub       → assessment PACKS: assessments given to students,
                              marking schemes / answers,
                              model questions…               (category "assessment")

   Keeping them on separate sides lets students find notes and assessment
   content without wading through each other.
══════════════════════════════════════════════════════════════════════ */

export const MATERIAL_TABS = [
  { key: 'note',       label: 'Notes',               Icon: FileText },
  { key: 'assessment', label: 'Assessment Hub', Icon: ClipboardCheck },
];

export const categoryLabel = (key) => (key === 'assessment' ? 'Assessment Hub' : 'Notes');

export default function MaterialTabs({ value, onChange, counts = {}, accent = '#ea580c' }) {
  return (
    <div role="tablist" aria-label="Material type"
      className="inline-flex w-full sm:w-auto p-1 rounded-2xl gap-1"
      style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
      {MATERIAL_TABS.map(({ key, label, Icon }) => {
        const active = value === key;
        const n = counts[key];
        return (
          <button key={key} type="button" role="tab" aria-selected={active}
            onClick={() => onChange(key)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all active:scale-95"
            style={active
              ? { background: accent, color: '#fff', boxShadow: `0 8px 18px -8px ${accent}` }
              : { background: 'transparent', color: 'var(--text-secondary)' }}>
            <Icon className="w-4 h-4" />
            <span>{label}</span>
            {n !== undefined && (
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full"
                style={active
                  ? { background: 'rgba(255,255,255,0.22)', color: '#fff' }
                  : { background: 'var(--card-border)', color: 'var(--text-secondary)' }}>
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
