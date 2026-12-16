const side = (text, n, extra = {}) => ({ text, tag: 'a, button', n, dir: 'right', len: 80, ...extra });
const CLS = { click: 'L5 SOD' }, MOD = { click: 'DEVELOP MOBILE' };
const btn = (text, n, dir = 'left', extra = {}) => ({ text, tag: 'button, a', n, dir, len: 70, ...extra });
export default [
  { id: 'dashboard', route: '/teacher/dashboard', marks: [side('Resource Library', 1), side('Task Manager', 2), side('Marks Recording', 3), side('Assessments', 4), side('Broadcasts', 5)] },
  { id: 'classes', route: '/teacher/classes', marks: [] },
  { id: 'students', route: '/teacher/students', marks: [{ selector: 'input[placeholder]', n: 1, dir: 'up', len: 50 }] },
  // Resource Library
  { id: 'lib-classes', route: '/teacher/documents', marks: [{ text: 'L5 SOD', tag: 'button, a, div', n: 1, dir: 'left', len: 80 }] },
  { id: 'lib-modules', route: '/teacher/documents', steps: [CLS], marks: [{ text: 'DEVELOP MOBILE', tag: 'button, a, div', n: 1, dir: 'left', len: 80 }] },
  { id: 'lib-categories', route: '/teacher/documents', steps: [CLS, MOD], marks: [btn('New Pack', 1), { text: 'Past Papers', tag: 'button, div', n: 2, dir: 'down', len: 60 }, btn('Show Notes', 3, 'left', { nth: 0 })] },
  { id: 'lib-newpack', route: '/teacher/documents', steps: [CLS, MOD, { click: 'New Pack' }], marks: [{ text: 'Create pack', tag: 'button', n: 1, dir: 'up', len: 60 }] },
  // Task Manager
  { id: 'tasks-kinds', route: '/teacher/assignments', steps: [CLS, MOD, { click: 'Assignment' }], marks: [btn('Individual', 1), btn('Group Discussion', 2, 'right')] },
  { id: 'tasks-new', route: '/teacher/assignments', steps: [CLS, MOD, { click: 'Assignment' }, { click: 'Individual' }, { click: 'New Assignment' }, { wait: 700 }], marks: [] },
  { id: 'tasks-submissions', route: '/teacher/assignments', steps: [CLS, MOD, { click: 'Assignment' }, { click: 'Individual' }, { click: 'Submissions' }, { wait: 1000 }], marks: [] },
  { id: 'tasks-list', route: '/teacher/assignments', steps: [CLS, MOD, { click: 'Assignment' }, { click: 'Individual' }], marks: [btn('New Assignment', 1, 'down'), btn('Submissions', 2, 'left', { nth: 0 }), btn('Grade', 3, 'left', { nth: 0 })] },
  // Marks Recording
  { id: 'marks-classes', route: '/teacher/assessments-grade', marks: [{ text: 'L5 SOD', tag: 'button', n: 1, dir: 'left', len: 80 }, btn('Term 1', 2, 'down', { tag: 'button' })] },
  { id: 'marks-list', route: '/teacher/assessments-grade', steps: [CLS, MOD], marks: [btn('New Assessment', 1), btn('Marks Report', 2, 'down'), btn('Marks', 3, 'left', { exact: true, tag: 'button' })] },
  { id: 'marks-new', route: '/teacher/assessments-grade', steps: [CLS, MOD, { click: 'New Assessment' }], marks: [btn('Create Assessment', 1, 'up')] },
  { id: 'marks-entry', route: '/teacher/assessments-grade', steps: [CLS, MOD, { click: 'Marks', exact: true }, { wait: 800 }], marks: [btn('Save draft', 1, 'up'), btn('Submit for review', 2, 'up'), btn('Bulk entry', 3, 'down')] },
  { id: 'marks-bulk', route: '/teacher/assessments-grade', steps: [CLS, MOD, { click: 'Marks', exact: true }, { wait: 800 }, { click: 'Bulk entry' }, { wait: 700 }], marks: [btn('Upload marks file', 1, 'down'), btn('Excel template', 2, 'down')] },
  { id: 'marks-report', route: '/teacher/assessments-grade', steps: [CLS, MOD, { click: 'Marks Report' }, { wait: 1500 }], marks: [btn('Print / PDF', 1, 'down')] },
  // Online assessments
  { id: 'online-classes', route: '/teacher/assessments', marks: [] },
  { id: 'online-list', route: '/teacher/assessments', steps: [CLS, MOD], marks: [btn('Create New Assessment', 1), btn('Questions', 2, 'down', { nth: 0 }), btn('Update Sharing', 3, 'down', { nth: 0 }), btn('Results', 4, 'down', { nth: 0, exact: true })] },
  { id: 'online-addattempt', route: '/teacher/assessments', steps: [CLS, MOD, { click: 'Add Attempt' }, { wait: 800 }], marks: [] },
  { id: 'online-new', route: '/teacher/assessments', steps: [CLS, MOD, { click: 'Create New Assessment' }], marks: [] },
  { id: 'online-questions', route: '/teacher/assessments', steps: [CLS, MOD, { click: 'Questions' }, { wait: 1000 }], marks: [] },
  { id: 'online-share', route: '/teacher/assessments', steps: [CLS, MOD, { click: 'Update Sharing' }, { wait: 800 }], marks: [] },
  { id: 'online-results', route: '/teacher/assessments', steps: [CLS, MOD, { click: 'View Results' }, { click: 'Flutter Widgets Quiz' }, { wait: 2200 }], marks: [] },
  // Broadcasts / Discussion / Discipline
  { id: 'announcements', route: '/teacher/announcements', marks: [{ text: 'New Announcement', tag: 'button', n: 1, dir: 'left', len: 80 }] },
  { id: 'announce-new', route: '/teacher/announcements', steps: [{ click: 'New Announcement' }, { wait: 600 }], marks: [] },
  { id: 'groups', route: '/teacher/groups', marks: [btn('New', 1, 'left', { exact: true })] },
  { id: 'groups-new', route: '/teacher/groups', steps: [{ click: 'New', exact: true }], marks: [btn('Create Group', 1, 'up')] },
  { id: 'discipline', route: '/teacher/discipline', marks: [] },
];
