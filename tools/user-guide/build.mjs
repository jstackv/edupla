/* Builds the EDUPLA user-guide PDFs:   node build.mjs [role ...]   (roles: student teacher admin superadmin handbook)
   Fonts : if the licensed "Bookman Old Style" files (BOOKOS.TTF, BOOKOSI.TTF, BOOKOSB.TTF, BOOKOSBI.TTF) are found in
           BOOKMAN_FONT_DIR (or C:\Windows\Fonts, /usr/share/fonts/**), they are used; otherwise the free URW Bookman is used.
   Chrome: CHROME_PATH (Windows/Mac/Linux Chrome or Edge) — or the bundled @sparticuz/chromium when present.            */
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(fs.existsSync(path.join(here, 'node_modules')) ? import.meta.url : '/tmp/shot/');
const puppeteer = req('puppeteer-core');
const OUT = process.env.OUT_DIR || path.join(here, 'out');
const SHOTS = process.env.SHOTS_DIR || path.join(here, 'shots');
const DATE = process.env.GUIDE_DATE || new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/* ── fonts ── */
function findFont(names, dirs) { for (const d of dirs) for (const n of names) { const p = path.join(d, n); if (d && fs.existsSync(p)) return p; } return null; }
const FONT_DIRS = [process.env.BOOKMAN_FONT_DIR, 'C:\\Windows\\Fonts', '/usr/share/fonts/truetype/msttcorefonts', '/usr/share/fonts/truetype', '/Library/Fonts', '/System/Library/Fonts/Supplemental'].filter(Boolean);
const OLD = { r: ['BOOKOS.TTF', 'bookos.ttf'], i: ['BOOKOSI.TTF', 'bookosi.ttf'], b: ['BOOKOSB.TTF', 'bookosb.ttf'], bi: ['BOOKOSBI.TTF', 'bookosbi.ttf'] };
const URW = '/usr/share/fonts/opentype/urw-base35/';
const old = Object.fromEntries(Object.entries(OLD).map(([k, v]) => [k, findFont(v, FONT_DIRS)]));
const useOld = Object.values(old).every(Boolean);
const haveUrw = fs.existsSync(URW + 'URWBookman-Light.otf');
const fonts = useOld ? old : !haveUrw ? null : { r: URW + 'URWBookman-Light.otf', i: URW + 'URWBookman-LightItalic.otf', b: URW + 'URWBookman-Demi.otf', bi: URW + 'URWBookman-DemiItalic.otf' };
const FONT_NAME = useOld ? 'Bookman Old Style' : fonts ? 'URW Bookman (free equivalent of Bookman)' : 'Georgia (Bookman not found — set BOOKMAN_FONT_DIR)';
const faces = !fonts ? "@font-face{font-family:'GuideFont';src:local('Georgia'),local('Times New Roman');}" : [['r', 400, 'normal'], ['i', 400, 'italic'], ['b', 700, 'normal'], ['bi', 700, 'italic']].map(([k, w, st]) =>
  `@font-face{font-family:'GuideFont';src:url('${pathToFileURL(fonts[k]).href}');font-weight:${w};font-style:${st}}`).join('\n');

async function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const p of ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome']) if (fs.existsSync(p)) { process.env.CHROME_PATH = p; return p; }
  const c = req('@sparticuz/chromium'); return (c.default || c).executablePath();
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[\[(.+?)\]\]/g, '<span class="btn">$1</span>')
  .replace(/\{\{(.+?)\}\}/g, (_, m) => `<span class="menu">${m.split('>').map(x => x.trim()).join('<i> › </i>')}</span>`)
  .replace(/_(.+?)_/g, '<em>$1</em>');

const CSS = `
${faces}
@page { size: A4; margin: 22mm 18mm 20mm 18mm;
  @top-left { content: 'EDUPLA  ·  __DOCTITLE__'; font: 8.5pt 'GuideFont'; color: #78716c; border-bottom: 0.4pt solid #e7e5e4; padding-bottom: 2mm; width: 100%; }
  @bottom-center { content: counter(page); font: 9pt 'GuideFont'; color: #78716c; } }
@page :first { margin: 0; @top-left { content: none; border: 0 } @bottom-center { content: none } }
@page chapter-start { }
* { box-sizing: border-box; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'GuideFont', serif; font-size: 10.4pt; line-height: 1.58; color: #292524; margin: 0; }
h1,h2,h3 { font-weight: 700; margin: 0; }
p { margin: 0 0 3.2mm; orphans: 3; widows: 3; } strong { font-weight: 700; color: #1c1917; } em { font-style: italic; }
.btn { display: inline-block; padding: 0 2.1mm; border-radius: 1.4mm; background: #ea580c; color: #fff; font-weight: 700; font-size: 9.2pt; line-height: 1.5; white-space: nowrap; }
.menu { font-weight: 700; color: #9a3412; background: #fff7ed; border: 0.3mm solid #fed7aa; border-radius: 1.2mm; padding: 0 1.6mm; white-space: nowrap; } .menu i { font-style: normal; color: #ea580c; }
/* cover */
.cover { width: 210mm; height: 297mm; page-break-after: always; position: relative; overflow: hidden; background: linear-gradient(160deg, #1c1917 0%, #292524 55%, #3a1d0c 100%); color: #fff; }
.cover .glow { position: absolute; right: -60mm; top: -50mm; width: 190mm; height: 190mm; border-radius: 50%; background: radial-gradient(circle, rgba(234,88,12,.85) 0%, rgba(194,65,12,.35) 45%, transparent 70%); }
.cover .glow2 { position: absolute; left: -50mm; bottom: -70mm; width: 150mm; height: 150mm; border-radius: 50%; background: radial-gradient(circle, rgba(234,88,12,.35), transparent 65%); }
.cover .inner { position: absolute; inset: 0; padding: 26mm 24mm; display: flex; flex-direction: column; }
.brand { display: flex; align-items: center; gap: 4mm;} .brand .wm { white-space: nowrap; }
.brand0 { font-size: 23pt; font-weight: 700; letter-spacing: .5pt; } .brand img { width: 15mm; height: 15mm; border-radius: 3.5mm; } .brand b { color: #fb923c; }
.cover .kicker { margin-top: auto; font-size: 11pt; letter-spacing: 3pt; text-transform: uppercase; color: #fdba74; font-weight: 700; }
.cover h1 { font-size: 40pt; line-height: 1.08; margin: 5mm 0 6mm; max-width: 150mm; } .cover .sub { font-size: 14pt; color: #e7e5e4; max-width: 140mm; line-height: 1.5; }
.cover .bar { width: 28mm; height: 1.6mm; background: #ea580c; margin: 9mm 0; border-radius: 1mm; }
.cover .meta { margin-top: 14mm; font-size: 9.5pt; color: #d6d3d1; display: flex; gap: 8mm; border-top: .3mm solid rgba(255,255,255,.25); padding-top: 5mm; }
/* toc */
.toc { page-break-after: always; } .toc h2, .intro h2 { font-size: 22pt; color: #1c1917; margin-bottom: 2mm; } .rule { width: 18mm; height: 1.2mm; background: #ea580c; border-radius: 1mm; margin-bottom: 7mm; }
.toc .row { display: flex; align-items: baseline; gap: 3mm; padding: 2.1mm 0; border-bottom: .25mm dotted #d6d3d1; font-size: 11pt; } .toc .row .n { width: 9mm; color: #ea580c; font-weight: 700; } .toc .row .t { flex: 1; } .toc .row .pg { font-weight: 700; color: #57534e; }
.toc .row.sub { font-size: 9.4pt; color: #57534e; padding-left: 12mm; border: 0; padding-top: .4mm; padding-bottom: .4mm; }
.intro { page-break-after: always; } .legend { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 4mm; } .legend > div { border: .3mm solid #e7e5e4; border-radius: 2.5mm; padding: 3mm 4mm; font-size: 9.6pt; background: #fafaf9; }
/* chapters */
.chapter { page-break-before: always; } .chapter:first-of-type { page-break-before: auto; }
.ch-head { display: flex; align-items: flex-end; gap: 5mm; margin-bottom: 5mm; padding-bottom: 4mm; border-bottom: .5mm solid #ea580c; } .ch-num { font-size: 44pt; line-height: 1.12; padding-top: 1mm; font-weight: 700; color: #ea580c; } .ch-title { font-size: 21pt; line-height: 1.15; color: #1c1917; }
.lead { font-size: 11.4pt; color: #44403c; font-style: italic; margin-bottom: 5mm; }
h3 { font-size: 12.8pt; color: #9a3412; margin: 6mm 0 2.4mm; break-after: avoid; }
ol.steps { list-style: none; counter-reset: s; padding: 0; margin: 0 0 4mm; } ol.steps > li { counter-increment: s; position: relative; padding: 0 0 2.4mm 10mm; break-inside: avoid; }
ol.steps > li::before { content: counter(s); position: absolute; left: 0; top: .2mm; width: 6.4mm; height: 6.4mm; border-radius: 50%; background: #ea580c; color: #fff; font-weight: 700; font-size: 9.4pt; text-align: center; line-height: 6.4mm; }
ul.list { margin: 0 0 4mm; padding-left: 6mm; } ul.list li { margin-bottom: 1.4mm; } ul.list li::marker { color: #ea580c; }
figure { margin: 4mm 0 5mm; break-inside: avoid; } figure img { width: 100%; display: block; border: .3mm solid #d6d3d1; border-radius: 2.4mm; box-shadow: 0 1.2mm 3mm rgba(28,25,23,.12); } figure.narrow img { width: 72%; margin: 0 auto; }
figcaption { font-size: 8.8pt; color: #57534e; margin-top: 2mm; text-align: center; font-style: italic; } figcaption b { color: #c2410c; font-style: normal; }
.box { break-inside: avoid; border-radius: 2.4mm; padding: 3.2mm 4.4mm 3.2mm 4.4mm; margin: 3mm 0 4.6mm; border-left: 1.6mm solid; font-size: 9.8pt; } .box b.lbl { display: block; font-size: 8.4pt; letter-spacing: 1.6pt; text-transform: uppercase; margin-bottom: .6mm; }
.box.tip { background: #fff7ed; border-color: #ea580c; } .box.tip b.lbl { color: #c2410c; } .box.note { background: #f5f5f4; border-color: #78716c; } .box.note b.lbl { color: #57534e; } .box.warn { background: #fef2f2; border-color: #dc2626; } .box.warn b.lbl { color: #b91c1c; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 5mm; font-size: 9.4pt; break-inside: avoid; } th { background: #1c1917; color: #fff; text-align: left; padding: 2mm 3mm; font-weight: 700; } td { padding: 2mm 3mm; border-bottom: .25mm solid #e7e5e4; vertical-align: top; } tr:nth-child(even) td { background: #fafaf9; }
.faq h4 { margin: 3.6mm 0 1mm; font-size: 10.6pt; color: #1c1917; font-weight: 700; break-after: avoid; } .faq p { margin-bottom: 1mm; }
.mk { color: transparent; font-size: 1px; position: absolute; }
.end { page-break-before: always; text-align: center; padding-top: 70mm; } .end .brand { justify-content: center; color: #1c1917; } .end p { color: #57534e; max-width: 120mm; margin: 4mm auto; }
`;

function renderBlock(b, ctx) {
  if (b.p) return `<p>${inline(b.p)}</p>`;
  if (b.h) return `<h3>${inline(b.h)}</h3>`;
  if (b.steps) return `<ol class="steps">${b.steps.map(s => `<li>${inline(s)}</li>`).join('')}</ol>`;
  if (b.ul) return `<ul class="list">${b.ul.map(s => `<li>${inline(s)}</li>`).join('')}</ul>`;
  if (b.tip) return `<div class="box tip"><b class="lbl">Tip</b>${inline(b.tip)}</div>`;
  if (b.note) return `<div class="box note"><b class="lbl">Note</b>${inline(b.note)}</div>`;
  if (b.warn) return `<div class="box warn"><b class="lbl">Important</b>${inline(b.warn)}</div>`;
  if (b.table) return `<table><tr>${b.table.head.map(h => `<th>${inline(h)}</th>`).join('')}</tr>${b.table.rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (b.fig) {
    const [r, id] = b.fig.includes(':') ? b.fig.split(':') : [ctx.role, b.fig];
    const file = ['jpg', 'png'].map(e => path.join(SHOTS, r, `${id}.${e}`)).find(fs.existsSync);
    if (!file) { console.warn('  missing screenshot', r, id); return `<div class="box warn"><b class="lbl">Missing</b>screenshot ${r}/${id}</div>`; }
    ctx.fig += 1;
    return `<figure class="${b.narrow ? 'narrow' : ''}"><img src="${pathToFileURL(file).href}"${b.ar ? ` style="aspect-ratio:${b.ar};object-fit:cover;object-position:top"` : ''}><figcaption><b>Figure ${ctx.fig}.</b> ${inline(b.cap || '')}</figcaption></figure>`;
  }
  return '';
}

function html(g, pages) {
  const ctx = { role: g.role, fig: 0 };
  const logo = pathToFileURL(path.join(here, 'assets', 'logo.svg')).href;
  const toc = g.chapters.map((c, i) => `<div class="row"><span class="n">${i + 1}</span><span class="t">${esc(c.title)}</span><span class="pg">${pages?.[`ch${i + 1}`] ?? ''}</span></div>`).join('')
    + (g.faq ? `<div class="row"><span class="n">•</span><span class="t">Frequently asked questions</span><span class="pg">${pages?.faq ?? ''}</span></div>` : '');
  const chapters = g.chapters.map((c, i) => { ctx.role = c.role || g.role; return `<section class="chapter"><span class="mk">§§ch${i + 1}§§</span>
    <div class="ch-head"><span class="ch-num">${i + 1}</span><h2 class="ch-title">${esc(c.title)}</h2></div>
    ${c.lead ? `<p class="lead">${inline(c.lead)}</p>` : ''}${c.blocks.map(b => renderBlock(b, ctx)).join('\n')}</section>`; }).join('\n');
  const faq = g.faq ? `<section class="chapter faq"><span class="mk">§§faq§§</span><div class="ch-head"><span class="ch-num">?</span><h2 class="ch-title">Frequently asked questions</h2></div>${g.faq.map(f => `<h4>${inline(f[0])}</h4><p>${inline(f[1])}</p>`).join('')}</section>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(g.title)}</title><style>${CSS.replace('__DOCTITLE__', g.title.replace(/'/g, ''))}</style></head><body>
  <div class="cover"><div class="glow"></div><div class="glow2"></div><div class="inner">
    <div class="brand"><img src="${logo}"><span class="wm">EDU<b>PLA</b></span></div>
    <div class="kicker">${esc(g.kicker || 'User Guide')}</div><h1>${esc(g.title)}</h1><div class="bar"></div><div class="sub">${esc(g.subtitle)}</div>
    <div class="meta"><span>${esc(g.audience)}</span><span>Edition ${esc(g.edition || '1.0')}</span><span>${esc(DATE)}</span></div></div></div>
  <section class="toc"><h2>Contents</h2><div class="rule"></div>${toc}</section>
  <section class="intro"><h2>About this guide</h2><div class="rule"></div>${g.intro.map(p => `<p>${inline(p)}</p>`).join('')}
    <div class="legend"><div><span class="btn">Button</span> &nbsp;A button or link you click, shown exactly as it appears on screen.</div><div><span class="menu">Menu <i>›</i> Page</span> &nbsp;A path in the side menu.</div>
    <div><b style="color:#ea580c">① ② ③</b> &nbsp;Orange numbers in the pictures match the numbered instructions beside them.</div><div><b style="color:#ea580c">➜</b> &nbsp;Orange arrows and boxes point at what to click.</div></div>
    <div class="box note" style="margin-top:6mm"><b class="lbl">About the pictures</b>The screenshots were taken from EDUPLA using a made-up demonstration school. Names, marks and dates are examples only. Your own screens will show your school's information, and colours may differ if you use the dark theme.</div></section>
  ${chapters}${faq}
  <section class="end"><div class="brand"><img src="${logo}"><span class="wm">EDU<b>PLA</b></span></div><p><strong>Need more help?</strong></p><p>${inline(g.closing || 'Ask your school administrator, or contact the EDUPLA support team through your school.')}</p></section>
  </body></html>`;
}

async function render(g, browser, pages) {
  const dir = path.join(OUT, '.tmp'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${g.role}.html`); fs.writeFileSync(f, html(g, pages));
  const page = await browser.newPage();
  await page.goto(pathToFileURL(f).href, { waitUntil: 'networkidle0', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(OUT, g.file); fs.mkdirSync(OUT, { recursive: true });
  await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true });
  await page.close(); return out;
}
async function pageMap(pdf, g) {
  const markers = g.chapters.map((_, i) => `ch${i + 1}`).concat(g.faq ? ['faq'] : []);
  const pdfjs = loadPdfjs(); const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdf)), useSystemFonts: true, disableFontFace: true, isEvalSupported: false, verbosity: 0 }).promise;
  const res = { n: doc.numPages }; const todo = new Set(markers);
  for (let i = 1; i <= doc.numPages && todo.size; i++) {
    const tc = await (await doc.getPage(i)).getTextContent(); const text = tc.items.map(x => x.str).join('');
    for (const m of [...todo]) if (text.includes(`§§${m}§§`)) { res[m] = i; todo.delete(m); }
  }
  return res;
}
function loadPdfjs() {
  for (const base of [import.meta.url, path.join(here, '../../backend/package.json'), '/tmp/shot/']) {
    try { return createRequire(base)('pdfjs-dist/legacy/build/pdf.js'); } catch { /* try next */ }
  }
  throw new Error('pdfjs-dist not found — run "npm install" in tools/user-guide');
}

const want = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: await chromePath(), headless: process.env.CHROME_PATH ? true : 'shell', args: ['--no-sandbox', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-web-security'] });
console.log('font:', FONT_NAME);
for (const f of fs.readdirSync(path.join(here, 'guides')).filter(f => f.endsWith('.mjs'))) {
  const g = (await import(pathToFileURL(path.join(here, 'guides', f)).href)).default;
  for (const guide of (Array.isArray(g) ? g : [g])) {
    if (want.length && !want.includes(guide.role)) continue;
    const p1 = await render(guide, browser, null);
    const map = await pageMap(p1, guide);
    const final = await render(guide, browser, map);
    const m2 = await pageMap(final, guide);
    const mpath = path.join(OUT, 'manifest.json'); const man = fs.existsSync(mpath) ? JSON.parse(fs.readFileSync(mpath, 'utf8')) : {};
    man[guide.role] = { role: guide.role, file: guide.file, title: guide.title, subtitle: guide.subtitle, audience: guide.audience, edition: guide.edition || '1.0', pages: m2.n, bytes: fs.statSync(final).size, chapters: guide.chapters.map(c => c.title), built: new Date().toISOString().slice(0, 10) };
    fs.writeFileSync(mpath, JSON.stringify(man, null, 2));
    console.log(`built ${guide.file}  pages=${m2.n}  size=${(fs.statSync(final).size / 1e6).toFixed(1)}MB  tocStable=${JSON.stringify(map) === JSON.stringify(m2)}`);
  }
}
await browser.close();
