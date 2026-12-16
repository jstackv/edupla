const side = (text, n, extra = {}) => ({ text, tag: 'a, button', n, dir: 'right', len: 80, ...extra });
const btn = (text, n, dir = 'left', extra = {}) => ({ text, tag: 'button, a', n, dir, len: 70, ...extra });
const tab = (t) => ({ click: t });
const tabMark = (text, n) => ({ text, tag: 'button, [role=tab]', n, dir: 'down', len: 55 });
export default [
  { id: 'dashboard', route: '/admin/dashboard', marks: [side('Teachers', 1), side('Students', 2), side('Curriculum', 3), side('Online Performance', 4), side('Subscription Plan', 5)] },
  { id: 'teachers', route: '/admin/teachers', marks: [btn('New Teacher', 1), btn('Reset password', 2, 'left', { nth: 0 }), { selector: 'input[placeholder]', n: 3, dir: 'up', len: 50 }] },
  { id: 'teacher-new', route: '/admin/teachers', steps: [{ click: 'New Teacher' }], marks: [] },
  { id: 'classes', route: '/admin/classes', marks: [btn('New Class', 1), btn('Manage', 2, 'down', { nth: 0 }), btn('Edit Class', 3, 'down', { nth: 0 })] },
  { id: 'class-new', route: '/admin/classes', steps: [{ click: 'New Class' }], marks: [] },
  { id: 'class-manage', route: '/admin/classes', steps: [{ click: 'Manage' }, { wait: 800 }], marks: [] },
  { id: 'students', route: '/admin/students', marks: [btn('New Student', 1), btn('Filters', 2, 'down'), btn('Reset password', 3, 'left', { nth: 0 })] },
  { id: 'student-new', route: '/admin/students', steps: [{ click: 'New Student' }], marks: [] },
  { id: 'curriculum', route: '/admin/assessments', marks: [btn('Add Module', 1), tabMark('Academic Year', 2), tabMark('Mark Submissions', 3), tabMark('Reports', 4)] },
  { id: 'module-new', route: '/admin/assessments', steps: [{ click: 'Add Module' }, { wait: 600 }], marks: [] },
  { id: 'year', route: '/admin/assessments', steps: [{ click: 'Academic Year', nth: 1, tag: 'button, [role=tab]' }, { wait: 800 }], marks: [] },
  { id: 'submissions', route: '/admin/assessments', steps: [tab('Mark Submissions')], marks: [] },
  { id: 'submissions-class', route: '/admin/assessments', steps: [tab('Mark Submissions'), { click: 'L5 SOD' }, { wait: 800 }], marks: [] },
  { id: 'submissions-review', route: '/admin/assessments', steps: [tab('Mark Submissions'), { click: 'L5 SOD' }, { click: 'UWIMANA Grace' }, { wait: 1200 }], marks: [] },
  { id: 'submissions-detail', route: '/admin/assessments', steps: [tab('Mark Submissions'), { click: 'L5 SOD' }, { click: 'UWIMANA Grace' }, { click: 'IoT WEB APPLICATI' }, { wait: 1000 }, { click: 'Integrated Assessment' }, { wait: 900 }], marks: [btn('Approve', 1, 'up', { exact: true, tag: 'button' }), btn('Reject', 2, 'up', { exact: true, tag: 'button' }), { text: 'Integrated Assessment', tag: 'button', n: 3, dir: 'up', len: 55 }] },
  { id: 'discipline-detail', route: '/admin/assessments', steps: [tab('Discipline Marks'), { click: 'L5 SOD', tag: 'div, button' }, { wait: 1200 }], marks: [btn('Approve', 1, 'up', { exact: true, tag: 'button' }), btn('Reject', 2, 'up', { exact: true, tag: 'button' })] },
  { id: 'discipline', route: '/admin/assessments', steps: [tab('Discipline Marks')], marks: [] },
  { id: 'reports', route: '/admin/assessments', steps: [tab('Reports')], marks: [{ text: 'Class Report', tag: 'button, div', n: 1, dir: 'down', len: 60 }, { text: 'Single Student', tag: 'button, div', n: 2, dir: 'down', len: 60 }, { text: 'Assessment Results', tag: 'button, div', n: 3, dir: 'down', len: 60 }] },
  { id: 'report-settings', route: '/admin/assessments', steps: [tab('Report Settings')], marks: [] },
  { id: 'online-performance', route: '/admin/online-performance', marks: [] },
  { id: 'online-class', route: '/admin/online-performance', steps: [{ click: 'L5 SOD' }, { wait: 1200 }], marks: [] },
  { id: 'tvet-settings', route: '/admin/settings', marks: [btn('Add Configuration', 1, 'up')] },
  { id: 'subscription', route: '/admin/subscription', marks: [btn('Add Subscription', 1)] },
];
