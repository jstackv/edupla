/* Seeds a FICTIONAL demo school into a throw-away database so the user-guide
   screenshots never contain real people. Run via `node tools/user-guide/seed.js`
   with MONGODB_URI / DB_NAME set (see up.sh). Everything here is made up. */
const path = require('path');
const { createRequire } = require('module');
const req = createRequire(path.join(__dirname, '../../backend/'));
const mongoose = req('mongoose');
const bcrypt = req('bcryptjs');
const M = req('./models/db');

const PASSWORD = 'Demo@1234';
let seedN = 42;
const rnd = () => { seedN |= 0; seedN = (seedN + 0x6D2B79F5) | 0; let t = Math.imul(seedN ^ (seedN >>> 15), 1 | seedN); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const between = (a, b) => Math.round(a + rnd() * (b - a));
const now = new Date();
const days = (n) => new Date(now.getTime() + n * 86400000);
const hours = (n) => new Date(now.getTime() + n * 3600000);
const oid = () => new mongoose.Types.ObjectId();

const SURNAMES = ['UWASE','NSHUTI','IRAKOZE','MUGISHA','KAMANZI','HAKIZIMANA','UMUTONI','NIYONSENGA','BIZIMANA','MUKESHIMANA','NDAYISABA','IRADUKUNDA','TUYISHIME','KAYITESI','TUYISENGE','MUTONI','HABIYAREMYE','INGABIRE','MANZI','KWIZERA','UWINEZA','NKUNDA','ISHIMWE','GASANA','RUTAYISIRE','MBABAZI','CYUZUZO','NIYIGENA','HIRWA','TETA','KEZA','BYIRINGIRO','ABIJURU','DUSENGE','IMENA','SIBOMANA','TUYIZERE','MUNYANEZA','RUGAMBA','ISHEJA'];
const GIVEN = ['Alice Marie','Eric','Diane','Patrick','Grace','Jean Paul','Sandrine','Olivier','Chantal','Fabrice','Joyce','Claude','Esther','David','Clarisse','Emmanuel','Aline','Bosco','Linda','Samuel','Josiane','Kevin','Nadine','Yves','Pacific','Vestine','Aimable','Divine','Prince','Merci','Laetitia','Franck','Belyse','Moise','Carine','Innocent','Gisele','Thierry','Peace','Gad'];

async function main() {
  await M.connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map(m => m.syncIndexes().catch(() => {})));
  const hash = await bcrypt.hash(PASSWORD, 8);
  const mkUser = (o) => M.User.create({ password: hash, is_active: true, ...o });

  /* ── Platform owner (super admin) and three schools ── */
  const sup = await mkUser({ name: 'EDUPLA Platform Owner', email: 'superadmin@demo.edupla.rw', role: 'admin', is_super_admin: true });
  const school = await mkUser({ name: 'Kigali Technical School', email: 'admin@demo.edupla.rw', role: 'admin', created_by: sup._id, phone: '0788 123 456',
    billing: { status: 'active', paid_until: days(74), trial_ends_at: days(-30) } });
  const school2 = await mkUser({ name: 'Lakeside TVET Institute', email: 'admin2@demo.edupla.rw', role: 'admin', created_by: sup._id, phone: '0788 222 333',
    billing: { status: 'trialing', trial_ends_at: days(9) } });
  const school3 = await mkUser({ name: 'Hillview Polytechnic', email: 'admin3@demo.edupla.rw', role: 'admin', created_by: sup._id, phone: '0788 444 555',
    billing: { status: 'overdue', paid_until: days(-12), trial_ends_at: days(-60) } });

  /* ── Plans & payments ── */
  const plans = await M.SubscriptionPlan.insertMany([
    { name: '1 Month', amount: 50000, days: 30, sort_order: 1 },
    { name: '1 Term (3 months)', amount: 135000, days: 90, sort_order: 2 },
    { name: '1 Year', amount: 480000, days: 365, sort_order: 3 },
  ]);
  await M.Payment.insertMany([
    { admin_id: school._id, method: 'api', reference_id: 'EDU-0001', external_id: 'MTN-88123', amount: 135000, currency: 'RWF', phone: '0788123456', plan_days: 90, plan_name: '1 Term (3 months)', status: 'SUCCESSFUL', paid_until_before: days(-16), paid_until_after: days(74) },
    { admin_id: school3._id, method: 'manual', reference_id: 'EDU-0002', external_id: 'MANUAL-77', amount: 50000, currency: 'RWF', phone: '0788444555', plan_days: 30, plan_name: '1 Month', status: 'PENDING' },
    { admin_id: school2._id, method: 'api', reference_id: 'EDU-0003', external_id: 'MTN-88124', amount: 50000, currency: 'RWF', phone: '0788222333', plan_days: 30, plan_name: '1 Month', status: 'FAILED', failure_reason: 'Payment not approved by the customer' },
  ]);

  /* ── Levels, trades, program ── */
  for (const [v, l] of [['L3', 'Level 3'], ['L4', 'Level 4'], ['L5', 'Level 5']]) await M.Level.create({ value: v, label: l, created_by: school._id });
  for (const [v, l] of [['SOD', 'Software Development'], ['NIT', 'Networking and Internet Technology']]) await M.Trade.create({ value: v, label: l, created_by: school._id });
  const prog = await M.ProgramConfig.create({ sector: 'ICT and Multimedia', trade: 'Software Development', qualificationTitle: 'Software Development', rtqfLevel: 'Level 5', created_by: school._id });

  /* ── Teachers ── */
  const T = {};
  const tdata = [
    ['t1', 'NIYONZIMA Claude', 'teacher@demo.edupla.rw'], ['t2', 'UWIMANA Grace', 'grace@demo.edupla.rw'], ['t3', 'HABIMANA Jean Paul', 'jp@demo.edupla.rw'],
    ['t4', 'MUKAMANA Esther', 'esther@demo.edupla.rw'], ['t5', 'NSENGIMANA David', 'david@demo.edupla.rw'],
  ];
  for (const [k, name, email] of tdata) T[k] = await mkUser({ name, email, role: 'teacher', created_by: school._id, phone: '07' + between(80000000, 89999999) });

  /* ── Students & classes ── */
  const used = new Set();
  const mkStudents = async (n, level, trade, classYear, first) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      let name; do { name = `${pick(SURNAMES)} ${pick(GIVEN)}`; } while (used.has(name)); used.add(name);
      if (first && i === 0) name = 'UWASE Alice Marie';
      const email = (first && i === 0) ? 'student@demo.edupla.rw' : `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@demo.edupla.rw`;
      out.push(await mkUser({ name, email, role: 'student', created_by: school._id, level, trade, class_year: classYear }));
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  const s5 = await mkStudents(27, 'L5', 'SOD', '2026', true);
  const s3 = await mkStudents(18, 'L3', 'NIT', '2026');
  const s4 = await mkStudents(20, 'L4', 'SOD', '2026');
  const demoStudent = s5.find(s => s.email === 'student@demo.edupla.rw');

  const mkClass = (name, level, trade, teacher, students, extra = {}) => M.Class.create({
    name, level, trade, teacher_id: teacher._id, students: students.map(s => s._id), is_active: true, created_by: school._id,
    program_config_id: prog._id, program_sector: prog.sector, program_trade: prog.trade, program_qualification_title: prog.qualificationTitle, program_rtqf_level: prog.rtqfLevel, ...extra });
  const c5 = await mkClass('L5 SOD', 'L5', 'SOD', T.t1, s5);
  const c3 = await mkClass('L3 NIT', 'L3', 'NIT', T.t2, s3);
  const c4 = await mkClass('L4 SOD', 'L4', 'SOD', T.t3, s4);

  const AY = '2026-2027';
  await M.AcademicYear.create({ name: AY, is_active: true, disabled_terms: ['Term 3'], created_by: school._id });

  /* ── Modules ── */
  const mkCourse = (name, code, category, total, teacher, cls) => M.Course.create({ name, code, category, total_marks: total, teacher_id: teacher._id, class_ids: [cls._id], class_id: cls._id, created_by: school._id });
  const python = await mkCourse('PYTHON PROGRAMMING', 'GENPY501', 'General modules', 80, T.t1, c5);
  const flutter = await mkCourse('DEVELOP MOBILE APPLICATION USING FLUTTER', 'SWDMA501', 'Specific modules', 100, T.t1, c5);
  const php = await mkCourse('IoT WEB APPLICATION DEVELOPMENT USING PHP', 'SWDIW501', 'Specific modules', 100, T.t2, c5);
  const mysql = await mkCourse('DATABASE DESIGN WITH MYSQL', 'SWDDB501', 'Specific modules', 100, T.t4, c5);
  const entre = await mkCourse('ENTREPRENEURSHIP', 'CCMEN501', 'Complementary modules', 60, T.t5, c5);
  const net = await mkCourse('BASIC OF NETWORKING', 'NITBN301', 'Specific modules', 80, T.t2, c3);
  const voip = await mkCourse('SETUP VOIP SYSTEM', 'NITVS301', 'Specific modules', 80, T.t2, c3);
  const web = await mkCourse('WEB DESIGN WITH HTML AND CSS', 'SWDWD401', 'Specific modules', 100, T.t3, c4);

  /* ── Recorded marks (Marks Recording / gradebook) ── */
  const markAssessment = async ({ course, cls, teacher, title, type, status, students, filled = 1, spread = [38, 98] }) => {
    const a = await M.Assessment.create({ title, course_id: course._id, class_id: cls._id, teacher_id: teacher._id, type, term: 'Term 1', academic_year: AY, max_marks: 100, created_by: teacher._id, mode: 'marks' });
    const n = Math.round(students.length * filled);
    const marks = students.slice(0, n).map(s => ({ assessment_id: a._id, student_id: s._id, marks: between(spread[0], spread[1]), entered_by: teacher._id }));
    if (status === 'approved') marks.forEach(m => { m.approved_marks = m.marks; });
    if (marks.length) await M.Mark.insertMany(marks);
    await M.AssessmentSubmission.create({ assessment_id: a._id, status, submitted_by: status === 'draft' ? null : teacher._id, submitted_at: status === 'draft' ? null : days(-6),
      reviewed_by: status === 'approved' ? school._id : null, reviewed_at: status === 'approved' ? days(-4) : null });
    return a;
  };
  await markAssessment({ course: flutter, cls: c5, teacher: T.t1, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s5, spread: [30, 96] });
  await markAssessment({ course: flutter, cls: c5, teacher: T.t1, title: 'Formative Assessment 2', type: 'FA', status: 'approved', students: s5, spread: [55, 100] });
  await markAssessment({ course: flutter, cls: c5, teacher: T.t1, title: 'Comprehensive Assessment', type: 'CA', status: 'approved', students: s5, spread: [30, 92] });
  await markAssessment({ course: flutter, cls: c5, teacher: T.t1, title: 'Formative Assessment 3', type: 'FA', status: 'draft', students: s5, filled: 0.45, spread: [40, 95] });
  await markAssessment({ course: python, cls: c5, teacher: T.t1, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s5, spread: [45, 98] });
  await markAssessment({ course: python, cls: c5, teacher: T.t1, title: 'Comprehensive Assessment', type: 'CA', status: 'submitted', students: s5, spread: [40, 95] });
  await markAssessment({ course: php, cls: c5, teacher: T.t2, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s5, spread: [35, 96] });
  await markAssessment({ course: php, cls: c5, teacher: T.t2, title: 'Integrated Assessment', type: 'IA', status: 'submitted', students: s5, spread: [40, 92] });
  await markAssessment({ course: mysql, cls: c5, teacher: T.t4, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s5, spread: [30, 95] });
  await markAssessment({ course: net, cls: c3, teacher: T.t2, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s3, spread: [40, 95] });
  await markAssessment({ course: voip, cls: c3, teacher: T.t2, title: 'Formative Assessment', type: 'FA', status: 'draft', students: s3, filled: 0.6, spread: [40, 95] });
  await markAssessment({ course: web, cls: c4, teacher: T.t3, title: 'Formative Assessment', type: 'FA', status: 'approved', students: s4, spread: [45, 98] });

  /* ── Discipline ── */
  const dr = await M.DisciplineRecord.create({ class_id: c5._id, teacher_id: T.t1._id, term: 'Term 1', academic_year: AY, max_marks: 20, status: 'submitted', submitted_at: days(-3), created_by: school._id });
  await M.DisciplineMark.insertMany(s5.map(s => ({ discipline_record_id: dr._id, student_id: s._id, marks: between(12, 20), entered_by: T.t1._id })));

  /* ── Online (quiz) assessments ── */
  const quiz = async ({ course, cls, teacher, title, type = 'FA', questions, shared, students = [], opts = {} }) => {
    const total = questions.reduce((a, q) => a + q.marks, 0);
    const a = await M.Assessment.create({ title, course_id: course._id, class_id: cls._id, teacher_id: teacher._id, type, term: 'Term 1', academic_year: AY, max_marks: total, created_by: teacher._id, mode: 'quiz',
      instructions: 'Read every question carefully. The assessment opens in full screen and submits automatically if you leave the exam screen or when time runs out.',
      duration_minutes: 20, shuffle_questions: true, max_attempts: 2, is_shared: shared, shared_at: shared ? days(-2) : null,
      available_from: shared ? days(-2) : null, expires_at: shared ? days(5) : null, ...opts });
    const qs = await M.AssessmentQuestion.insertMany(questions.map((q, i) => ({ ...q, assessment_id: a._id, order: i })));
    for (const s of students) {
      const skill = 0.4 + rnd() * 0.6;
      let total_score = 0;
      const order = [...qs].sort(() => rnd() - 0.5);
      const answers = qs.map(q => {
        const ok = rnd() < skill; let answer, score = 0;
        if (q.type === 'mcq') { answer = ok ? q.correct_answer : [q.options.find(o => !q.correct_answer.includes(o.key)).key]; score = ok ? q.marks : 0; }
        else if (q.type === 'true_false') { answer = ok ? q.correct_answer : (q.correct_answer === 'true' ? 'false' : 'true'); score = ok ? q.marks : 0; }
        else if (q.type === 'fill_gap') { answer = ok ? q.correct_answer[0] : 'unknown'; score = ok ? q.marks : 0; }
        else if (q.type === 'matching') { answer = Object.fromEntries(q.pairs.map(p => [p.left, ok ? p.right : q.pairs[0].right])); score = ok ? q.marks : 0; }
        else { answer = 'A variable stores a value that a program can read and change while it runs.'; score = Math.round(q.marks * (0.5 + rnd() * 0.5)); }
        total_score += score;
        return { question_id: q._id, answer, auto_score: q.type === 'open' ? null : score, manual_score: q.type === 'open' ? score : null, is_correct: score === q.marks };
      });
      const started = days(-1 - rnd());
      await M.AssessmentAttempt.create({ assessment_id: a._id, student_id: s._id, attempt_number: 1, question_order: order.map(q => q._id), answers, status: 'graded',
        started_at: started, due_at: new Date(started.getTime() + 20 * 60000), submitted_at: new Date(started.getTime() + between(8, 19) * 60000), total_score, graded_by: teacher._id, graded_at: started });
    }
    return a;
  };
  const MCQ = (text, opts, correct, marks = 2) => ({ type: 'mcq', question_text: text, options: opts.map((t, i) => ({ key: 'ABCD'[i], text: t })), correct_answer: [correct], marks });
  const pyQs = [
    MCQ('Which keyword is used to define a function in Python?', ['func', 'def', 'function', 'lambda'], 'B'),
    MCQ('Which of these is a valid variable name in Python?', ['2total', 'total-marks', 'total_marks', 'total marks'], 'C'),
    MCQ('What is the output of print(type(3.14))?', ["<class 'int'>", "<class 'float'>", "<class 'str'>", "<class 'bool'>"], 'B'),
    { type: 'true_false', question_text: 'In Python, indentation is used to define a block of code.', correct_answer: 'true', marks: 1 },
    { type: 'true_false', question_text: 'A list in Python cannot be changed after it is created.', correct_answer: 'false', marks: 1 },
    { type: 'fill_gap', question_text: 'The built-in function ___ returns the number of items in a list.', correct_answer: ['len', 'len()'], marks: 2 },
    { type: 'matching', question_text: 'Match each data type with an example.', pairs: [{ left: 'int', right: '42' }, { left: 'str', right: '"Kigali"' }, { left: 'list', right: '[1, 2, 3]' }, { left: 'bool', right: 'True' }], marks: 4 },
    { type: 'open', question_text: 'Explain what a variable is and give one example.', correct_answer: 'A named place in memory that stores a value, e.g. age = 18.', marks: 6 },
  ];
  const fwQs = [
    MCQ('Which widget is used to arrange children vertically?', ['Row', 'Column', 'Stack', 'Wrap'], 'B'),
    MCQ('Which method is called to update the UI of a StatefulWidget?', ['build()', 'setState()', 'initState()', 'dispose()'], 'B'),
    { type: 'true_false', question_text: 'Everything in Flutter is a widget.', correct_answer: 'true', marks: 1 },
    { type: 'fill_gap', question_text: 'The file ___ lists the packages a Flutter project depends on.', correct_answer: ['pubspec.yaml'], marks: 2 },
    { type: 'open', question_text: 'Differentiate between StatelessWidget and StatefulWidget.', correct_answer: 'Stateless widgets never change; stateful widgets keep state that can change.', marks: 6 },
  ];
  await quiz({ course: python, cls: c5, teacher: T.t1, title: 'Python Basics Quiz', questions: pyQs, shared: true, students: s5.filter(s => s !== demoStudent).slice(0, 19) });
  const fw = await quiz({ course: flutter, cls: c5, teacher: T.t1, title: 'Flutter Widgets Quiz', questions: fwQs, shared: true, students: [demoStudent, ...s5.filter(s => s !== demoStudent).slice(0, 12)], opts: { expires_at: days(3) } });
  await quiz({ course: python, cls: c5, teacher: T.t1, title: 'Loops and Conditions Quiz', questions: pyQs.slice(0, 5), shared: false, opts: { duration_minutes: 15 } });

  /* ── Resource library ── */
  const D = (o) => M.Document.create({ file_size: between(180000, 2400000), mime_type: 'application/pdf', download_count: between(2, 40), file_url: 'https://example.com/demo.pdf', ...o });
  const note = (title, course, cls, teacher, fn) => D({ title, description: null, filename: fn, original_name: fn + '.pdf', course_id: course._id, class_id: cls._id, teacher_id: teacher._id, category: 'note' });
  await note('Introduction to Flutter and Dart', flutter, c5, T.t1, 'flutter-intro');
  await note('Widgets and Layouts', flutter, c5, T.t1, 'flutter-widgets');
  await note('State Management Basics', flutter, c5, T.t1, 'flutter-state');
  await note('Python Variables and Data Types', python, c5, T.t1, 'python-variables');
  await note('Loops, Conditions and Functions', python, c5, T.t1, 'python-loops');
  const packPast = await M.DocumentPack.create({ name: 'Past papers 2025', category: 'past_papers', class_id: c5._id, course_id: flutter._id, teacher_id: T.t1._id });
  const packModel = await M.DocumentPack.create({ name: 'Model questions — Term 1', category: 'model_questions', class_id: c5._id, course_id: python._id, teacher_id: T.t1._id });
  const packAss = await M.DocumentPack.create({ name: 'Formative Assessment 1 — Python', category: 'assessment', class_id: c5._id, course_id: python._id, teacher_id: T.t1._id });
  const packMs = await M.DocumentPack.create({ name: 'Marking guides — Python', category: 'marking_scheme', class_id: c5._id, course_id: python._id, teacher_id: T.t1._id });
  const asmt = (title, pack, fn, course) => D({ title, filename: fn, original_name: fn + '.pdf', course_id: course._id, class_id: c5._id, teacher_id: T.t1._id, category: 'assessment', pack_id: pack._id });
  await asmt('Flutter Final Exam 2025', packPast, 'flutter-exam-2025', flutter);
  await asmt('Flutter Mock Exam', packPast, 'flutter-mock', flutter);
  await asmt('Python Model Questions Set A', packModel, 'python-model-a', python);
  await asmt('Python Model Questions Set B', packModel, 'python-model-b', python);
  const faDoc = await asmt('Python Formative Assessment 1', packAss, 'python-fa1', python);
  await D({ title: 'Python Formative Assessment 1 — Marking Guide', filename: 'python-fa1-ms', original_name: 'python-fa1-ms.pdf', course_id: python._id, class_id: c5._id, teacher_id: T.t1._id, category: 'assessment', pack_id: packMs._id, linked_doc_id: faDoc._id });

  /* ── Tasks (homework, assignments, group discussion) ── */
  const task = (o) => M.Assignment.create({ class_id: c5._id, teacher_id: T.t1._id, max_score: 20, is_active: true, ...o });
  const a1 = await task({ title: 'Build a Login Screen in Flutter', description: 'Create a login screen with an email field, a password field and a Sign in button. Submit a short PDF with screenshots of your app.', course_id: flutter._id, deadline: days(5), task_type: 'assignment', max_score: 30 });
  const a2 = await task({ title: 'Python Exercises: Loops', description: 'Solve exercises 1 to 8 on page 24 of your notes.', course_id: python._id, deadline: days(2), task_type: 'homework', max_score: 10 });
  const a3 = await task({ title: 'Flutter Widgets Revision', description: 'Answer the revision questions about widgets and layouts.', course_id: flutter._id, deadline: days(-3), task_type: 'homework', max_score: 10 });
  const sub = (a, s, graded, max) => M.Submission.create({ assignment_id: a._id, student_id: s._id, notes: 'Submitted as requested.', filename: 'work', original_name: 'my-work.pdf', file_url: 'https://example.com/demo.pdf', submitted_at: hours(-between(2, 70)), score: graded ? between(Math.round(max * 0.5), max) : null, feedback: graded ? 'Good work. Keep it up!' : null, graded_at: graded ? hours(-5) : null });
  for (const s of s5.slice(0, 15)) if (s !== demoStudent) await sub(a1, s, false, 30);
  for (const s of s5.slice(0, 9)) if (s !== demoStudent) await sub(a2, s, false, 10);
  for (const s of s5) await sub(a3, s, true, 10);
  // Group (discussion) project
  const batch = oid();
  const others = s5.filter(s => s !== demoStudent);
  const gm = (i) => (i === 0 ? [demoStudent, ...others.slice(0, 5)] : others.slice(5 + (i - 1) * 6, 5 + i * 6));
  const tgs = [];
  for (let i = 0; i < 4; i++) tgs.push(await M.TaskGroup.create({ name: `Team ${i + 1}`, batch_id: batch, batch_name: 'Mobile app teams', class_id: c5._id, course_id: flutter._id, teacher_id: T.t1._id, members: gm(i).map(s => s._id) }));
  await task({ title: 'Mobile App Prototype — Group Project', description: 'Work in your team to design and present a small mobile app prototype.', course_id: flutter._id, deadline: days(9), task_type: 'assignment', mode: 'discussion', group_ids: tgs.map(g => g._id), max_score: 40 });

  /* ── Announcements ── */
  const ann = (title, content, cls, ago) => M.Announcement.create({ title, content, class_id: cls ? cls._id : null, teacher_id: T.t1._id, created_at: days(-ago) });
  await ann('Python Model Questions Uploaded', "Dear Students,\n\nPlease be informed that the model questions for the PYTHON PROGRAMMING module have been uploaded to the EDUPLA platform.\n\nHow to access them:\nLog in to EDUPLA.\nOpen Study Materials.\nSelect your module.\nOpen Model questions.\n\nImportant: Share this information with colleagues who have not yet signed in to EDUPLA.\n\nWishing you success in your exams.", c5, 11);
  await ann('New online assessment — Python Programming', "Dear Students,\n\nA new online assessment has been published on EDUPLA for the module PYTHON PROGRAMMING.\n\nOpening date: Today at 08:00\nClosing date: In five days at 23:59\nDuration: 20 minutes\n\nHow to take the assessment:\nLog in to EDUPLA.\nGo to Assessments.\nOpen the assessment and press Start Assessment.\n\nImportant: The assessment opens in full screen and is submitted automatically if you leave the exam screen.\n\nGood luck!", c5, 2);
  await ann('Revision session — Flutter', "Dear Students,\n\nA revision session will be organised to help you prepare for the Comprehensive Assessment.\n\nDate: Friday\nTime: 14:00\nVenue: Computer Lab 2\n\nWhat to prepare:\nBring your notes.\nPrepare your questions in advance.\n\nSee you there!", c5, 4);

  /* ── Discussion group ── */
  const mem = [demoStudent, ...s5.filter(s => s !== demoStudent).slice(0, 5)];
  const msg = (u, text, mins) => ({ author_id: u._id, author_name: u.name, author_role: u.role, message_type: 'text', content: text, created_at: new Date(now.getTime() - mins * 60000) });
  await M.DiscussionGroup.create({ name: 'Team 1 — Mobile app prototype', class_id: c5._id, teacher_id: T.t1._id, members: mem.map(s => s._id), team_leader: mem[1]._id,
    messages: [msg(T.t1, 'Welcome to your group. Please share your app idea by Wednesday.', 300), msg(mem[1], 'Good morning sir. We are thinking about a school canteen ordering app.', 280), msg(demoStudent, 'I can design the screens in Flutter.', 270), msg(T.t1, 'Great idea. Remember to list the main features first.', 240)] });

  console.log('SEED_OK', { users: await M.User.countDocuments(), classes: await M.Class.countDocuments(), assessments: await M.Assessment.countDocuments() });
  await mongoose.disconnect();
}
main().catch(e => { console.error('SEED_FAIL', e.message, e.errors ? Object.keys(e.errors) : ''); process.exit(1); });
