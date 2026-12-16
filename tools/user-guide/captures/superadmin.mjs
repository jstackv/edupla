const side = (text, n, extra = {}) => ({ text, tag: 'a, button', n, dir: 'right', len: 80, ...extra });
const btn = (text, n, dir = 'left', extra = {}) => ({ text, tag: 'button, a', n, dir, len: 70, ...extra });
export default [
  { id: 'dashboard', route: '/admin/dashboard', marks: [side('Manage Schools', 1), side('Manage Billings', 2), side('Treasury', 3), side('System Health', 4)] },
  { id: 'admins', route: '/admin/admins', marks: [btn('New Admin', 1), { text: 'Log in as', tag: 'button, a', n: 2, dir: 'down', len: 60, nth: 0 }, btn('Deactivate', 3, 'down', { nth: 0 })] },
  { id: 'admin-new', route: '/admin/admins', steps: [{ click: 'New Admin' }], marks: [] },
  { id: 'billing', route: '/admin/schools-billing', marks: [btn('Extend', 1, 'down', { nth: 0, exact: true, tag: 'button' }), btn('Lock', 2, 'down', { nth: 0, exact: true, tag: 'button' }), btn('Free days', 3, 'down', { nth: 0 })] },
  { id: 'treasury', route: '/admin/payment-requests', marks: [btn('Confirm', 1, 'down', { nth: 0, exact: true, tag: 'button' }), btn('Reject', 2, 'down', { nth: 0, exact: true, tag: 'button' }), btn('Manage Plans', 3, 'down')] },
  { id: 'plans', route: '/admin/payment-requests', steps: [{ click: 'Manage Plans' }, { wait: 800 }], marks: [] },
  { id: 'health', route: '/admin/maintenance', marks: [btn('Turn On', 1, 'down'), { selector: 'input[placeholder]', n: 2, dir: 'up', len: 55, nth: 0 }] },
];
