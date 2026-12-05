import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import DocumentHub from '../../components/common/DocumentHub';
import { Hero, HeroButton, StatTile, SelectCard, SectionLabel, EmptyPanel, Loader, brandWith, workspaceStyle } from '../../components/common/WorkspaceUI';
import {
  Search, FileText, Download, Eye, BookOpen, ChevronRight,
  ArrowLeft, Inbox, X, Grid3X3, List, Filter, Clock,
  SortAsc, SortDesc, Layers, Tag, User, FolderOpen,
  Sparkles, GraduationCap, Award, Check, History, ClipboardCheck, Package,
} from 'lucide-react';

/* ── Helpers ── */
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
  const [hub, setHub] = useState({ packs: 0, files: 0, latest: null });   // summary reported by the Document Hub
  const [moduleSearch, setModuleSearch] = useState('');
  const [docCounts, setDocCounts] = useState({});                          // { [moduleId]: { packs, files } }
  const [flashId, setFlashId] = useState(searchParams.get('highlight') || null);

  // "View Previous" — browsing a lower-level class of the same trade
  // instead of the student's own class. `viewingClass` is null when looking
  // at their own class (the default).
  const [otherClasses, setOtherClasses] = useState([]);
  const [loadingOtherClasses, setLoadingOtherClasses] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [viewingClass, setViewingClass] = useState(null);

  const activeClass = viewingClass || studentClass;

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
    setDocCounts({});
    setView('modules');
    loadModules(cls.id, studentClass?.id);
  };

  const backToMyClass = () => {
    setViewingClass(null);
    setSelectedModule(null);
    setDocCounts({});
    setView('modules');
    loadModules(null, studentClass?.id);
  };

  // Pack / file counts per module for the cards on the module list — one request
  // for the whole class instead of opening every module.
  useEffect(() => {
    if (view !== 'modules' || !studentClass) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/documents/packs', viewingClass ? { params: { classId: viewingClass.id } } : undefined);
        if (cancelled) return;
        const counts = {};
        (res.data.packs || []).forEach(p => {
          const k = String(p.course_id || '');
          counts[k] = counts[k] || { packs: 0, files: 0 };
          counts[k].packs += 1; counts[k].files += p.file_count || 0;
        });
        setDocCounts(counts);
      } catch { /* the counts are a nicety — the module cards work without them */ }
    })();
    return () => { cancelled = true; };
  }, [view, viewingClass, studentClass]);

  /* ── The hub scrolls to the pack a notification pointed at; here we only clear the highlight ── */
  useEffect(() => {
    if (!flashId || view !== 'docs') return;
    const t = setTimeout(() => {
      setFlashId(null);
      const next = new URLSearchParams(searchParams);
      ['highlight', 'courseId', 'classId', 'tab'].forEach(k => next.delete(k));
      setSearchParams(next, { replace: true });
    }, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashId, view]);

  const openModule = (mod) => { setSelectedModule(mod); setHub({ packs: 0, files: 0, latest: null }); setView('docs'); };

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

  const studyTone = brandWith(FolderOpen);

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
          subtitle={activeClass ? `${activeClass.name} — notes, assessments, marking schemes, model questions and past papers shared by your teachers` : 'Notes, assessments, marking schemes, model questions and past papers shared by your teachers'}
          trail={['Study Material', activeClass?.name].filter(Boolean)}
          actions={!viewingClass && otherClasses.length > 0 && (
            <HeroButton primary icon={History} onClick={() => setShowPicker(true)}>View Previous</HeroButton>
          )}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
            <StatTile icon={GraduationCap} label={viewingClass ? 'Class (browsing)' : 'Your class'} value={activeClass?.name || '—'} />
            <StatTile icon={BookOpen} label="Modules" value={modules.length} />
            <StatTile icon={Package} label="Packs shared" value={Object.keys(docCounts).length ? Object.values(docCounts).reduce((n, c) => n + (c?.packs || 0), 0) : '—'} />
            <StatTile icon={FileText} label="Files available" value={Object.keys(docCounts).length ? Object.values(docCounts).reduce((n, c) => n + (c?.files || 0), 0) : '—'} />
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
                        const n = docCounts[mod._id]; // { packs, files }
                        return (
                          <SelectCard key={mod._id} tone={studyTone}
                            lead={(mod.code || mod.name || '').slice(0, 3).toUpperCase()}
                            title={mod.name}
                            desc={mod.teacher_id?.name ? `Teacher: ${mod.teacher_id.name}` : undefined}
                            chips={[mod.code, n ? `${n.packs} ${n.packs === 1 ? 'pack' : 'packs'} · ${n.files} ${n.files === 1 ? 'file' : 'files'}` : null].filter(Boolean)}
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

  /* ── DOCUMENT HUB (one module) ── */
  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>

      <Hero tone={studyTone}
        onBack={() => { setView('modules'); }}
        eyebrow={`Document Hub${viewingClass ? ' · other class' : ''}`} title={selectedModule?.name}
        subtitle={`${activeClass?.name || ''}${selectedModule?.teacher_id?.name ? ` · ${selectedModule.teacher_id.name}` : ''}`}
        trail={['Study Material', activeClass?.name, selectedModule?.code || selectedModule?.name].filter(Boolean)}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
          <StatTile icon={Package} label="Packs" value={hub.packs} />
          <StatTile icon={FileText} label="Files" value={hub.files} />
          <StatTile icon={Clock} label="Last update" value={hub.latest ? new Date(hub.latest).toLocaleDateString() : '—'} />
        </div>
      </Hero>

      {/* Packs of notes, assessments, marking schemes, model questions and past papers */}
      <DocumentHub role="student" classId={viewingClass?.id} courseId={selectedModule?._id}
        highlightId={flashId} onLoaded={setHub} />

      <style>{`@keyframes fadeSlide { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } } @keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </div>
  );
}