/* Screenshot helper for the EDUPLA user guides.
   Logs in as a demo user, opens a page of the real app and (optionally) draws
   numbered highlight boxes + arrows ON the live page before capturing it. */
import { createRequire } from 'module';
import fs from 'fs';
const req = createRequire(fs.existsSync(new URL('./node_modules', import.meta.url)) ? import.meta.url : '/tmp/shot/');
const puppeteer = req('puppeteer-core');
const chromium = req('@sparticuz/chromium').default || req('@sparticuz/chromium');

export const API = 'http://localhost:5000/api';
export const APP = 'http://localhost:3000';
export const PASSWORD = 'Demo@1234';
export const USERS = {
  superadmin: 'superadmin@demo.edupla.rw', admin: 'admin@demo.edupla.rw',
  teacher: 'teacher@demo.edupla.rw', student: 'student@demo.edupla.rw',
};
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function launch() {
  const executablePath = await chromium.executablePath();
  return puppeteer.launch({ args: [...chromium.args, '--no-sandbox', '--force-device-scale-factor=2'], executablePath, headless: 'shell', defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
}

export async function apiLogin(role) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: USERS[role], password: PASSWORD }) });
  const j = await r.json();
  if (!j.token) throw new Error(`login failed for ${role}: ${JSON.stringify(j)}`);
  return j;
}

/* A browser page already signed in as `role` (per-tab sessionStorage, like the real app). */
export async function sessionPage(browser, role, { dark = false, lang = 'en', width = 1440, height = 900 } = {}) {
  const { token, user } = await apiLogin(role);
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((t, u, d, l) => {
    sessionStorage.setItem('token', t); sessionStorage.setItem('user', JSON.stringify(u));
    localStorage.setItem('theme', d ? 'dark' : 'light'); localStorage.setItem('i18nextLng', l); localStorage.setItem('lang', l);
  }, token, user, dark, lang);
  page.on('pageerror', e => console.log('  [pageerror]', e.message.slice(0, 120)));
  return { page, token, user };
}

export async function settle(page, ms = 900) { await page.evaluate(() => document.fonts && document.fonts.ready); await sleep(ms); }

/* Click the first element whose visible text matches (button, link, tab...). */
export async function clickText(page, text, { tag = 'button, a, [role=tab], [role=button], label, li', exact = false, nth = 0 } = {}) {
  const ok = await page.evaluate((text, tag, exact, nth) => {
    const els = [...document.querySelectorAll(tag)].filter(e => e.offsetParent !== null);
    const m = els.filter(e => { const t = e.textContent.replace(/\s+/g, ' ').trim(); return exact ? t === text : t.includes(text); });
    const hit = m.filter(c => !m.some(o => o !== c && c.contains(o)))[nth] || m[0];
    if (!hit) return false; hit.scrollIntoView({ block: 'center' }); hit.click(); return true;
  }, text, tag, exact, nth);
  if (!ok) throw new Error(`clickText: "${text}" not found`);
  await sleep(500);
}

/* ── On-page annotations ──────────────────────────────────────────────
   marks: [{ text|selector, n, dir:'left'|'right'|'up'|'down', label?, pad?, nth? }]
   Draws: an orange highlight box around the target, a numbered badge and an
   arrow pointing at it from `dir`. Returns the number of marks drawn.        */
export async function annotate(page, marks) {
  return page.evaluate((marks) => {
    document.getElementById('__guide_layer')?.remove();
    const NS = 'http://www.w3.org/2000/svg';
    const layer = document.createElement('div'); layer.id = '__guide_layer';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Arial,sans-serif';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight);
    svg.style.cssText = 'position:absolute;inset:0;overflow:visible';
    const defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<marker id="gh" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L12 6 L0 12 z" fill="#ea580c"/></marker>';
    svg.appendChild(defs); layer.appendChild(svg); document.body.appendChild(layer);
    const find = (m) => {
      if (m.selector) { const a = [...document.querySelectorAll(m.selector)].filter(e => e.offsetParent !== null); return a[m.nth || 0]; }
      const tag = m.tag || 'button, a, [role=tab], label, h1, h2, h3, input, select, th, li, span, p, div';
      const cands = [...document.querySelectorAll(tag)].filter(e => e.offsetParent !== null && (m.exact ? e.textContent.replace(/\s+/g, ' ').trim() === m.text : e.textContent.replace(/\s+/g, ' ').trim().includes(m.text)));
      // prefer the innermost match
      const inner = cands.filter(c => !cands.some(o => o !== c && c.contains(o)));
      return inner[m.nth || 0];
    };
    let drawn = 0;
    for (const m of marks) {
      const el = find(m); if (!el) { console.warn('annotate: not found', JSON.stringify(m)); continue; }
      let r = el.getBoundingClientRect();
      if (m.grow) { const p = el.closest(m.grow); if (p) r = p.getBoundingClientRect(); }
      const pad = m.pad ?? 5;
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border:3px solid #ea580c;border-radius:12px;box-shadow:0 0 0 4px rgba(234,88,12,.25), 0 0 24px rgba(234,88,12,.45);background:rgba(234,88,12,.06)`;
      layer.appendChild(box);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const L = m.len ?? 70; const dir = m.dir || 'down';
      let x1, y1, x2, y2;           // tail -> head (head touches the box)
      if (dir === 'left')  { x2 = r.left - pad - 4; y2 = cy; x1 = x2 - L; y1 = cy + (m.dy || 0); }
      if (dir === 'right') { x2 = r.right + pad + 4; y2 = cy; x1 = x2 + L; y1 = cy + (m.dy || 0); }
      if (dir === 'up')    { x2 = cx; y2 = r.top - pad - 4; x1 = cx + (m.dx || 0); y1 = y2 - L; }
      if (dir === 'down')  { x2 = cx; y2 = r.bottom + pad + 4; x1 = cx + (m.dx || 0); y1 = y2 + L; }
      const line = document.createElementNS(NS, 'path');
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const bend = m.bend ?? 18;
      const nx = -(y2 - y1), ny = (x2 - x1); const nl = Math.hypot(nx, ny) || 1;
      line.setAttribute('d', `M${x1} ${y1} Q${mx + nx / nl * bend} ${my + ny / nl * bend} ${x2} ${y2}`);
      line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#ea580c'); line.setAttribute('stroke-width', '5'); line.setAttribute('stroke-linecap', 'round'); line.setAttribute('marker-end', 'url(#gh)');
      line.style.filter = 'drop-shadow(0 0 3px #fff) drop-shadow(0 0 2px #fff)';
      svg.appendChild(line);
      if (m.n != null) {
        const b = document.createElement('div');
        b.textContent = m.n;
        b.style.cssText = `position:absolute;left:${x1 - 15}px;top:${y1 - 15}px;width:30px;height:30px;border-radius:50%;background:#ea580c;color:#fff;font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)`;
        layer.appendChild(b);
      }
      if (m.label) {
        const t = document.createElement('div'); t.textContent = m.label;
        const side = (dir === 'left') ? `right:${innerWidth - x1 + 22}px;top:${y1 - 14}px` : (dir === 'right') ? `left:${x1 + 22}px;top:${y1 - 14}px` : (dir === 'up') ? `left:${x1 - 60}px;bottom:${innerHeight - y1 + 22}px` : `left:${x1 - 60}px;top:${y1 + 22}px`;
        t.style.cssText = `position:absolute;${side};background:#1c1917;color:#fff;font-size:15px;font-weight:700;padding:6px 12px;border-radius:999px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)`;
        layer.appendChild(t);
      }
      drawn++;
    }
    return drawn;
  }, marks);
}
export async function clearAnnotations(page) { await page.evaluate(() => document.getElementById('__guide_layer')?.remove()); }
