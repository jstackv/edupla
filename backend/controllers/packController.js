/**
 * Assessment packs
 * ----------------
 * A pack is a named bundle of assessment documents for one module of one class
 * ("Term 1 Assessment Pack": the assessment, its marking scheme, the model
 * questions…). The documents are ordinary Document rows with category
 * "assessment" and a pack_id, so single-file view / download keep using the
 * existing /documents/:id/view and /documents/:id/download routes.
 *
 * Files are uploaded by the browser straight to Cloudinary (the API runs on
 * Vercel, which rejects request bodies over ~4.5 MB); the API only receives the
 * small file descriptions.
 */
const mongoose = require('mongoose');
const { Readable } = require('stream');
const archiver = require('archiver');
const { Document, DocumentPack, Class, User, Course } = require('../models/db');
const { notifyMaterialShared } = require('../services/emailService');
const { createInAppNotification, getTeacherEmail } = require('../services/notificationHelpers');
const { buildDownloadFilename } = require('../utils/downloadFilename');
const { getAccessibleClassIds } = require('../utils/classAccess');
const { buildScope, teacherMayPost, destroyCloudFile } = require('./documentController');

const MAX_PACK_FILES = 10; // per request (matches /uploads/sign)
const PUBLIC_ID_RE = /^edupla\/documents\/[\w.-]+$/;

// Every document now lives in a pack, and every pack has one category.
const PACK_CATEGORIES = ['notes', 'assessment', 'marking_scheme', 'model_questions', 'past_papers'];
const CATEGORY_LABELS = {
  notes: 'Notes', assessment: 'Assessment', marking_scheme: 'Marking Scheme',
  model_questions: 'Model Questions', past_papers: 'Past Papers',
};
const normalisePackCategory = (c, fallback = 'notes') => (PACK_CATEGORIES.includes(c) ? c : fallback);
// The Document.category flag predates packs ('note' | 'assessment'); keep it in
// step with the pack so older queries/counts stay meaningful.
const docCategoryFor = (packCategory) => (packCategory === 'notes' ? 'note' : 'assessment');

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isOurCloudinaryUrl(url) {
  const cloud = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  if (!cloud || typeof url !== 'string') return false;
  return url.toLowerCase().startsWith(`https://res.cloudinary.com/${cloud.toLowerCase()}/`);
}

// Accepts only files that really live in OUR Cloudinary account / folder.
const cleanFiles = (raw) => (Array.isArray(raw) ? raw : [])
  .filter(f => f
    && typeof f.filename === 'string' && PUBLIC_ID_RE.test(f.filename) && !f.filename.includes('..')
    && isOurCloudinaryUrl(f.file_url))
  .slice(0, MAX_PACK_FILES)
  .map(f => ({
    filename: f.filename,
    original_name: String(f.original_name || 'file').slice(0, 255),
    mime_type: String(f.mime_type || 'application/octet-stream').slice(0, 120),
    file_url: f.file_url,
    size: Number(f.size) || 0,
    title: String(f.title || '').trim().slice(0, 200),
    linked_doc_id: mongoose.isValidObjectId(f.linked_doc_id) ? String(f.linked_doc_id) : null,
  }));

const titleFromName = (name) => String(name || 'File').replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim() || 'File';

const docShape = (d) => ({
  id: d._id,
  title: d.title,
  description: d.description || '',
  original_name: d.original_name,
  mime_type: d.mime_type,
  file_size: d.file_size || 0,
  file_url: d.file_url,
  download_count: d.download_count || 0,
  created_at: d.created_at,
  pack_id: d.pack_id,
  linked_doc_id: d.linked_doc_id || null,
});

const relatedShape = (d, packNames) => ({
  id: d._id,
  title: d.title,
  original_name: d.original_name,
  mime_type: d.mime_type,
  file_size: d.file_size || 0,
  file_url: d.file_url,
  pack_id: d.pack_id,
  pack_name: packNames?.[String(d.pack_id)] || '',
});

/* A marking-scheme file must say which assessment / exam file it answers. The
   target has to be one of THIS teacher's files in an Assess & Exams pack of the
   same class and module. Returns an error message, or null when all is fine. */
async function checkAssessmentLinks(teacherId, classId, courseId, ids) {
  if (!ids.length || ids.some(id => !id)) return 'Choose the assessment or exam that each marking scheme belongs to.';
  const targets = await Document.find({
    _id: { $in: ids }, teacher_id: teacherId,
    class_id: classId || null, course_id: courseId || null,
  }, 'pack_id').lean();
  if (targets.length !== new Set(ids.map(String)).size) return 'One of the selected assessments could not be found in this module.';
  // (packs made before categories existed have no category field and count as assessment packs)
  const packs = await DocumentPack.find({
    _id: { $in: targets.map(t => t.pack_id).filter(Boolean) },
    $or: [{ category: 'assessment' }, { category: { $exists: false } }],
  }, '_id').lean();
  const okPacks = new Set(packs.map(p => String(p._id)));
  if (targets.some(t => !t.pack_id || !okPacks.has(String(t.pack_id)))) return 'A marking scheme can only be linked to a file from an Assess & Exams pack.';
  return null;
}

// Documents uploaded before packs existed (notes AND assessment material) get a
// pack of their own, named after the document, the first time they are read:
// a note becomes a "Notes" pack, assessment material an "Assessment" pack.
// Idempotent: the unique legacy_doc_id index makes concurrent calls safe.
async function ensureLegacyPacks(scope) {
  const orphans = await Document.find({ ...scope, pack_id: null }).lean();
  for (const d of orphans) {
    let pack = await DocumentPack.findOne({ legacy_doc_id: d._id });
    if (!pack) {
      try {
        pack = await DocumentPack.create({
          name: d.title, description: d.description || '',
          category: d.category === 'assessment' ? 'assessment' : 'notes',
          class_id: d.class_id || null, course_id: d.course_id || null,
          teacher_id: d.teacher_id, legacy_doc_id: d._id,
          created_at: d.created_at, updated_at: d.created_at,
        });
      } catch (err) {
        if (err.code === 11000) pack = await DocumentPack.findOne({ legacy_doc_id: d._id });
        else throw err;
      }
    }
    if (pack) await Document.updateOne({ _id: d._id, pack_id: null }, { $set: { pack_id: pack._id } });
  }
}

// ── GET /documents/packs?classId=&courseId=&search= ─────────────────────────
const getPacks = async (req, res) => {
  try {
    const role = req.session.user.role;
    let scope;
    try { scope = await buildScope(req); }
    catch (e) { if (e.status) return res.status(e.status).json({ message: e.message }); throw e; }

    await ensureLegacyPacks(scope);

    const search = String(req.query.search || '').trim();
    const filter = { ...scope };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      const packIds = await Document.distinct('pack_id', {
        ...scope, pack_id: { $ne: null },
        $or: [{ title: rx }, { original_name: rx }],
      });
      filter.$or = [{ name: rx }, { description: rx }, { _id: { $in: packIds } }];
    }

    const packs = await DocumentPack.find(filter).sort({ updated_at: -1 })
      .populate('class_id', 'name').populate('teacher_id', 'name').populate('course_id', 'name code').lean();
    const docs = packs.length
      ? await Document.find({ pack_id: { $in: packs.map(p => p._id) } }).sort({ created_at: 1 }).lean()
      : [];
    const byPack = {};
    docs.forEach(d => { (byPack[String(d.pack_id)] = byPack[String(d.pack_id)] || []).push(d); });

    // ── Links between assessments and their marking schemes ─────────────────
    const packCategory = {};
    packs.forEach(p => { packCategory[String(p._id)] = p.category; });
    const allIds = docs.map(d => d._id);
    // marking-scheme files that point at any of the files above (even if their pack is filtered out by search)
    const markingDocs = allIds.length
      ? await Document.find({ linked_doc_id: { $in: allIds }, pack_id: { $ne: null } }).sort({ created_at: 1 }).lean()
      : [];
    const questionIds = docs.filter(d => d.linked_doc_id && packCategory[String(d.pack_id)] === 'marking_scheme').map(d => d.linked_doc_id);
    const questionDocs = questionIds.length ? await Document.find({ _id: { $in: questionIds } }).lean() : [];
    const extraPackIds = [...new Set([...markingDocs, ...questionDocs].map(d => String(d.pack_id)).filter(id => id && !(id in packCategory)))];
    const extraPacks = extraPackIds.length ? await DocumentPack.find({ _id: { $in: extraPackIds } }, 'name category').lean() : [];
    const packNames = {};
    packs.forEach(p => { packNames[String(p._id)] = p.name; });
    extraPacks.forEach(p => { packNames[String(p._id)] = p.name; packCategory[String(p._id)] = p.category; });
    const answersFor = {};
    markingDocs.filter(m => packCategory[String(m.pack_id)] === 'marking_scheme').forEach(m => {
      (answersFor[String(m.linked_doc_id)] = answersFor[String(m.linked_doc_id)] || []).push(relatedShape(m, packNames));
    });
    const questionById = {};
    questionDocs.forEach(q => { questionById[String(q._id)] = relatedShape(q, packNames); });

    let out = packs.map(p => {
      const files = (byPack[String(p._id)] || []).map(d => ({
        ...docShape(d),
        // "View Answers": the marking scheme(s) linked to this assessment / exam file
        answers: answersFor[String(d._id)] || [],
        // "View Questions": for a marking-scheme file, the assessment / exam it answers
        question: p.category === 'marking_scheme' && d.linked_doc_id ? (questionById[String(d.linked_doc_id)] || null) : null,
      }));
      return {
        id: p._id,
        name: p.name,
        description: p.description || '',
        category: normalisePackCategory(p.category, 'assessment'),
        class_id: p.class_id?._id || null,
        class_name: p.class_id?.name || null,
        course_id: p.course_id?._id || null,
        course_name: p.course_id?.name || null,
        teacher_name: p.teacher_id?.name || null,
        created_at: p.created_at,
        updated_at: p.updated_at,
        file_count: files.length,
        total_size: files.reduce((n, f) => n + (f.file_size || 0), 0),
        download_count: files.reduce((n, f) => n + (f.download_count || 0), 0),
        files,
      };
    });
    // Students only see packs that actually hold something to open.
    if (role === 'student') out = out.filter(p => p.file_count > 0);

    res.json({ packs: out, total: out.length });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

async function loadOwnPack(req, res) {
  const pack = await DocumentPack.findOne({ _id: req.params.id, teacher_id: req.session.user.id });
  if (!pack) res.status(404).json({ message: 'Pack not found' });
  return pack;
}

// ── POST /documents/packs  { name, description, classId, courseId, files[] } ─
const createPack = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const { description = '', classId, courseId } = req.body;
    const category = normalisePackCategory(req.body.category);
    const label = CATEGORY_LABELS[category];
    if (!name) return res.status(400).json({ message: 'Give the pack a name.' });
    const files = cleanFiles(req.body.files);
    if (!files.length) return res.status(400).json({ message: 'Add at least one file to the pack.' });
    if (!(await teacherMayPost(req.session.user.id, classId, courseId))) {
      return res.status(403).json({ message: 'You are not assigned to this class.' });
    }
    if (category === 'marking_scheme') {
      const linkError = await checkAssessmentLinks(req.session.user.id, classId, courseId, files.map(f => f.linked_doc_id));
      if (linkError) return res.status(400).json({ message: linkError });
    }

    const pack = await DocumentPack.create({
      name, description: String(description).trim(), category,
      class_id: classId || null, course_id: courseId || null, teacher_id: req.session.user.id,
    });
    await Document.insertMany(files.map(f => ({
      title: f.title || titleFromName(f.original_name),
      description: '',
      class_id: classId || null, course_id: courseId || null,
      category: docCategoryFor(category), pack_id: pack._id,
      teacher_id: req.session.user.id,
      filename: f.filename, original_name: f.original_name,
      file_size: f.size || null, mime_type: f.mime_type, file_url: f.file_url,
      linked_doc_id: category === 'marking_scheme' ? f.linked_doc_id : null,
    })));

    // Notifications run BEFORE responding (serverless freezes after the response)
    try {
      const [teacher, teacherEmail] = await Promise.all([
        User.findById(req.session.user.id, 'name').lean(),
        getTeacherEmail(req.session.user.id),
      ]);
      let studentEmails = [];
      let className = null;
      if (classId) {
        const cls = await Class.findById(classId).populate('students', 'email').lean();
        studentEmails = cls?.students?.map(s => s.email).filter(Boolean) || [];
        className = cls?.name || null;
      }
      const course = courseId ? await Course.findById(courseId, 'name code').lean() : null;
      await createInAppNotification({
        title: `New ${label}: ${name}`,
        message: `${teacher?.name || 'Your teacher'} shared ${label} "${name}" (${files.length} file${files.length === 1 ? '' : 's'})${className ? ' in ' + className : ''}.`,
        type: 'info',
        classId: classId || null,
        teacherId: req.session.user.id,
        linkType: 'assessment_material',
        linkId: pack._id,
        courseId: courseId || null,
      });
      if (studentEmails.length) {
        await notifyMaterialShared({
          studentEmails, teacherEmail,
          packName: name, packId: pack._id, category, description,
          files: files.map(f => ({ title: f.title || titleFromName(f.original_name), original_name: f.original_name, mime_type: f.mime_type, size: f.size })),
          className, moduleName: course?.name, moduleCode: course?.code,
          teacherName: teacher?.name || 'Your teacher',
        }).catch(err => console.error('Email error:', err.message));
      }
    } catch (err) { console.error('Notification error (pack):', err.message); }

    res.status(201).json({ message: `${label} pack created`, id: pack._id });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// ── PUT /documents/packs/:id  { name, description } ─────────────────────────
const updatePack = async (req, res) => {
  try {
    const pack = await loadOwnPack(req, res);
    if (!pack) return;
    const name = req.body.name !== undefined ? String(req.body.name).trim() : pack.name;
    if (!name) return res.status(400).json({ message: 'The pack needs a name.' });
    pack.name = name;
    if (req.body.description !== undefined) pack.description = String(req.body.description).trim();
    const categoryChanged = req.body.category !== undefined && PACK_CATEGORIES.includes(req.body.category) && req.body.category !== pack.category;
    if (categoryChanged) pack.category = req.body.category;
    await pack.save();
    if (categoryChanged) {
      const $set = { category: docCategoryFor(pack.category) };
      if (pack.category !== 'marking_scheme') $set.linked_doc_id = null;   // links only make sense for marking schemes
      await Document.updateMany({ pack_id: pack._id }, { $set });
    }
    res.json({ message: 'Pack updated' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// ── DELETE /documents/packs/:id  (the pack and every file in it) ────────────
const deletePack = async (req, res) => {
  try {
    const pack = await loadOwnPack(req, res);
    if (!pack) return;
    const docs = await Document.find({ pack_id: pack._id }).lean();
    await Document.deleteMany({ pack_id: pack._id });
    await DocumentPack.deleteOne({ _id: pack._id });
    await Promise.all(docs.map(destroyCloudFile));
    res.json({ message: 'Pack deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// ── POST /documents/packs/:id/files  { files[] }  (add to an existing pack) ─
const addPackFiles = async (req, res) => {
  try {
    const pack = await loadOwnPack(req, res);
    if (!pack) return;
    const files = cleanFiles(req.body.files);
    if (!files.length) return res.status(400).json({ message: 'No files to add.' });
    if (pack.category === 'marking_scheme') {
      const linkError = await checkAssessmentLinks(req.session.user.id, pack.class_id, pack.course_id, files.map(f => f.linked_doc_id));
      if (linkError) return res.status(400).json({ message: linkError });
    }
    await Document.insertMany(files.map(f => ({
      title: f.title || titleFromName(f.original_name),
      description: '',
      class_id: pack.class_id, course_id: pack.course_id,
      category: docCategoryFor(pack.category), pack_id: pack._id,
      teacher_id: pack.teacher_id,
      filename: f.filename, original_name: f.original_name,
      file_size: f.size || null, mime_type: f.mime_type, file_url: f.file_url,
      linked_doc_id: pack.category === 'marking_scheme' ? f.linked_doc_id : null,
    })));
    await DocumentPack.updateOne({ _id: pack._id }, { $set: { updated_at: new Date() } });

    try {
      const cls = pack.class_id ? await Class.findById(pack.class_id).populate('students', 'email').lean() : null;
      await createInAppNotification({
        title: `${CATEGORY_LABELS[normalisePackCategory(pack.category, 'assessment')]} Updated: ${pack.name}`,
        message: `${files.length} new file${files.length === 1 ? '' : 's'} added to "${pack.name}"${cls?.name ? ' in ' + cls.name : ''}.`,
        type: 'info',
        classId: pack.class_id || null,
        teacherId: req.session.user.id,
        linkType: 'assessment_material',
        linkId: pack._id,
        courseId: pack.course_id || null,
      });
      const studentEmails = cls?.students?.map(st => st.email).filter(Boolean) || [];
      if (studentEmails.length) {
        const [teacher, teacherEmail, course] = await Promise.all([
          User.findById(req.session.user.id, 'name').lean(),
          getTeacherEmail(req.session.user.id),
          pack.course_id ? Course.findById(pack.course_id, 'name code').lean() : null,
        ]);
        await notifyMaterialShared({
          studentEmails, teacherEmail,
          packName: pack.name, packId: pack._id, category: normalisePackCategory(pack.category, 'assessment'), description: '', added: true,
          files: files.map(f => ({ title: f.title || titleFromName(f.original_name), original_name: f.original_name, mime_type: f.mime_type, size: f.size })),
          className: cls?.name || null, moduleName: course?.name, moduleCode: course?.code,
          teacherName: teacher?.name || 'Your teacher',
        }).catch(err => console.error('Email error:', err.message));
      }
    } catch (err) { console.error('Notification error (pack add):', err.message); }

    res.status(201).json({ message: 'Files added to the pack' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// ── PUT /documents/packs/:id/files/:docId  { title?, file? } ────────────────
// Rename a file inside the pack and/or replace it with a new upload.
const updatePackFile = async (req, res) => {
  try {
    const pack = await loadOwnPack(req, res);
    if (!pack) return;
    const doc = await Document.findOne({ _id: req.params.docId, pack_id: pack._id });
    if (!doc) return res.status(404).json({ message: 'File not found in this pack' });

    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim();
      if (!title) return res.status(400).json({ message: 'The file needs a name.' });
      doc.title = title;
    }
    if (pack.category === 'marking_scheme' && req.body.linked_doc_id !== undefined) {
      const linkError = await checkAssessmentLinks(req.session.user.id, pack.class_id, pack.course_id, [req.body.linked_doc_id]);
      if (linkError) return res.status(400).json({ message: linkError });
      doc.linked_doc_id = req.body.linked_doc_id;
    }
    let oldFile = null;
    if (req.body.file) {
      const [nf] = cleanFiles([req.body.file]);
      if (!nf) return res.status(400).json({ message: 'The replacement file could not be accepted.' });
      oldFile = { filename: doc.filename, original_name: doc.original_name, mime_type: doc.mime_type };
      doc.filename = nf.filename; doc.original_name = nf.original_name;
      doc.mime_type = nf.mime_type; doc.file_url = nf.file_url; doc.file_size = nf.size || null;
      doc.download_count = 0;
    }
    await doc.save();
    if (oldFile) await destroyCloudFile(oldFile);
    await DocumentPack.updateOne({ _id: pack._id }, { $set: { updated_at: new Date() } });
    res.json({ message: 'File updated' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// ── GET /documents/packs/:id/download → ZIP of every file in the pack ───────
async function resolvePack(id, user) {
  if (!mongoose.isValidObjectId(id)) return null;
  if (user.role === 'teacher') return DocumentPack.findOne({ _id: id, teacher_id: user.id }).lean();
  if (user.role === 'admin') return DocumentPack.findById(id).lean();
  const accessibleIds = await getAccessibleClassIds(user.id);
  return DocumentPack.findOne({ _id: id, class_id: { $in: accessibleIds } }).lean();
}

const downloadPack = async (req, res) => {
  try {
    const pack = await resolvePack(req.params.id, req.session.user);
    if (!pack) return res.status(404).json({ message: 'Pack not found' });
    const docs = await Document.find({ pack_id: pack._id, file_url: { $ne: null } }).sort({ created_at: 1 }).lean();
    if (!docs.length) return res.status(404).json({ message: 'This pack has no files yet.' });

    const zipName = buildDownloadFilename(pack.name, 'pack.zip');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(zipName)}`);

    const archive = archiver('zip', { zlib: { level: 1 } }); // files are mostly PDFs/Office docs — already compressed
    archive.on('error', (err) => {
      console.error('Pack zip error:', err.message);
      if (!res.headersSent) res.status(500).json({ message: 'Could not build the download.' });
      else res.destroy(err);
    });
    archive.pipe(res);

    const used = new Set();
    let added = 0;
    for (const d of docs) {
      let up;
      try {
        up = await fetch(d.file_url);
        if (!up.ok || !up.body) throw new Error(`Upstream responded ${up.status}`);
      } catch (err) {
        console.error(`Pack zip: skipping "${d.title}":`, err.message);
        continue;
      }
      // Unique name inside the zip: "Title.pdf", "Title (2).pdf", …
      let name = buildDownloadFilename(d.title, d.original_name);
      if (used.has(name.toLowerCase())) {
        const dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        let n = 2;
        while (used.has(`${base} (${n})${ext}`.toLowerCase())) n++;
        name = `${base} (${n})${ext}`;
      }
      used.add(name.toLowerCase());
      // One file at a time keeps memory flat and the connection steady.
      const entryDone = new Promise(resolve => archive.once('entry', resolve));
      archive.append(Readable.fromWeb(up.body), { name });
      await entryDone;
      added++;
    }
    if (!added) {
      archive.abort();
      if (!res.headersSent) return res.status(502).json({ message: 'The files could not be fetched. Please try again.' });
      return res.end();
    }
    Document.updateMany({ pack_id: pack._id }, { $inc: { download_count: 1 } }).catch(() => {});
    await archive.finalize();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ message: err.message });
    else res.destroy(err);
  }
};

module.exports = { getPacks, createPack, updatePack, deletePack, addPackFiles, updatePackFile, downloadPack };