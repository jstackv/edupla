/**
 * MMModal — drop-in replacement for the shared <Modal> used by the teacher
 * assessment screens. Same props (isOpen, onClose, title, size, icon, hidden)
 * but rendered in the My Marks look. Legacy content inside it (.card,
 * .btn-primary, .input-field, qm-* fields) is re-themed by the theme layer in
 * marksTheme.jsx, so nothing inside needs rewriting.
 */
import { MMSheet } from './marksTheme';

const WIDTHS = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-3xl', '2xl': 'max-w-5xl', '3xl': 'max-w-6xl', full: 'max-w-[96vw]' };

export default function MMModal({ isOpen = true, onClose, title, subtitle, children, size = 'md', icon, hidden = false, footer }) {
  if (!isOpen) return null;
  return (
    <MMSheet title={title} subtitle={subtitle} onClose={onClose} icon={icon} hidden={hidden} footer={footer} maxWidth={WIDTHS[size] || WIDTHS.md}>
      <div className="pt-1">{children}</div>
    </MMSheet>
  );
}
