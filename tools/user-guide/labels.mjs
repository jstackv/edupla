import { launch, sessionPage, settle, APP } from './lib.mjs';
const jobs = JSON.parse(process.argv[2]);   // [[role, route, [clickTexts...]], ...]
const browser = await launch();
for (const [role, route, clicks = []] of jobs) {
  const { page } = await sessionPage(browser, role);
  await page.goto(APP + route, { waitUntil: 'networkidle2', timeout: 45000 }); await settle(page, 900);
  for (const c of clicks) { await page.evaluate((c) => { const e = [...document.querySelectorAll('button,a,[role=tab],li,div')].filter(x => x.offsetParent && x.textContent.replace(/\s+/g,' ').includes(c)); const inner = e.filter(x => !e.some(o => o !== x && x.contains(o))); (inner[0] || e[e.length-1])?.click(); }, c); await new Promise(r => setTimeout(r, 900)); }
  const out = await page.evaluate(() => {
    const seen = new Set(); const r = [];
    const heads = [...document.querySelectorAll('h1,h2,h3')].filter(e => e.offsetParent).map(e => e.textContent.replace(/\s+/g,' ').trim()).filter(t => t && t.length < 60).slice(0, 8);
    for (const e of document.querySelectorAll('button,a[href],[role=tab],input[placeholder],select,textarea')) {
      if (!e.offsetParent) continue;
      const t = (e.textContent.replace(/\s+/g, ' ').trim() || e.getAttribute('placeholder') || e.getAttribute('aria-label') || e.title || '').slice(0, 42);
      if (!t || seen.has(t)) continue; seen.add(t); r.push(t);
    }
    return { heads, items: r.filter(t => !/^(Dashboard|Classes|Profile|Settings|Sign Out)$/.test(t)).slice(0, 60) };
  });
  console.log(`\n## ${role} ${route} ${clicks.join(' > ')}\nH: ${out.heads.join(' | ')}\nB: ${out.items.join(' | ')}`);
  await page.close();
}
await browser.close();
