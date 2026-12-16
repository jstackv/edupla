/* node shoot.mjs <role> [captureId ...]  — runs capture recipes from captures/<role>.mjs
   Recipe: { id, route, anon?, dark?, w?, h?, steps:[{click}|{wait}|{type:[sel,text]}|{eval}|{scroll}], marks:[...], full? } */
import fs from 'fs';
import { launch, sessionPage, settle, annotate, clickText, sleep, APP } from './lib.mjs';
const args = process.argv.slice(2); const partArg = args.find(a => /^part=\d+\/\d+$/.test(a)); const [, , role, ...rest] = process.argv;
const only = rest.filter(a => !/^part=/.test(a));
const [PART, PARTS] = partArg ? partArg.slice(5).split('/').map(Number) : [1, 1];
const OUT = process.env.SHOTS || '/tmp/guide-shots';
const recipes = (await import(`./captures/${role}.mjs`)).default;
fs.mkdirSync(`${OUT}/${role}`, { recursive: true });
let browser = await launch();
const alive = async () => { try { await browser.version(); return true; } catch { return false; } };
for (const [idx, r] of recipes.entries()) {
  if (only.length && !only.includes(r.id)) continue;
  if (idx % PARTS !== PART - 1) continue;
  for (let attempt = 1; attempt <= 2; attempt++) {
  if (!(await alive())) { try { try { await browser.close(); } catch {} } catch {} browser = await launch(); }
  try {
    let page;
    if (r.anon) { page = await browser.newPage(); await page.setViewport({ width: r.w || 1440, height: r.h || 900, deviceScaleFactor: 2 });
      await page.evaluateOnNewDocument(() => { localStorage.setItem('theme', 'light'); localStorage.setItem('i18nextLng', 'en'); }); }
    else ({ page } = await sessionPage(browser, r.as || role, { dark: !!r.dark, width: r.w || 1440, height: r.h || 900 }));
    await page.goto(APP + r.route, { waitUntil: 'networkidle2', timeout: 45000 });
    await settle(page, 900);
    for (const s of r.steps || []) {
      if (s.click) await clickText(page, s.click, { exact: !!s.exact, tag: s.tag, nth: s.nth || 0 });
      else if (s.sel) { await page.click(s.sel); await sleep(500); }
      else if (s.wait) await sleep(s.wait);
      else if (s.type) { await page.click(s.type[0]); await page.type(s.type[0], s.type[1], { delay: 15 }); }
      else if (s.fn) await s.fn(page);
      else if (s.eval) await page.evaluate(s.eval);
      else if (s.scroll != null) { await page.evaluate((y) => { const m = document.querySelector('main') || document.scrollingElement; (m.scrollTo ? m : window).scrollTo(0, y); }, s.scroll); }
      await settle(page, s.settle ?? 700);
    }
    const n = r.marks?.length ? await annotate(page, r.marks) : 0;
    await page.screenshot({ path: `${OUT}/${role}/${r.id}.png`, fullPage: !!r.full });
    console.log(`ok   ${role}/${r.id}  marks ${n}/${r.marks?.length || 0}  ${page.url().replace(APP, '')}`);
    await page.close();
    break;
  } catch (e) { if (attempt === 2) console.log(`FAIL ${role}/${r.id}: ${e.message.slice(0, 110)}`); else console.log(`retry ${r.id}: ${e.message.slice(0, 60)}`); }
  }
}
try { await browser.close(); } catch {}
