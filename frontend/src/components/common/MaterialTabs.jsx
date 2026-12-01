import { FileText, ClipboardCheck } from 'lucide-react';

export const CATEGORIES = [
  { key: 'note', label: 'Notes', icon: FileText },
  { key: 'assessment', label: 'Assessment material', icon: ClipboardCheck },
];

export const categoryLabel = (key) =>
  (CATEGORIES.find(c => c.key === key) || CATEGORIES[0]).label;

export default function MaterialTabs({ value, onChange, counts = {}, accent = '#ea580c' }) {
  return (
    <div style={{
      display: 'inline-flex', gap: 6, padding: 5, borderRadius: 16,
      background: 'var(--card-bg)', border: '1px solid var(--card-border)',
    }}>
      {CATEGORIES.map(({ key, label, icon: Icon }) => {
        const active = value === key;
        return (
          <button key={key} type="button" onClick={() => onChange(key)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '9px 16px',
              borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: 'pointer',
              border: 'none', transition: 'all .15s',
              background: active ? accent : 'transparent',
              color: active ? '#fff' : 'var(--text-secondary)',
            }}>
            <Icon style={{ width: 15, height: 15 }} />
            {label}
            <span style={{
              minWidth: 20, padding: '1px 7px', borderRadius: 999, fontSize: 11,
              background: active ? 'rgba(255,255,255,0.25)' : 'rgba(128,128,128,0.15)',
            }}>
              {counts[key] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}