// Tab labels of "Add a game": overlap, clipping, sideways scroll, in every tab-bar state (ROM-122).
// BASES="on-on=...,on-off=...,off-on=..." PW_FROM=<package.json next to playwright> [OUT=dir] node tabs.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const bases = process.env.BASES.split(',').map((s) => s.split('='));
const b = await chromium.launch(); let n = 1; let pass = 0; const fails = [];
const measure = () => {
  const d = document.querySelector('[role=dialog]'); const list = d.querySelector('[role=tablist]'); const body = d.querySelector('.modal-body');
  const tabs = [...list.querySelectorAll('[role=tab]')].map((t) => {
    const r = t.getBoundingClientRect(); const range = document.createRange(); const rects = [];
    const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
    for (let x; (x = walk.nextNode());) { if (x.parentElement.closest('.sr-only') || !x.textContent.trim()) continue; range.selectNodeContents(x); rects.push(...range.getClientRects()); }
    for (const e of t.querySelectorAll('.tab-badge,.tab-spin')) rects.push(e.getBoundingClientRect());
    const ink = { l: Math.min(...rects.map((q) => q.left)), r: Math.max(...rects.map((q) => q.right)), t: Math.min(...rects.map((q) => q.top)), b: Math.max(...rects.map((q) => q.bottom)) };
    return { name: t.innerText.replace(/\s+/g, ' ').trim(), l: r.left, r: r.right, t: r.top, b: r.bottom, h: Math.round(r.height), ink, clip: t.scrollWidth - t.clientWidth, font: getComputedStyle(t).fontSize, lines: new Set(rects.map((q) => Math.round(q.top / 8))).size };
  });
  const dr = d.getBoundingClientRect(); const lr = list.getBoundingClientRect();
  return { tabs, bar: Math.round(lr.height), barIn: [Math.round(lr.left - dr.left), Math.round(dr.right - lr.right)], list: list.scrollWidth - list.clientWidth, body: body.scrollWidth - body.clientWidth, dialog: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
};
for (const [cfg, base] of bases) for (const w of [320, 360, 361, 375, 390, 700, 701, 1280]) for (const theme of ['light', 'dark']) {
  const c = await b.newContext({ viewport: { width: w, height: 700 }, colorScheme: theme, hasTouch: w < 500, isMobile: w < 500, extraHTTPHeaders: { 'x-forwarded-for': `10.3.${n >> 8}.${n++ % 256}` } });
  await c.addInitScript((t) => localStorage.setItem('gc-theme', t), theme);
  const p = await c.newPage(); await p.goto(base + '/'); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
  const check = async (state) => {
    await p.waitForTimeout(300); const m = await p.evaluate(measure); const tag = `${cfg} ${w} ${theme} ${state}`;
    const bad = [];
    m.tabs.forEach((t, i) => {
      if (t.ink.l < t.l - 0.5 || t.ink.r > t.r + 0.5 || t.ink.t < t.t - 0.5 || t.ink.b > t.b + 0.5) bad.push(`${t.name}: label outside its tab`);
      if (t.clip > 0) bad.push(`${t.name}: clipped ${t.clip}`);
      const nx = m.tabs[i + 1]; if (nx && nx.ink.l - t.ink.r < 4) bad.push(`${t.name}/${nx.name}: labels ${(nx.ink.l - t.ink.r).toFixed(1)}px apart`);
      if (nx && nx.l < t.r - 0.5) bad.push(`${t.name}/${nx.name}: boxes overlap`);
    });
    if (m.list > 0 || m.body > 0 || m.dialog > 0 || m.page > 0) bad.push(`sideways list=${m.list} body=${m.body} dialog=${m.dialog} page=${m.page}`);
    if (m.barIn[0] < -0.5 || m.barIn[1] < -0.5) bad.push(`bar outside dialog ${m.barIn}`);
    if (m.bar > 50) bad.push(`bar height ${m.bar}`);
    if (bad.length) fails.push(`${tag}: ${bad.join('; ')}`); else pass++;
    const gaps = m.tabs.slice(1).map((t, i) => Math.round(t.ink.l - m.tabs[i].ink.r));
    if (cfg === 'on-on' || state === 'open') console.log(tag, `bar=${m.bar} inset=${m.barIn} font=${m.tabs[0].font} gaps=${gaps} lines=${m.tabs.map((t) => t.lines)} sideways=${m.list}/${m.body}/${m.page}`);
    await d.screenshot({ path: `${process.env.OUT ?? 'shots'}/tabs-${cfg}-${w}-${theme}-${state}.png` });
  };
  await check('open');
  if (cfg.startsWith('on')) {
    // analysing (spinner on the tab), then check list seen from another tab (badge)
    let release; const gate = new Promise((r) => (release = r));
    await p.route(/\/api\/(photo|import|ocr)/, async (r) => { if (r.request().method() === 'POST') await gate; await r.continue(); });
    await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
    await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Reading the spines').waitFor();
    await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300);
    if (!(await d.locator('.tab-spin').count())) fails.push(`${cfg} ${w} spinner state not reached`); else await check('analysing');
    release(); await d.locator('.tab-badge').waitFor(); await check('badge');
    await d.getByRole('tab', { name: /From photo/ }).click(); await d.getByText('Check the suggestions').waitFor(); await check('check-list');
  }
  await c.close();
}
await b.close();
console.log(`${pass}/${pass + fails.length} tab-bar states passed`); for (const f of fails) console.log('FAIL', f);
