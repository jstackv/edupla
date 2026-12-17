const mongoose = require('mongoose');
const { Document, DocumentPack, Class, Course, User } = require('../models/db');
const { cloudinary, getResourceType } = require('../middleware/upload');
const { notifyMaterialShared } = require('../services/emailService');
const { createInAppNotification, getStudentEmails, getTeacherEmail } = require('../services/notificationHelpers');
const { buildDownloadFilename, streamWithFilename } = require('../utils/downloadFilename');
const { getAccessibleClassIds, getOtherAccessibleClasses } = require('../utils/classAccess');

// "note" is the default: documents uploaded before categories existed have no
// `category` field at all, so a "note" filter must also match those.
const normaliseCategory = (c) => (c === 'assessment' ? 'assessment' : 'note');
const categoryFilter = (c) => {
  if (c === 'assessment') return { category: 'assessment' };
  if (c === 'note') return { category: { $ne: 'assessment' } };
  return {}; // no category asked for -> everything (keeps older callers working)
};

// Scope = WHICH documents (or packs) this user may see — by role, class and
// module — before search/category are applied. Throws {status, message} when
// a student asks for a class they may not browse.
const buildScope = async (req) => {
  const { classId, courseId } = req.query;
  const userId = new mongoose.Types.ObjectId(req.session.user.id);
  const role = req.session.user.role;
  const scope = {};
  if (classId)  scope.class_id  = new mongoose.Types.ObjectId(classId);
  if (courseId) scope.course_id = new mongoose.Types.ObjectId(courseId);

  if (role === 'teacher') {
    scope.teacher_id = userId;
  } else if (role === 'student') {
    // Student: by default, only docs from the student's OWN class(es). An
    // explicit `classId` lets them deliberately browse a lower-level class
    // of the same trade instead (the "View other contents" picker on the
    // frontend) — validated against getAccessibleClassIds so a student
    // can't just pass an arbitrary id.
    let targetClassIds;
    if (classId) {
      const accessibleIds = await getAccessibleClassIds(userId);
      if (!accessibleIds.includes(String(classId))) {
        const err = new Error('You do not have access to that class.');
        err.status = 403;
        throw err;
      }
      targetClassIds = [new mongoose.Types.ObjectId(classId)];
    } else {
      const myClasses = await Class.find({ students: userId }, '_id').lean();
      targetClassIds = myClasses.map(c => c._id);
    }
    scope.class_id = { $in: targetClassIds };
  }
  // Admin: all documents (scope stays as built from classId / courseId).
  return scope;
};

// A teacher may post into a class because they're its class teacher / a
// co-teacher, OR because they're the assigned teacher of the specific MODULE —
// e.g. a subject teacher who isn't the class teacher.
const teacherMayPost = async (teacherId, classId, courseId) => {
  if (!classId) return true;
  const [teacherClass, teacherCourse] = await Promise.all([
    Class.findOne({ _id: classId, $or: [{ teacher_id: teacherId }, { extra_teachers: teacherId }] }).lean(),
    courseId
      ? Course.findOne({ _id: courseId, teacher_id: teacherId, $or: [{ class_id: classId }, { class_ids: classId }] }).lean()
      : null,
  ]);
  return !!(teacherClass || teacherCourse);
};

// Removes a stored file from Cloudinary (best effort, never throws).
// Cloudinary only deletes a file when the resource type matches how it was
// stored, and answers "not found" otherwise — so if the expected type misses we
// try the others instead of silently leaving the file behind. `invalidate`
// also clears it from the CDN cache so an old link stops working at once.
const destroyCloudFile = async (doc) => {
  if (!doc?.filename) return false;
  const expected = getResourceType(doc.original_name, doc.mime_type);
  const order = [expected, ...['image', 'raw', 'video'].filter(t => t !== expected)];
  for (const type of order) {
    try {
      const result = await cloudinary.uploader.destroy(doc.filename, { resource_type: type, invalidate: true });
      if (result?.result === 'ok') return true;
    } catch (cloudErr) {
      console.error(`Cloudinary delete error (${type}):`, cloudErr.message);
    }
  }
  console.warn(`Cloudinary: "${doc.filename}" was not found to delete (already gone, or never stored).`);
  return false;
};

const getDocuments = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 10, category } = req.query;
    const skip = (page - 1) * limit;
    const searchRegex = new RegExp(search, 'i');

    let scope;
    try { scope = await buildScope(req); }
    catch (e) { if (e.status) return res.status(e.status).json({ message: e.message }); throw e; }

    const filter = {
      ...scope,
      $or: [{ title: searchRegex }, { description: searchRegex }],
      ...categoryFilter(category),
    };

    const [docs, total, countRows] = await Promise.all([
      Document.find(filter).sort({ created_at: -1 }).skip(skip).limit(parseInt(limit))
        .populate('class_id', 'name').populate('teacher_id', 'name')
        .populate('course_id', 'name code category').lean(),
      Document.countDocuments(filter),
      // Per-category totals for the whole scope (ignores search/category) —
      // drives the count badges on the Notes / Assessment material tabs.
      // For assessment material the unit is the PACK (a document without a
      // pack yet counts as a pack of its own), so the tab badge matches what
      // the Assessment Hub shows.
      Document.aggregate([
        { $match: scope },
        { $addFields: { _cat: { $cond: [{ $eq: ['$category', 'assessment'] }, 'assessment', 'note'] } } },
        { $group: { _id: { cat: '$_cat', unit: { $cond: [{ $eq: ['$_cat', 'assessment'] }, { $ifNull: ['$pack_id', '$_id'] }, '$_id'] } } } },
        { $group: { _id: '$_id.cat', n: { $sum: 1 } } },
      ]),
    ]);

    const counts = { note: 0, assessment: 0 };
    countRows.forEach(r => { counts[r._id] = r.n; });

    res.json({
      documents: docs.map(d => ({
        ...d, id: d._id,
        category: normaliseCategory(d.category),
        class_name: d.class_id?.name,
        teacher_name: d.teacher_id?.name,
        course_name: d.course_id?.name,
        course_code: d.course_id?.code,
        course_category: d.course_id?.category,
        file_url: d.file_url,
      })),
      total, counts, page: parseInt(page), limit: parseInt(limit),
    });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const uploadDocument = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const { title, description, classId, courseId } = req.body;
    const category = normaliseCategory(req.body.category);
    const isAssessment = category === 'assessment';
    if (!title) return res.status(400).json({ message: 'Title is required' });
    if (!(await teacherMayPost(req.session.user.id, classId, courseId))) return res.status(403).json({ message: 'You are not assigned to this class.' });
    const doc = await Document.create({
      title, description, class_id: classId || null,
      course_id: courseId || null,
      category,
      teacher_id: req.session.user.id,
      filename: req.file.filename,
      original_name: req.file.originalname,
      file_size: req.file.size || null,
      mime_type: req.file.mimetype,
      file_url: req.file.path,
    });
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
      await createInAppNotification({
        title: (isAssessment ? 'New Assessment Material: ' : 'New Document: ') + title,
        message: (teacher?.name || 'Your teacher') + ' shared ' + (isAssessment ? 'assessment material ' : '') + '"' + title + '"' + (className ? ' in ' + className : '') + '.',
        type: 'info',
        classId: classId || null,
        teacherId: req.session.user.id,
        linkType: isAssessment ? 'assessment_material' : 'document',
        linkId: doc._id,
        courseId: courseId || null,
      });
      if (studentEmails.length) {
        const course = courseId ? await Course.findById(courseId, 'name code').lean() : null;
        await notifyMaterialShared({
          studentEmails, teacherEmail,
          packName: title, packId: doc._id, category: isAssessment ? 'assessment' : 'notes', description,
          files: [{ title, original_name: req.file.originalname, mime_type: req.file.mimetype, size: req.file.size }],
          className, moduleName: course?.name, moduleCode: course?.code,
          teacherName: teacher?.name || 'Your teacher',
        }).catch(err => console.error('Email error:', err.message));
      }
    } catch (err) { console.error('Notification error (document):', err.message); }
    res.status(201).json({ message: isAssessment ? 'Assessment material uploaded' : 'Document uploaded', id: doc._id });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const updateDocument = async (req, res) => {
  try {
    const { title, description, classId, courseId, category } = req.body;
    const update = { title, description, class_id: classId || null, course_id: courseId || null };
    // Only touch the category when the caller sent one, so older clients that
    // edit title/description don't silently reset it.
    if (category !== undefined) update.category = normaliseCategory(category);
    const result = await Document.findOneAndUpdate(
      { _id: req.params.id, teacher_id: req.session.user.id },
      update
    );
    if (!result) return res.status(404).json({ message: 'Document not found' });
    res.json({ message: 'Document updated' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const deleteDocument = async (req, res) => {
  try {
    const doc = await Document.findOneAndDelete({ _id: req.params.id, teacher_id: req.session.user.id });
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    await destroyCloudFile(doc);
    if (doc.pack_id) await DocumentPack.updateOne({ _id: doc.pack_id }, { $set: { updated_at: new Date() } }).catch(() => {});
    res.json({ message: 'Document deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const resolveDocument = async (id, userId, role) => {
  if (role === 'teacher') {
    return Document.findOne({ _id: id, teacher_id: userId }).lean();
  }
  if (role === 'admin') {
    return Document.findById(id).lean();
  }
  // Student: must be enrolled in the document's class, or in a lower-level
  // class of the same trade (see utils/classAccess.js).
  const accessibleIds = await getAccessibleClassIds(userId);
  let doc = await Document.findOne({ _id: id, class_id: { $in: accessibleIds } }).lean();
  if (!doc) doc = await Document.findOne({ _id: id, class_id: null }).lean();
  return doc;
};

const downloadDocument = async (req, res) => {
  try {
    const doc = await resolveDocument(req.params.id, req.session.user.id, req.session.user.role);
    if (!doc || !doc.file_url) return res.status(404).json({ message: 'Document not found' });
    Document.updateOne({ _id: req.params.id }, { $inc: { download_count: 1 } }).catch(() => {});
    const filename = buildDownloadFilename(doc.title, doc.original_name);
    await streamWithFilename(res, doc.file_url, filename);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const viewDocument = async (req, res) => {
  try {
    const doc = await resolveDocument(req.params.id, req.session.user.id, req.session.user.role);
    if (!doc || !doc.file_url) return res.status(404).json({ message: 'Document not found' });
    const filename = buildDownloadFilename(doc.title, doc.original_name);
    await streamWithFilename(res, doc.file_url, filename, 'inline');
  } catch (err) { res.status(500).json({ message: err.message }); }
};

const getOtherClasses = async (req, res) => {
  try {
    if (req.session.user.role !== 'student') return res.json({ classes: [] });
    const classes = await getOtherAccessibleClasses(new mongoose.Types.ObjectId(req.session.user.id));
    res.json({
      classes: classes.map(c => ({
        id: c._id, name: c.name, level: c.level, trade: c.trade,
        program_qualification_title: c.program_qualification_title || null,
      })),
    });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

module.exports = { getDocuments, uploadDocument, updateDocument, deleteDocument, downloadDocument, viewDocument, getOtherClasses, buildScope, teacherMayPost, destroyCloudFile, normaliseCategory };