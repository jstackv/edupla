import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Pagination from '../../components/common/Pagination';
import FileViewer, { downloadFile } from '../../components/common/FileViewer';
import Modal from '../../components/common/Modal';
import MaterialTabs from '../../components/common/MaterialTabs';
import AssessmentPacks from '../../components/common/AssessmentPacks';
import { Hero, HeroButton, StatTile, SelectCard, SectionLabel, EmptyPanel, Loader, brandWith, workspaceStyle } from '../../components/common/WorkspaceUI';
import {
  Search, FileText, Download, Eye, BookOpen, ChevronRight,
  ArrowLeft, Inbox, X, Grid3X3, List, Filter, Clock,
  SortAsc, SortDesc, Layers, Tag, User, FolderOpen,
  Sparkles, GraduationCap, Award, Check, History, ClipboardCheck,
} from 'lucide-react';

/* ── Helpers ── */
function formatSize(bytes) {
  if (!bytes) return '—';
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
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/* ── File type config ── */
const FILE_TYPE_CONFIG = {
  pdf:  { bg: '#fee2e2', text: '#dc2626', darkBg: 'rgba(220,38,38,0.18)',  label: 'PDF',  icon: '📄' },
  doc:  { bg: '#dbeafe', text: '#2563eb', darkBg: 'rgba(37,99,235,0.18)',  label: 'DOC',  icon: '📝' },
  docx: { bg: '#dbeafe', text: '#2563eb', darkBg: 'rgba(37,99,235,0.18)',  label: 'DOCX', icon: '📝' },
  xls:  { bg: '#d1fae5', text: '#059669', darkBg: 'rgba(5,150,105,0.18)', label: 'XLS',  icon: '📊' },
  xlsx: { bg: '#d1fae5', text: '#059669', darkBg: 'rgba(5,150,105,0.18)', label: 'XLSX', icon: '📊' },
  ppt:  { bg: '#fdba74', text: '#9a3412', darkBg: 'rgba(154, 52, 18,0.18)', label: 'PPT',  icon: '📽' },
  pptx: { bg: '#fdba74', text: '#9a3412', darkBg: 'rgba(154, 52, 18,0.18)', label: 'PPTX', icon: '📽' },
  png:  { bg: '#fce7f3', text: '#db2777', darkBg: 'rgba(219,39,119,0.18)',label: 'IMG',  icon: '🖼' },
  jpg:  { bg: '#fce7f3', text: '#db2777', darkBg: 'rgba(219,39,119,0.18)',label: 'IMG',  icon: '🖼' },
  jpeg: { bg: '#fce7f3', text: '#db2777', darkBg: 'rgba(219,39,119,0.18)',label: 'IMG',  icon: '🖼' },
  txt:  { bg: '#f1f5f9', text: '#475569', darkBg: 'rgba(71,85,105,0.18)', label: 'TXT',  icon: '📃' },
  mp4:  { bg: '#fdba74', text: '#9a3412', darkBg: 'rgba(154, 52, 18,0.18)',label: 'VID',  icon: '🎬' },
  mp3:  { bg: '#cffafe', text: '#0891b2', darkBg: 'rgba(8,145,178,0.18)', label: 'AUD',  icon: '🎵' },
};
function getFileConfig(name) {
  const ext = (name || '').split('.').pop().toLowerCase();
  return FILE_TYPE_CONFIG[ext] || { bg: '#f1f5f9', text: '#475569', darkBg: 'rgba(71,85,105,0.18)', label: ext.toUpperCase().slice(0, 4) || 'FILE', icon: '📁' };
}

/* ── Module color palette ── */
const MOD_COLORS = [
  { accent: '#c2410c', light: 'rgba(194, 65, 12,0.1)',  label: '#c2410c' },
  { accent: '#10b981', light: 'rgba(16,185,129,0.1)',  label: '#10b981' },
  { accent: '#f59e0b', light: 'rgba(245,158,11,0.1)',  label: '#f59e0b' },
  { accent: '#ef4444', light: 'rgba(239,68,68,0.1)',   label: '#ef4444' },
  { accent: '#c2410c', light: 'rgba(194, 65, 12,0.1)',  label: '#c2410c' },
  { accent: '#06b6d4', light: 'rgba(6,182,212,0.1)',   label: '#06b6d4' },
  { accent: '#c2410c', light: 'rgba(194, 65, 12,0.1)',  label: '#c2410c' },
  { accent: '#ec4899', light: 'rgba(236,72,153,0.1)',  label: '#ec4899' },
];
const modColor = (i) => MOD_COLORS[i % MOD_COLORS.length];

/* ── File icon badge ── */
function FileBadge({ name, size = 48 }) {
  const cfg = getFileConfig(name);
  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.25,
      background: cfg.bg, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      gap: 1,
    }}>
      <span style={{ fontSize: size * 0.28, lineHeight: 1 }}>{cfg.icon}</span>
      <span style={{ fontSize: size * 0.18, fontWeight: 800, color: cfg.text, letterSpacing: '0.02em' }}>{cfg.label}</span>
    </div>
  );
}

/* ── Document card — list view ── */
function DocListCard({ doc, onPreview, onDownload, isNew, index, cardRef, highlighted }) {
  const [hov, setHov] = useState(false);
  const cfg = getFileConfig(doc.original_name);
  return (
    <div ref={cardRef} style={{
      display: 'flex', alignItems: 'center', gap: 14,
      padding: '14px 16px', borderRadius: 16,
      background: hov ? 'var(--card-border)' : 'transparent',
      border: `1px solid ${hov ? cfg.text + '30' : 'var(--card-border)'}`,
      transition: 'all 0.2s ease, box-shadow 0.4s ease',
      transform: hov ? 'translateX(3px)' : 'translateX(0)',
      animation: `fadeSlide 0.35s ease ${index * 0.05}s both`,
      boxShadow: highlighted ? `0 0 0 2px ${cfg.text}, 0 8px 24px ${cfg.text}33` : undefined,
    }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}>
      <FileBadge name={doc.original_name} size={46} />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
          <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {doc.title}
          </p>
          {isNew && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: '#fef3c7', color: '#92400e', flexShrink: 0 }}>
              NEW
            </span>
          )}
        </div>
        <p style={{ fontSize: 11, color: 'var(--text-secondary)', opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {doc.original_name}
        </p>
        {doc.description && (
          <p style={{ fontSize: 11, color: 'var(--text-secondary)', opacity: 0.6, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {doc.description}
          </p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
          {doc.file_size && <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.6 }}>{formatSize(doc.file_size)}</span>}
          {doc.created_at && (
            <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.55, display: 'flex', alignItems: 'center', gap: 3 }}>
              <Clock style={{ width: 10, height: 10 }} /> {timeAgo(doc.created_at)}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
        <button onClick={() => onPreview(doc)} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 13px',
          borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer',
          background: 'var(--card-border)', color: 'var(--text-primary)',
          border: '1px solid var(--card-border)', transition: 'all 0.15s',
        }}
          onMouseEnter={e => { e.currentTarget.style.background = cfg.bg; e.currentTarget.style.color = cfg.text; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--card-border)'; e.currentTarget.style.color = 'var(--text-primary)'; }}>
          <Eye style={{ width: 13, height: 13 }} /> Preview
        </button>
        <button onClick={() => onDownload(doc)} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 13px',
          borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer',
          background: cfg.text, color: '#fff', border: 'none',
          transition: 'opacity 0.15s', opacity: hov ? 1 : 0.85,
        }}>
          <Download style={{ width: 13, height: 13 }} /> Download
        </button>
      </div>
    </div>
  );
}

/* ── Document card — grid view ── */
function DocGridCard({ doc, onPreview, onDownload, isNew, index, cardRef, highlighted }) {
  const [hov, setHov] = useState(false);
  const cfg = getFileConfig(doc.original_name);
  return (
    <div ref={cardRef} style={{
      borderRadius: 18, overflow: 'hidden',
      border: `1px solid ${hov ? cfg.text + '40' : 'var(--card-border)'}`,
      background: 'var(--card-bg)',
      transform: hov ? 'translateY(-4px)' : 'translateY(0)',
      boxShadow: highlighted ? `0 0 0 2px ${cfg.text}, 0 12px 32px ${cfg.text}33` : (hov ? `0 12px 32px ${cfg.text}22` : '0 2px 6px rgba(0,0,0,0.04)'),
      transition: 'all 0.22s cubic-bezier(0.34,1.56,0.64,1), box-shadow 0.4s ease',
      animation: `fadeSlide 0.35s ease ${index * 0.05}s both`,
      display: 'flex', flexDirection: 'column',
    }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}>

      {/* top colored band */}
      <div style={{ height: 6, background: cfg.text, opacity: 0.7 }} />

      <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <FileBadge name={doc.original_name} size={44} />
          {isNew && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: '#fef3c7', color: '#92400e', flexShrink: 0 }}>
              NEW
            </span>
          )}
        </div>

        <div style={{ flex: 1 }}>
          <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.35, marginBottom: 3 }}>
            {doc.title}
          </p>
          {doc.description && (
            <p style={{ fontSize: 11, color: 'var(--text-secondary)', opacity: 0.7, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
              {doc.description}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {doc.file_size && <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.6 }}>{formatSize(doc.file_size)}</span>}
          {doc.created_at && (
            <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.55, display: 'flex', alignItems: 'center', gap: 3 }}>
              <Clock style={{ width: 9, height: 9 }} /> {timeAgo(doc.created_at)}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <button onClick={() => onPreview(doc)} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            padding: '8px', borderRadius: 10, fontSize: 11, fontWeight: 600, cursor: 'pointer',
            background: cfg.bg, color: cfg.text, border: 'none', transition: 'opacity 0.15s',
          }}>
            <Eye style={{ width: 12, height: 12 }} /> Preview
          </button>
          <button onClick={() => onDownload(doc)} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            padding: '8px', borderRadius: 10, fontSize: 11, fontWeight: 600, cursor: 'pointer',
            background: cfg.text, color: '#fff', border: 'none', transition: 'opacity 0.15s',
          }}>
            <Download style={{ width: 12, height: 12 }} /> Save
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Module card ── */
function ModuleCard({ mod, index, docCount, onClick }) {
  const [hov, setHov] = useState(false);
  const col = modColor(index);
  const abbr = (mod.code || mod.name || '').slice(0, 3).toUpperCase();
  return (
    <button onClick={onClick} style={{
      width: '100%', display: 'flex', alignItems: 'center', gap: 14,
      padding: '16px 18px', borderRadius: 18, textAlign: 'left', cursor: 'pointer',
      background: 'var(--card-bg)',
      border: `1.5px solid ${hov ? col.accent + '60' : 'var(--card-border)'}`,
      transform: hov ? 'translateY(-2px)' : 'translateY(0)',
      boxShadow: hov ? `0 8px 24px ${col.accent}22` : '0 1px 4px rgba(0,0,0,0.04)',
      transition: 'all 0.22s cubic-bezier(0.34,1.56,0.64,1)',
      animation: `fadeSlide 0.35s ease ${index * 0.06}s both`,
      position: 'relative', overflow: 'hidden',
    }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}>

      {/* shimmer bar */}
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: col.accent, borderRadius: '18px 0 0 18px', opacity: hov ? 1 : 0.4, transition: 'opacity 0.2s' }} />

      {/* icon */}
      <div style={{
        width: 48, height: 48, borderRadius: 14, background: col.light,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        border: `1px solid ${col.accent}30`,
        transition: 'transform 0.2s',
        transform: hov ? 'rotate(-3deg) scale(1.05)' : 'none',
      }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: col.accent }}>{abbr}</span>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {mod.code && (
          <p style={{ fontSize: 10, fontWeight: 800, color: col.accent, letterSpacing: '0.08em', marginBottom: 2 }}>{mod.code}</p>
        )}
        <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {mod.name}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
          {mod.teacher_id?.name && (
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4, opacity: 0.75 }}>
              <User style={{ width: 10, height: 10 }} /> {mod.teacher_id.name}
            </span>
          )}
          {mod.category && (
            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 8, background: col.light, color: col.accent }}>
              {mod.category}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
        {docCount !== undefined && (
          <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 10, background: col.light, color: col.accent }}>
            {docCount} {docCount === 1 ? 'note' : 'notes'}
          </span>
        )}
        <ChevronRight style={{ width: 16, height: 16, color: hov ? col.accent : 'var(--text-secondary)', transition: 'all 0.2s', transform: hov ? 'translateX(2px)' : '' }} />
      </div>
    </button>
  );
}

/* ── Search bar ── */
function SearchBar({ value, onChange, placeholder }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <Search style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: focused ? '#c2410c' : 'var(--text-secondary)', opacity: 0.6, transition: 'color 0.2s' }} />
      <input value={value} onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        placeholder={placeholder}
        style={{
          width: '100%', paddingLeft: 42, paddingRight: value ? 40 : 16,
          paddingTop: 11, paddingBottom: 11,
          borderRadius: 14, fontSize: 13, outline: 'none',
          background: 'var(--card-bg)',
          border: `1.5px solid ${focused ? '#c2410c' : 'var(--card-border)'}`,
          color: 'var(--text-primary)',
          boxShadow: focused ? '0 0 0 3px rgba(194, 65, 12,0.12)' : 'none',
          transition: 'border-color 0.2s, box-shadow 0.2s',
        }} />
      {value && (
        <button onClick={() => onChange('')} style={{
          position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
          background: 'none', border: 'none', cursor: 'pointer', padding: 2,
          color: 'var(--text-secondary)', opacity: 0.5,
        }}>
          <X style={{ width: 14, height: 14 }} />
        </button>
      )}
    </div>
  );
}

/* ── Stats bar ── */
function StatsBar({ docs }) {
  const types = {};
  docs.forEach(d => {
    const ext = (d.original_name || '').split('.').pop().toLowerCase();
    types[ext] = (types[ext] || 0) + 1;
  });
  const top = Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
        {docs.length} file{docs.length !== 1 ? 's' : ''}
      </span>
      {top.map(([ext, count]) => {
        const cfg = getFileConfig(`file.${ext}`);
        return (
          <span key={ext} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 8, background: cfg.bg, color: cfg.text, fontWeight: 700 }}>
            {count} {cfg.label}
          </span>
        );
      })}
    </div>
  );
}

/* ── Empty state ── */
function EmptyState({ icon: Icon, title, subtitle, color = '#c2410c' }) {
  return (
    <div style={{ textAlign: 'center', padding: '56px 0' }}>
      <div style={{ width: 64, height: 64, borderRadius: 20, background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
        <Icon style={{ width: 28, height: 28, color, opacity: 0.6 }} />
      </div>
      <p style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', marginBottom: 6 }}>{title}</p>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', opacity: 0.7, maxWidth: 280, margin: '0 auto' }}>{subtitle}</p>
    </div>
  );
}

/* ── Spinner ── */
function Spinner({ color = '#c2410c' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 0', gap: 14 }}>
      <div style={{ position: 'relative', width: 40, height: 40 }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '3px solid rgba(194, 65, 12,0.12)' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '3px solid transparent', borderTopColor: color, animation: 'spin 0.8s linear infinite' }} />
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>Loading…</p>
    </div>
  );
}

/* ── "View Previous" class picker ── */
const PICKER_COLORS = ['#c2410c', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6'];

function ClassPickerCard({ cls, index, onSelect }) {
  const [hov, setHov] = useState(false);
  const color = PICKER_COLORS[index % PICKER_COLORS.length];
  return (
    <button onClick={() => onSelect(cls)} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        position: 'relative', textAlign: 'left', cursor: 'pointer', overflow: 'hidden',
        borderRadius: 18, padding: '18px 16px 16px',
        border: `1.5px solid ${hov ? color : 'var(--card-border)'}`,
        background: hov ? `${color}12` : 'var(--card-bg)',
        transform: hov ? 'translateY(-3px)' : 'translateY(0)',
        boxShadow: hov ? `0 12px 28px ${color}2a` : 'none',
        transition: 'all 0.2s ease',
        animation: `fadeSlide 0.3s ease ${index * 0.05}s both`,
      }}>
      <div style={{
        position: 'absolute', top: -30, right: -30, width: 90, height: 90, borderRadius: '50%',
        background: `${color}18`, filter: 'blur(2px)',
      }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{
          width: 42, height: 42, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `${color}20`, color, flexShrink: 0,
        }}>
          <GraduationCap style={{ width: 20, height: 20 }} />
        </div>
        {cls.level && (
          <span style={{
            fontSize: 10, fontWeight: 800, padding: '4px 9px', borderRadius: 20,
            background: `${color}20`, color, display: 'flex', alignItems: 'center', gap: 4,
          }}>
            <Award style={{ width: 10, height: 10 }} /> {cls.level}
          </span>
        )}
      </div>
      <p style={{ position: 'relative', fontWeight: 800, fontSize: 14.5, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.01em' }}>
        {cls.name}
      </p>
      {cls.trade && (
        <p style={{ position: 'relative', fontSize: 11.5, color: 'var(--text-secondary)', opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {cls.trade}
        </p>
      )}
      <div style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 5, marginTop: 12,
        fontSize: 11.5, fontWeight: 700, color,
      }}>
        Browse materials <ChevronRight style={{ width: 13, height: 13 }} />
      </div>
    </button>
  );
}

function ClassPickerModal({ isOpen, onClose, classes, loading, onSelect, currentClassName }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="View Previous" icon={History} accent="#c2410c" accent2="#ea580c" size="lg">
      <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
        As a <strong>{currentClassName}</strong> student, you can also browse notes and assessment material shared with earlier levels of your trade — pick a class below.
      </p>
      {loading ? <Spinner /> : classes.length === 0 ? (
        <EmptyState icon={Inbox} title="Nothing else to browse"
          subtitle="There are no lower-level classes in your trade with notes yet." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
          {classes.map((cls, i) => (
            <ClassPickerCard key={cls.id} cls={cls} index={i} onSelect={onSelect} />
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ══ MAIN ══ */
export default function StudentDocuments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState('modules');
  const [selectedModule, setSelectedModule] = useState(null);
  const [modules, setModules] = useState([]);
  const [loadingModules, setLoadingModules] = useState(true);
  const [studentClass, setStudentClass] = useState(null);
  const [tab, setTab] = useState(searchParams.get('tab') === 'assessment' ? 'assessment' : 'note'); // 'note' | 'assessment'
  const [counts, setCounts] = useState({ note: 0, assessment: 0 });
  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewingFile, setViewingFile] = useState(null);
  const [layout, setLayout] = useState('list'); // 'list' | 'grid'
  const [sortOrder, setSortOrder] = useState('newest'); // 'newest' | 'oldest' | 'name'
  const [filterType, setFilterType] = useState('all');
  const [moduleSearch, setModuleSearch] = useState('');
  const [docCounts, setDocCounts] = useState({});
  const [flashId, setFlashId] = useState(searchParams.get('highlight') || null);
  const cardRefs = useRef({});

  // "View Previous" — browsing a lower-level class of the same trade
  // instead of the student's own class. `viewingClass` is null when looking
  // at their own class (the default).
  const [otherClasses, setOtherClasses] = useState([]);
  const [loadingOtherClasses, setLoadingOtherClasses] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [viewingClass, setViewingClass] = useState(null);

  const activeClass = viewingClass || studentClass;

  const [seenIds, setSeenIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('edupla_seen_docs') || '[]')); }
    catch { return new Set(); }
  });

  const loadModules = useCallback(async (classId, ownClassId) => {
    setLoadingModules(true);
    try {
      let fetchedModules = [];
      try {
        const res = await api.get('/assessment/student/courses', classId ? { params: { classId } } : undefined);
        fetchedModules = res.data.courses || [];
      } catch {
        try {
          const res = await api.get('/assessment/admin/courses');
          const targetId = classId || ownClassId;
          fetchedModules = (res.data.courses || []).filter(c =>
            String(c.class_id?._id || c.class_id || '') === targetId
          );
        } catch { }
      }
      setModules(fetchedModules);
      return fetchedModules;
    } finally { setLoadingModules(false); }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const clsRes = await api.get('/classes/my');
        const myClasses = clsRes.data.classes || [];
        if (!myClasses.length) { setLoadingModules(false); return; }
        const cls = myClasses[0];
        const classId = String(cls.id || cls._id);
        setStudentClass({ id: classId, name: cls.name });

        const fetchedModules = await loadModules(null, classId);

        // Came here from a notification pointing at a specific module — jump straight there.
        const targetCourseId = searchParams.get('courseId');
        if (targetCourseId) {
          const match = fetchedModules.find(m => String(m._id) === targetCourseId);
          if (match) { setSelectedModule(match); setView('docs'); }
        }

        // Quietly check whether there's anything to browse — only show the
        // "View other contents" button if there actually is.
        setLoadingOtherClasses(true);
        try {
          const otherRes = await api.get('/documents/other-classes');
          setOtherClasses(otherRes.data.classes || []);
        } catch { }
        finally { setLoadingOtherClasses(false); }
      } catch { toast.error('Failed to load class info'); }
    })();
  }, []);

  const openOtherClass = (cls) => {
    setShowPicker(false);
    setViewingClass(cls);
    setSelectedModule(null);
    setDocuments([]);
    setDocCounts({});
    setView('modules');
    loadModules(cls.id, studentClass?.id);
  };

  const backToMyClass = () => {
    setViewingClass(null);
    setSelectedModule(null);
    setDocuments([]);
    setDocCounts({});
    setView('modules');
    loadModules(null, studentClass?.id);
  };

  const fetchDocs = useCallback(async () => {
    if (view !== 'docs' || !selectedModule) return;
    setLoading(true);
    try {
      const params = { page, limit: 24 };
      if (search) params.search = search;
      params.courseId = selectedModule._id;
      params.category = tab;
      // Explicit classId only when browsing another (lower-level) class —
      // otherwise the backend defaults to the student's own class.
      if (viewingClass) params.classId = viewingClass.id;
      const res = await api.get('/documents', { params });
      const docs = res.data.documents || [];
      setDocuments(docs);
      setTotal(res.data.total || docs.length);
      // per-category totals for this module (drive the tab badges + module cards)
      const c = res.data.counts || { note: 0, assessment: 0 };
      setCounts(c);
      setDocCounts(prev => ({ ...prev, [selectedModule._id]: c }));
    } catch { toast.error('Failed to load materials'); }
    finally { setLoading(false); }
  }, [view, search, page, selectedModule, viewingClass, tab]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  /* ── Assessment Hub: the hub scrolls to the pack itself; we just clear the highlight ── */
  useEffect(() => {
    if (tab !== 'assessment' || !flashId || view !== 'docs') return;
    const t = setTimeout(() => {
      setFlashId(null);
      const next = new URLSearchParams(searchParams);
      ['highlight', 'courseId', 'classId', 'tab'].forEach(k => next.delete(k));
      setSearchParams(next, { replace: true });
    }, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, flashId, view]);

  /* ── jump to & highlight the document a notification pointed to ── */
  useEffect(() => {
    if (!flashId || loading || !documents.length) return;
    const el = cardRefs.current[flashId];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = setTimeout(() => {
      setFlashId(null);
      const next = new URLSearchParams(searchParams);
      next.delete('highlight');
      next.delete('courseId');
      next.delete('classId');
      next.delete('tab');
      setSearchParams(next, { replace: true });
    }, 3500);
    return () => clearTimeout(t);
  }, [flashId, loading, documents]);

  const markSeen = (id) => {
    setSeenIds(prev => {
      const next = new Set(prev);
      next.add(id);
      try { localStorage.setItem('edupla_seen_docs', JSON.stringify([...next])); } catch { }
      return next;
    });
  };

  const handlePreview = (doc) => { markSeen(doc.id); setViewingFile(doc); };
  const handleDownload = (doc) => downloadFile(doc);
  const switchTab = (key) => { setTab(key); setPage(1); setSearch(''); setFilterType('all'); setDocuments([]); };
  const openModule = (mod) => { setSelectedModule(mod); setSearch(''); setPage(1); setDocuments([]); setView('docs'); };

  /* Sort + filter docs */
  const processedDocs = (() => {
    let d = [...documents];
    if (filterType !== 'all') {
      d = d.filter(doc => {
        const ext = (doc.original_name || '').split('.').pop().toLowerCase();
        if (filterType === 'pdf') return ext === 'pdf';
        if (filterType === 'doc') return ['doc', 'docx'].includes(ext);
        if (filterType === 'img') return ['png', 'jpg', 'jpeg'].includes(ext);
        if (filterType === 'sheet') return ['xls', 'xlsx'].includes(ext);
        if (filterType === 'slide') return ['ppt', 'pptx'].includes(ext);
        if (filterType === 'media') return ['mp4', 'mp3'].includes(ext);
        return true;
      });
    }
    if (sortOrder === 'newest') d.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    else if (sortOrder === 'oldest') d.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    else if (sortOrder === 'name') d.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    return d;
  })();

  /* Available file type filters */
  const availableTypes = (() => {
    const exts = new Set(documents.map(d => (d.original_name || '').split('.').pop().toLowerCase()));
    const map = { pdf: exts.has('pdf'), doc: exts.has('doc') || exts.has('docx'), img: exts.has('png') || exts.has('jpg'), sheet: exts.has('xls') || exts.has('xlsx'), slide: exts.has('ppt') || exts.has('pptx'), media: exts.has('mp4') || exts.has('mp3') };
    return Object.entries(map).filter(([, v]) => v).map(([k]) => k);
  })();

  /* Module grouping */
  const CATEGORY_ORDER = ['Specific modules', 'General modules', 'Complementary modules', 'Elective Non Examinable'];
  const filteredMods = moduleSearch
    ? modules.filter(m => (m.name + m.code + m.category + (m.teacher_id?.name || '')).toLowerCase().includes(moduleSearch.toLowerCase()))
    : modules;
  const grouped = {};
  CATEGORY_ORDER.forEach(cat => {
    const items = filteredMods.filter(m => (m.category || '') === cat);
    if (items.length) grouped[cat] = items;
  });
  const uncategorised = filteredMods.filter(m => !CATEGORY_ORDER.includes(m.category || ''));
  if (uncategorised.length) grouped['Other Modules'] = uncategorised;
  const hasGroups = Object.keys(grouped).length > 0;

  const filterLabels = { all: 'All', pdf: 'PDF', doc: 'Docs', img: 'Images', sheet: 'Sheets', slide: 'Slides', media: 'Media' };
  const studyTone = brandWith(FolderOpen);
  const col = selectedModule ? modColor(modules.findIndex(m => m._id === selectedModule._id)) : MOD_COLORS[0];

  /* ── MODULE VIEW ── */
  if (view === 'modules') {
    return (
      <div className="space-y-6 ws-root">
        <style>{workspaceStyle}</style>

        {/* Viewing-another-class banner */}
        {viewingClass && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
            padding: '10px 16px', borderRadius: 14,
            background: 'rgba(194, 65, 12, 0.1)', border: '1px solid rgba(194, 65, 12, 0.25)',
          }}>
            <Sparkles style={{ width: 15, height: 15, color: '#c2410c', flexShrink: 0 }} />
            <p style={{ fontSize: 12.5, color: 'var(--text-primary)', flex: 1, minWidth: 160 }}>
              Browsing materials for <strong>{viewingClass.name}</strong> {viewingClass.level ? `(${viewingClass.level})` : ''} — not your own class.
            </p>
            <button onClick={backToMyClass} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 13px',
              borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer',
              background: '#c2410c', color: '#fff', border: 'none', flexShrink: 0,
            }}>
              <ArrowLeft style={{ width: 13, height: 13 }} /> Back to my class
            </button>
          </div>
        )}

        <Hero tone={studyTone} eyebrow="Student workspace" title="Study Material"
          subtitle={activeClass ? `${activeClass.name} — notes and assessment material shared by your teachers` : 'Notes and assessment material shared by your teachers'}
          trail={['Study Material', activeClass?.name].filter(Boolean)}
          actions={!viewingClass && otherClasses.length > 0 && (
            <HeroButton primary icon={History} onClick={() => setShowPicker(true)}>View Previous</HeroButton>
          )}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
            <StatTile icon={GraduationCap} label={viewingClass ? 'Class (browsing)' : 'Your class'} value={activeClass?.name || '—'} />
            <StatTile icon={BookOpen} label="Modules" value={modules.length} />
            <StatTile icon={FileText} label="Notes available" value={Object.keys(docCounts).length ? Object.values(docCounts).reduce((n, c) => n + (Number(c?.note) || 0), 0) : '—'} />
            <StatTile icon={ClipboardCheck} label="Assessment material" value={Object.keys(docCounts).length ? Object.values(docCounts).reduce((n, c) => n + (Number(c?.assessment) || 0), 0) : '—'} />
          </div>
        </Hero>

        <div>
          <SectionLabel>Step 1 · Choose a module</SectionLabel>

          {modules.length > 3 && (
            <div style={{ marginBottom: 16 }}>
              <SearchBar value={moduleSearch} onChange={setModuleSearch} placeholder="Search modules…" />
            </div>
          )}

          {loadingModules ? <Loader />
            : !hasGroups ? (
              <EmptyPanel icon={BookOpen} tone={studyTone} title="No modules found"
                text={moduleSearch ? `No modules match "${moduleSearch}"` : activeClass ? `No modules have been assigned to ${activeClass.name} yet.` : 'You are not enrolled in a class yet.'} />
            ) : (
              <div className="space-y-7">
                {Object.entries(grouped).map(([cat, mods]) => (
                  <div key={cat}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                      <Tag style={{ width: 12, height: 12, color: 'var(--text-secondary)', opacity: 0.5 }} />
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-secondary)', opacity: 0.7 }}>{cat}</span>
                      <div style={{ flex: 1, height: 1, background: 'var(--card-border)', marginLeft: 4 }} />
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)', opacity: 0.6 }}>{mods.length}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {mods.map(mod => {
                        const n = docCounts[mod._id]; // { note, assessment } once the module has been opened
                        return (
                          <SelectCard key={mod._id} tone={studyTone}
                            lead={(mod.code || mod.name || '').slice(0, 3).toUpperCase()}
                            title={mod.name}
                            desc={mod.teacher_id?.name ? `Teacher: ${mod.teacher_id.name}` : undefined}
                            chips={[mod.code, n ? `${n.note} ${n.note === 1 ? 'note' : 'notes'}` : null, n && n.assessment > 0 ? `${n.assessment} assessment` : null].filter(Boolean)}
                            onClick={() => openModule(mod)} />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>

        <ClassPickerModal isOpen={showPicker} onClose={() => setShowPicker(false)}
          classes={otherClasses} loading={loadingOtherClasses}
          onSelect={openOtherClass} currentClassName={studentClass?.name || 'your'} />

        <style>{`@keyframes fadeSlide { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } } @keyframes spin { to { transform:rotate(360deg); } }`}</style>
      </div>
    );
  }

  /* ── DOCS VIEW ── */
  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>

      <Hero tone={studyTone}
        onBack={() => { setView('modules'); setDocuments([]); setFilterType('all'); setSortOrder('newest'); }}
        eyebrow={`${tab === 'assessment' ? 'Assessment Hub' : 'Notes'}${viewingClass ? ' · other class' : ''}`} title={selectedModule?.name}
        subtitle={`${activeClass?.name || ''}${selectedModule?.teacher_id?.name ? ` · ${selectedModule.teacher_id.name}` : ''}`}
        trail={['Study Material', activeClass?.name, selectedModule?.code || selectedModule?.name].filter(Boolean)}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
          <StatTile icon={tab === 'assessment' ? ClipboardCheck : FileText} label={tab === 'assessment' ? 'Assessment packs' : 'Notes available'} value={loading ? '…' : tab === 'assessment' ? counts.assessment : total} />
          <StatTile icon={tab === 'assessment' ? FileText : Sparkles} label={tab === 'assessment' ? 'Files in the hub' : 'New to you (this page)'} value={loading ? '…' : tab === 'assessment' ? total : documents.filter(d => !seenIds.has(d.id)).length} />
          <StatTile icon={Clock} label="Latest upload" value={loading || !documents.length ? '—' : timeAgo(documents.reduce((a, b) => (new Date(a.created_at) > new Date(b.created_at) ? a : b)).created_at)} />
        </div>
      </Hero>

      {/* Two sides: Notes | Assessment material */}
      <MaterialTabs value={tab} onChange={switchTab} counts={counts} accent={col.accent} />

      {tab === 'assessment' ? (
        /* Assessment Hub: named packs — open a pack, preview/download a file, or download the whole pack as a ZIP */
        <AssessmentPacks role="student" classId={viewingClass?.id} courseId={selectedModule?._id} highlightId={flashId}
          onLoaded={(n) => setCounts(c => ({ ...c, assessment: n }))} />
      ) : (<>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <SearchBar value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder={tab === 'assessment' ? 'Search assessment material…' : 'Search notes…'} />
        </div>

        {/* Sort */}
        <select value={sortOrder} onChange={e => setSortOrder(e.target.value)} style={{
          padding: '10px 12px', borderRadius: 12, fontSize: 12, fontWeight: 600, cursor: 'pointer',
          background: 'var(--card-bg)', border: '1px solid var(--card-border)', color: 'var(--text-primary)',
          outline: 'none',
        }}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">A → Z</option>
        </select>

        {/* Layout toggle */}
        <div style={{ display: 'flex', background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: 12, overflow: 'hidden' }}>
          {[['list', List], ['grid', Grid3X3]].map(([mode, Icon]) => (
            <button key={mode} onClick={() => setLayout(mode)} style={{
              padding: '9px 12px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center',
              background: layout === mode ? col.accent : 'transparent',
              color: layout === mode ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.18s',
            }}>
              <Icon style={{ width: 15, height: 15 }} />
            </button>
          ))}
        </div>
      </div>

      {/* Type filter chips */}
      {availableTypes.length > 1 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['all', ...availableTypes].map(type => {
            const active = filterType === type;
            return (
              <button key={type} onClick={() => setFilterType(type)} style={{
                padding: '5px 13px', borderRadius: 20, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                background: active ? col.accent : 'var(--card-border)',
                color: active ? '#fff' : 'var(--text-secondary)',
                border: `1.5px solid ${active ? col.accent : 'transparent'}`,
                transition: 'all 0.18s',
              }}>
                {filterLabels[type] || type}
              </button>
            );
          })}
        </div>
      )}

      {/* Stats bar */}
      {!loading && documents.length > 0 && <StatsBar docs={processedDocs} />}

      {/* Content */}
      {loading ? <Spinner color={col.accent} />
        : processedDocs.length === 0 ? (
          <div className="card">
            <EmptyState icon={Inbox}
              title={search || filterType !== 'all' ? `No matching ${tab === 'assessment' ? 'assessment material' : 'notes'}` : tab === 'assessment' ? 'No assessment material posted yet' : 'No notes posted yet'}
              subtitle={search ? `No documents match "${search}"` : filterType !== 'all' ? 'Try a different file type filter' : tab === 'assessment' ? `Your teacher hasn't uploaded any assessment material for ${selectedModule?.name} yet.` : `Your teacher hasn't uploaded any notes for ${selectedModule?.name} yet.`}
              color={col.accent} />
          </div>
        ) : layout === 'grid' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
            {processedDocs.map((doc, i) => (
              <DocGridCard key={doc.id} doc={doc} index={i}
                isNew={!seenIds.has(doc.id)}
                onPreview={handlePreview}
                onDownload={handleDownload}
                cardRef={el => { cardRefs.current[doc.id] = el; }}
                highlighted={flashId === doc.id} />
            ))}
          </div>
        ) : (
          <div className="card" style={{ padding: '8px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {processedDocs.map((doc, i) => (
              <DocListCard key={doc.id} doc={doc} index={i}
                isNew={!seenIds.has(doc.id)}
                onPreview={handlePreview}
                onDownload={handleDownload}
                cardRef={el => { cardRefs.current[doc.id] = el; }}
                highlighted={flashId === doc.id} />
            ))}
          </div>
        )}

      {total > 24 && (
        <Pagination page={page} totalPages={Math.ceil(total / 24)} onPageChange={setPage} />
      )}
      </>)}

      {viewingFile && <FileViewer file={viewingFile} onClose={() => setViewingFile(null)} />}
      <style>{`@keyframes fadeSlide { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } } @keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </div>
  );
}