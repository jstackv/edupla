import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import DocumentHub, { PackUploadForm, categoryMeta } from '../../components/common/DocumentHub';
import { Hero, HeroButton, StatTile, SelectCard, SectionLabel, EmptyPanel, Loader, brandWith, initialsOf, workspaceStyle } from '../../components/common/WorkspaceUI';
import {
  Upload, BookOpen, ChevronRight, AlertCircle,
  FolderOpen, GraduationCap, Clock, Package, FileText,
} from 'lucide-react';

const MODULE_COLORS = [
  { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-300', dot: '#3b82f6' },
  { bg: 'bg-emerald-100 dark:bg-emerald-900/30', text: 'text-emerald-700 dark:text-emerald-300', dot: '#10b981' },
  { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-300', dot: '#c2410c' },
  { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-300', dot: '#f59e0b' },
  { bg: 'bg-rose-100 dark:bg-rose-900/30', text: 'text-rose-700 dark:text-rose-300', dot: '#f43f5e' },
  { bg: 'bg-cyan-100 dark:bg-cyan-900/30', text: 'text-cyan-700 dark:text-cyan-300', dot: '#06b6d4' },
  { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-300', dot: '#c2410c' },
  { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-300', dot: '#c2410c' },
];
function moduleColor(idx) { return MODULE_COLORS[idx % MODULE_COLORS.length]; }

/* ─── Step 1: Pick class → Step 2: Pick module → Step 3: Upload ───
   `presetClass` / `presetModule` let a caller that already has this context
   (the teacher has already navigated into that class and/or module) skip
   straight past the steps that would just re-ask for the same thing —
   e.g. opening this from the docs view (both already known) jumps right
   to step 3, and opening it from the modules view (class already known)
   jumps to step 2. */
function UploadModal({ isOpen, onClose, teacherClasses, onSuccess, presetClass, presetModule, presetCategory }) {
  const [step, setStep] = useState(1);
  const [selectedClass, setSelectedClass] = useState(null);   // { _id, name, modules[] }
  const [selectedModule, setSelectedModule] = useState(null); // course object

  // Re-derive the starting point from presets every time the modal opens,
  // rather than always resetting to step 1.
  useEffect(() => {
    if (!isOpen) return;
    if (presetModule) {
      setSelectedClass(presetClass || null);
      setSelectedModule(presetModule);
      setStep(3);
    } else if (presetClass) {
      setSelectedClass(presetClass);
      setSelectedModule(null);
      setStep(2);
    } else {
      setSelectedClass(null);
      setSelectedModule(null);
      setStep(1);
    }
  }, [isOpen, presetClass, presetModule]);

  const stepLabels = ['Select class', 'Select module', 'Add documents'];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={presetCategory ? `Add ${categoryMeta(presetCategory).label}` : 'Add to Document Hub'}>
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-6">
        {[1, 2, 3].map((s, i) => (
          <div key={s} className="flex items-center gap-2 flex-1">
            <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold flex-shrink-0 transition-colors ${
              step > s ? 'bg-green-500 text-white' : step === s ? 'bg-primary-600 text-white' : 'bg-surface-100 text-muted'
            }`}>{step > s ? '✓' : s}</div>
            {i < 2 && <div className={`flex-1 h-0.5 rounded transition-colors ${step > s ? 'bg-green-400' : step === s ? 'bg-primary-300' : 'bg-surface-100'}`} />}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted mb-4">{stepLabels[step - 1]}</p>

      {/* ── Step 1: Pick class ── */}
      {step === 1 && (
        <div className="space-y-2">
          <p className="text-sm text-muted mb-3">Which class is this for?</p>
          {teacherClasses.length === 0 ? (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <p className="text-sm text-amber-700 dark:text-amber-400">No classes with modules assigned to you yet.</p>
            </div>
          ) : (
            teacherClasses.map((cls, idx) => {
              const color = moduleColor(idx);
              return (
                <button key={cls._id} type="button"
                  onClick={() => { setSelectedClass(cls); setStep(2); }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left transition-all border-2 hover:border-primary-400 active:scale-[0.99]"
                  style={{ borderColor: 'var(--card-border)', background: 'var(--card-bg)' }}
                >
                  <div className={`w-10 h-10 rounded-xl ${color.bg} flex items-center justify-center flex-shrink-0`}>
                    <BookOpen className={`w-5 h-5 ${color.text}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>{cls.name}</p>
                    <p className="text-xs text-muted">{cls.modules.length} module{cls.modules.length !== 1 ? 's' : ''}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted" />
                </button>
              );
            })
          )}
        </div>
      )}

      {/* ── Step 2: Pick module ── */}
      {step === 2 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="w-4 h-4 text-primary-500" />
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{selectedClass?.name}</p>
          </div>
          <p className="text-sm text-muted mb-3">Which module is this for?</p>
          {(selectedClass?.modules || []).map((mod, idx) => {
            const color = moduleColor(idx);
            return (
              <button key={mod._id} type="button"
                onClick={() => { setSelectedModule(mod); setStep(3); }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left transition-all border-2 hover:border-primary-400 active:scale-[0.99]"
                style={{ borderColor: 'var(--card-border)', background: 'var(--card-bg)' }}
              >
                <div className={`w-10 h-10 rounded-xl ${color.bg} flex items-center justify-center flex-shrink-0`}>
                  <span className={`text-xs font-bold ${color.text}`}>{(mod.code || mod.name || '').slice(0, 3).toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  {mod.code && <p className={`text-xs font-bold ${color.text} mb-0.5`}>{mod.code}</p>}
                  <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>{mod.name}</p>
                  {mod.category && <p className="text-xs text-muted">{mod.category}</p>}
                </div>
                <ChevronRight className="w-4 h-4 text-muted" />
              </button>
            );
          })}
          {!presetClass && (
            <button type="button" onClick={() => setStep(1)} className="btn-secondary w-full mt-2">← Back to classes</button>
          )}
        </div>
      )}

      {/* ── Step 3: choose what you are sharing, name the pack, add files ── */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Module context pill */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{ background: 'var(--surface-50, var(--card-bg))', border: '1px solid var(--card-border)' }}>
            <BookOpen className="w-3.5 h-3.5 text-primary-500" />
            <span className="text-muted">{selectedClass?.name}</span>
            <ChevronRight className="w-3 h-3 text-muted" />
            <span style={{ color: 'var(--text-primary)' }}>{selectedModule?.code && `[${selectedModule.code}] `}{selectedModule?.name}</span>
          </div>
          <PackUploadForm classId={selectedClass?._id} courseId={selectedModule?._id} lockedCategory={presetCategory}
            onSuccess={() => { onClose(); onSuccess(); }} onCancel={onClose} />
        </div>
      )}
    </Modal>
  );
}

/* ─── Main component ─── */
export default function Documents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState('classes');          // 'classes' | 'modules' | 'docs'
  const [selectedClass, setSelectedClass] = useState(null);   // { _id, name, modules[] }
  const [selectedModule, setSelectedModule] = useState(null); // course object

  const [hub, setHub] = useState({ packs: 0, files: 0, latest: null });   // summary reported by the Document Hub
  const [hubCategory, setHubCategory] = useState('notes');                // the Document Hub tab that is open
  const [hubReload, setHubReload] = useState(0);                          // bumps to reload the hub after an upload
  const [loadingInit, setLoadingInit] = useState(true);
  const [flashId, setFlashId] = useState(searchParams.get('highlight') || null);
  const deepLinkApplied = useRef(false);

  const [courses, setCourses] = useState([]);   // teacher's courses from /assessment/teacher/courses
  const [modal, setModal] = useState(false);

  // Load teacher's assigned courses (which include class_id)
  useEffect(() => {
    api.get('/assessment/teacher/courses')
      .then(r => setCourses(r.data.courses || []))
      .catch(() => toast.error('Failed to load modules'))
      .finally(() => setLoadingInit(false));
  }, []);

  // Derive unique classes with their modules from courses.
  // Supports both new class_ids[] array and legacy class_id field.
  const teacherClasses = (() => {
    const map = new Map();
    courses.forEach(c => {
      const classEntries = [];
      if (Array.isArray(c.class_ids) && c.class_ids.length > 0) {
        c.class_ids.forEach(cls => { if (cls) classEntries.push(cls); });
      }
      if (c.class_id) {
        const legacyId = String(c.class_id._id || c.class_id);
        const alreadyCovered = classEntries.some(e => String(e._id || e) === legacyId);
        if (!alreadyCovered) classEntries.push(c.class_id);
      }
      classEntries.forEach(cls => {
        const id = String(cls._id || cls);
        if (!map.has(id)) map.set(id, { _id: id, name: cls.name || 'Class', modules: [] });
        map.get(id).modules.push(c);
      });
    });
    return Array.from(map.values());
  })();

  // Deep-link: a notification may point straight at a class/module — jump there once loaded.
  useEffect(() => {
    if (deepLinkApplied.current || loadingInit || !courses.length) return;
    const targetClassId = searchParams.get('classId');
    const targetCourseId = searchParams.get('courseId');
    if (!targetClassId && !targetCourseId) return;
    deepLinkApplied.current = true;
    const cls = targetClassId ? teacherClasses.find(c => String(c._id) === targetClassId) : null;
    if (cls) {
      setSelectedClass(cls);
      const mod = targetCourseId ? cls.modules.find(m => String(m._id) === targetCourseId) : null;
      if (mod) { setSelectedModule(mod); setView('docs'); }
      else setView('modules');
    }
  }, [loadingInit, courses]);

  // The hub scrolls to the pack a notification pointed at; here we only clear the
  // highlight (and the URL params) after a few seconds.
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

  const goToModules = (cls) => {
    setSelectedClass(cls);
    setSelectedModule(null);
    setView('modules');
  };

  const goToDocs = (mod) => {
    setSelectedModule(mod);
    setHub({ packs: 0, files: 0, latest: null });
    setHubCategory('notes');
    setView('docs');
  };

  const libTone = brandWith(FolderOpen);
  const addButton = <HeroButton primary icon={Upload} onClick={() => setModal(true)}>Add Documents</HeroButton>;

  /* ── Classes view ── */
  if (view === 'classes') {
    const totalModules = teacherClasses.reduce((n, c) => n + c.modules.length, 0);
    return (
      <div className="space-y-6 ws-root">
        <style>{workspaceStyle}</style>
        <Hero tone={libTone} eyebrow="Teacher workspace" title="Resource Library"
          subtitle="Share notes, assessments, marking schemes, model questions and past papers with your classes — organised by class and module."
          trail={['Resource Library', 'Classes']}
          actions={addButton}>
          <div className="grid grid-cols-2 gap-3 mt-5 max-w-md">
            <StatTile icon={GraduationCap} label="Classes" value={teacherClasses.length} />
            <StatTile icon={BookOpen} label="Modules you teach" value={totalModules} />
          </div>
        </Hero>

        <div>
          <SectionLabel>Step 1 · Choose a class</SectionLabel>
          {loadingInit ? <Loader /> : teacherClasses.length === 0 ? (
            <EmptyPanel icon={BookOpen} tone={libTone} title="No modules assigned yet" text="Ask the admin to assign modules to you." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {teacherClasses.map(cls => (
                <SelectCard key={cls._id} lead={initialsOf(cls.name)} title={cls.name} tone={libTone}
                  desc={`${cls.modules.length} module${cls.modules.length !== 1 ? 's' : ''} assigned to you`}
                  chips={cls.modules.slice(0, 3).map(m => m.code || m.name).filter(Boolean)}
                  onClick={() => goToModules(cls)} />
              ))}
            </div>
          )}
        </div>

        <UploadModal isOpen={modal} onClose={() => setModal(false)} teacherClasses={teacherClasses} onSuccess={() => setHubReload(n => n + 1)} />
      </div>
    );
  }

  /* ── Modules view ── */
  if (view === 'modules') {
    const modules = selectedClass?.modules || [];
    return (
      <div className="space-y-6 ws-root">
        <style>{workspaceStyle}</style>
        <Hero tone={libTone} onBack={() => setView('classes')} eyebrow="Step 2 · Choose a module" title={selectedClass?.name}
          subtitle={`${modules.length} module${modules.length !== 1 ? 's' : ''} assigned to you in this class`}
          trail={['Resource Library', selectedClass?.name]}
          actions={addButton} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {modules.map(mod => (
            <SelectCard key={mod._id} lead={(mod.code || mod.name || '').slice(0, 3).toUpperCase()} tone={libTone}
              title={mod.name} desc={mod.code} chips={mod.category ? [mod.category] : []}
              onClick={() => goToDocs(mod)} />
          ))}
        </div>
        {modules.length === 0 && (
          <div className="flex items-center gap-2 p-4 rounded-2xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <p className="text-sm text-amber-700 dark:text-amber-400">No modules assigned to you in this class.</p>
          </div>
        )}

        <UploadModal isOpen={modal} onClose={() => setModal(false)} teacherClasses={teacherClasses} onSuccess={() => setHubReload(n => n + 1)} presetClass={selectedClass} />
      </div>
    );
  }

  /* ── Document Hub (one module) ── */
  return (
    <div className="space-y-6 ws-root">
      <style>{workspaceStyle}</style>
      <Hero tone={libTone} onBack={() => setView('modules')} eyebrow="Document Hub" title={selectedModule?.name}
        subtitle={`${selectedClass?.name || ''} · ${hub.packs} pack${hub.packs !== 1 ? 's' : ''} · ${hub.files} file${hub.files !== 1 ? 's' : ''} shared`}
        trail={['Resource Library', selectedClass?.name, selectedModule?.code || selectedModule?.name].filter(Boolean)}
        actions={<HeroButton primary icon={Package} onClick={() => setModal(true)}>New Pack</HeroButton>}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
          <StatTile icon={Package} label="Packs" value={hub.packs} />
          <StatTile icon={FileText} label="Files shared" value={hub.files} />
          <StatTile icon={Clock} label="Last update" value={hub.latest ? new Date(hub.latest).toLocaleDateString() : '—'} />
        </div>
      </Hero>

      <DocumentHub role="teacher" classId={selectedClass?._id} courseId={selectedModule?._id}
        reloadKey={hubReload} highlightId={flashId} onCreate={() => setModal(true)} onLoaded={setHub} onCategoryChange={setHubCategory} />

      <UploadModal isOpen={modal} onClose={() => setModal(false)} teacherClasses={teacherClasses}
        onSuccess={() => setHubReload(n => n + 1)} presetClass={selectedClass} presetModule={selectedModule} presetCategory={hubCategory} />
    </div>
  );
}