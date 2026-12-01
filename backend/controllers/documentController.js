const mongoose = require('mongoose');
const { Document, Class, Course, User } = require('../models/db');
const { cloudinary, getResourceType } = require('../middleware/upload');
const { notifyDocumentPosted } = require('../services/emailService');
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

const getDocuments = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 10, classId, courseId, category } = req.query;
    const skip = (page - 1) * limit;
    const userId = new mongoose.Types.ObjectId(req.session.user.id);
    const role = req.session.user.role;
    const searchRegex = new RegExp(search, 'i');

    // Scope = WHICH documents this user may see (role / class / module),
    // before search and category are applied.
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
          return res.status(403).json({ message: 'You do not have access to that class.' });
        }
        targetClassIds = [new mongoose.Types.ObjectId(classId)];
      } else {
        const myClasses = await Class.find({ students: userId }, '_id').lean();
        targetClassIds = myClasses.map(c => c._id);
      }
      scope.class_id = { $in: targetClassIds };
    }
    // Admin: all documents (scope stays as built from classId / courseId).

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
      Document.aggregate([
        { $match: scope },
        { $group: { _id: { $cond: [{ $eq: ['$category', 'assessment'] }, 'assessment', 'note'] }, n: { $sum: 1 } } },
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
    // A teacher may post a note into a class either because they're the
    // class teacher / a co-teacher of the WHOLE class, OR because they're
    // the assigned teacher of the specific MODULE being posted to — e.g. a
    // subject teacher who teaches "Website Development" in this class but
    // isn't its class teacher. Only rejecting when neither is true means a
    // module teacher can post to every module actually assigned to them,
    // not just classes where they hold the class-teacher role.
    if (classId) {
      const [teacherClass, teacherCourse] = await Promise.all([
        Class.findOne({
          _id: classId,
          $or: [{ teacher_id: req.session.user.id }, { extra_teachers: req.session.user.id }],
        }).lean(),
        courseId
          ? Course.findOne({
              _id: courseId,
              teacher_id: req.session.user.id,
              $or: [{ class_id: classId }, { class_ids: classId }],
            }).lean()
          : null,
      ]);
      if (!teacherClass && !teacherCourse) return res.status(403).json({ message: 'You are not assigned to this class.' });
    }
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
        await notifyDocumentPosted({
          studentEmails, teacherEmail,
          documentTitle: title, className,
          teacherName: teacher?.name || 'Your teacher',
          description, category,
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
    // Delete from Cloudinary
    if (doc.filename) {
      try {
        await cloudinary.uploader.destroy(doc.filename, { resource_type: getResourceType(doc.original_name, doc.mime_type) });
      } catch (cloudErr) {
        console.error('Cloudinary delete error:', cloudErr.message);
      }
    }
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

module.exports = { getDocuments, uploadDocument, updateDocument, deleteDocument, downloadDocument, viewDocument, getOtherClasses };