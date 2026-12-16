import student from './student.mjs'; import teacher from './teacher.mjs'; import admin from './admin.mjs'; import superadmin from './superadmin.mjs';
const part = (g, label) => g.chapters.map(c => ({ ...c, role: g.role, title: `${label} — ${c.title}` }));
export default {
  role: 'handbook', file: 'EDUPLA-Complete-Handbook.pdf', title: 'Complete Handbook', kicker: 'EDUPLA · All roles',
  subtitle: 'Everything in EDUPLA in one book: the platform, school administration, teaching and studying.',
  audience: 'For the platform owner (Super Admin)', edition: '1.0',
  intro: ['This handbook combines the four EDUPLA guides: **Platform (Super Admin)**, **School administrator**, **Teacher** and **Student**. It is meant for the platform owner, who needs to understand and support every role.',
    'Each chapter title starts with the role it belongs to. The separate guides remain available for each role and are easier to share with the people concerned.'],
  chapters: [...part(superadmin, 'Platform'), ...part(admin, 'Administrator'), ...part(teacher, 'Teacher'), ...part(student, 'Student')],
  faq: [...superadmin.faq.map(f => [`Platform — ${f[0]}`, f[1]]), ...admin.faq.map(f => [`Administrator — ${f[0]}`, f[1]]), ...teacher.faq.map(f => [`Teacher — ${f[0]}`, f[1]]), ...student.faq.map(f => [`Student — ${f[0]}`, f[1]])],
  closing: superadmin.closing,
};
