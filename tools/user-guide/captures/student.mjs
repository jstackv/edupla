const side = (text, n, extra = {}) => ({ text, tag: 'a, button', n, dir: 'right', len: 80, ...extra });
const answerAll = async (page) => {
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => {
      const opt = document.querySelector('.mm-opt'); if (opt) opt.click();
      const sel = document.querySelector('select.mm-field'); if (sel && sel.options.length > 1) { sel.value = sel.options[1].value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    await new Promise(r => setTimeout(r, 250));
    const txt = await page.$('textarea.mm-field, input.mm-field'); if (txt) { await txt.click(); await txt.type('A variable stores a value.', { delay: 5 }); await page.evaluate(() => document.activeElement && document.activeElement.blur()); }
    const done = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Submit Assessment/.test(x.textContent)); if (b) { b.click(); return 'last'; }
      const n = [...document.querySelectorAll('button')].find(x => /^Next/.test(x.textContent.trim())); if (n) { n.click(); return 'next'; } return 'none';
    });
    await new Promise(r => setTimeout(r, 500));
    if (done === 'last' || done === 'none') break;
  }
};
const START = [{ click: 'View & Start', exact: true }];
export default [
  { id: 'login', anon: true, route: '/login', marks: [
    { selector: 'input[type=email]', n: 1, dir: 'left', len: 70 }, { selector: 'input[type=password]', n: 2, dir: 'left', len: 70 }, { text: 'Sign In', tag: 'button', n: 3, dir: 'left', len: 70 }] },
  { id: 'dashboard', route: '/student/dashboard', marks: [side('Study Materials', 1), side('Tasks', 2), side('Assessments', 3), side('My Marks', 4)] },
  { id: 'header', route: '/student/dashboard', h: 420, marks: [
    { selector: 'header button', nth: 0, n: 1, dir: 'down', len: 70 }, { selector: 'header button', nth: 1, n: 2, dir: 'down', len: 70 }, { selector: 'header button', nth: 2, n: 3, dir: 'down', len: 70 }, { selector: 'header button', nth: 3, n: 4, dir: 'down', len: 70 }] },
  { id: 'classes', route: '/student/classes', marks: [] },
  { id: 'materials-modules', route: '/student/documents', marks: [{ text: 'DEVELOP MOBILE APPLICATION', tag: 'button, a, div', n: 1, dir: 'left', len: 80 }] },
  { id: 'materials-categories', route: '/student/documents', steps: [{ click: 'DEVELOP MOBILE' }], marks: [{ text: 'Notes', tag: 'button, div', n: 1, dir: 'down', len: 60 }, { text: 'Show Notes', tag: 'button', n: 2, dir: 'left', len: 80, nth: 0 }] },
  { id: 'tasks-modules', route: '/student/assignments', marks: [] },
  { id: 'tasks-kinds', route: '/student/assignments', steps: [{ click: 'DEVELOP MOBILE' }, { click: 'Assignment' }], marks: [{ text: 'Individual', tag: 'button', n: 1, dir: 'left', len: 70 }, { text: 'Group Discussion', tag: 'button', n: 2, dir: 'right', len: 70 }] },
  { id: 'tasks-individual', route: '/student/assignments', steps: [{ click: 'DEVELOP MOBILE' }, { click: 'Assignment' }, { click: 'Individual' }], marks: [{ text: 'Open & submit', tag: 'button, a', n: 1, dir: 'left', len: 90 }, { text: 'Pending', tag: 'button', n: 2, dir: 'up', len: 60 }] },
  { id: 'task-detail', route: '/student/assignments', steps: [{ click: 'DEVELOP MOBILE' }, { click: 'Assignment' }, { click: 'Individual' }, { click: 'Open & submit' }], marks: [{ text: 'browse your device', tag: 'span, button, label', n: 1, dir: 'left', len: 80 }, { text: 'Your answer & notes', tag: 'span, label, div', n: 2, dir: 'left', len: 70 }] },
  { id: 'assess-list', route: '/student/assessments', marks: [{ text: 'View & Start', tag: 'button', exact: true, n: 1, dir: 'left', len: 80 }, { text: 'To do', tag: 'button', n: 2, dir: 'up', len: 60 }] },
  { id: 'assess-ready', route: '/student/assessments', steps: START, marks: [{ text: 'Start Assessment', tag: 'button', n: 1, dir: 'up', len: 60 }, { text: 'Assessment availability', tag: 'h3', n: 2, dir: 'left', len: 80 }, { text: 'Your exam time', tag: 'p', n: 3, dir: 'left', len: 80 }] },
  { id: 'assess-attempt', route: '/student/assessments', steps: [...START, { click: 'Start Assessment' }, { wait: 1500 }], marks: [
    { text: 'Time left to finish', tag: 'div', n: 1, dir: 'left', len: 80 }, { selector: 'aside[aria-label=Questions]', n: 2, dir: 'left', len: 50 }, { text: 'Next', tag: 'button', n: 3, dir: 'up', len: 60 }] },
  { id: 'assess-attempt-answer', route: '/student/assessments', steps: [...START, { click: 'Start Assessment' }, { wait: 1200 }, { fn: p => p.evaluate(() => document.querySelector('.mm-opt')?.click()) }], marks: [{ selector: '.mm-opt', n: 1, dir: 'down', len: 60 }] },
  { id: 'assess-submitted', route: '/student/assessments', steps: [...START, { click: 'Start Assessment' }, { wait: 1200 }, { fn: p => answerAll(p) }, { wait: 2500 }], marks: [{ text: 'Back to Assessments', tag: 'button', n: 1, dir: 'up', len: 60 }] },
  { id: 'assess-result', route: '/student/assessments', steps: [{ click: 'Result', exact: true }, { wait: 1200 }], marks: [] },
  { id: 'marks', route: '/student/my-marks', marks: [{ text: 'Term 1 Report', tag: 'button', n: 1, dir: 'down', len: 60 }, { text: 'DEVELOP MOBILE APPLICATION USING FLUTTER', tag: 'button', n: 2, dir: 'right', len: 70 }] },
  { id: 'marks-report', route: '/student/my-marks', steps: [{ click: 'Term 1 Report' }], marks: [] },
  { id: 'announcements', route: '/student/announcements', marks: [{ selector: 'input[aria-label]', n: 1, dir: 'up', len: 50 }] },
  { id: 'groups', route: '/student/groups', marks: [{ text: 'Team 1', tag: 'button, div', n: 1, dir: 'right', len: 80 }] },
  { id: 'groups-chat', route: '/student/groups', steps: [{ click: 'Team 1', tag: 'div, button, a, li' }, { wait: 800 }], marks: [] },
  { id: 'settings', route: '/settings', marks: [] },
];
