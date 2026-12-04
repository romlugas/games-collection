// "Add a game" dialog frame across tabs, viewports, themes and server configurations (ROM-119).
// BASES="on-on=http://127.0.0.1:8701,..." (photo-rawg)  OUT=<screenshot dir>  node dialog.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const bases = Object.fromEntries(process.env.BASES.split(',').map((s) => s.split('=')));
const OUT = process.env.OUT ?? 'shots'; mkdirSync(OUT, { recursive: true });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const views = [[1280, 800], [1280, 560], [761, 800], [760, 800], [730, 800], [701, 800], [700, 800], [390, 844], [375, 667], [320, 568]];
let n = 1; let pass = 0; const fails = []; const rows = [];
const ok = (c, what) => { if (c) pass++; else fails.push(what); };
const b = await chromium.launch();
const measure = (p) => p.evaluate(() => {
  const d = document.querySelector('[role=dialog]'); const body = d.querySelector('.modal-body'); const tabs = d.querySelector('[role=tablist]');
  const host = d.querySelector('.tab-host'); const panel = [...d.querySelectorAll('.tp')].find((e) => !e.hidden);
  const r = d.getBoundingClientRect(); const s = getComputedStyle;
  return { w: Math.round(d.offsetWidth), h: Math.round(d.offsetHeight), left: Math.round(r.left), top: Math.round(r.top), tab: Math.round(tabs.getBoundingClientRect().top - r.top),
    pad: s(body).padding, host: s(host).paddingTop, pb: s(panel).paddingBottom, hx: body.scrollWidth - body.clientWidth, doc: document.documentElement.scrollWidth - innerWidth,
    scroll: body.scrollHeight - body.clientHeight, dscroll: d.scrollHeight - d.clientHeight };
});
// Scrolls the dialog body to the end; reports whether the tab bar moved and the space under the lowest control.
const bottom = (p) => p.evaluate(async () => {
  const d = document.querySelector('[role=dialog]'); const body = d.querySelector('.modal-body'); const tabs = d.querySelector('[role=tablist]');
  body.scrollTop = 0; const t0 = tabs.getBoundingClientRect().top;
  body.scrollTop = body.scrollHeight; const list = d.querySelector('.tp:not([hidden]) .meta-results'); if (list) list.scrollTop = list.scrollHeight; await new Promise((r) => setTimeout(r, 100));
  const panel = [...d.querySelectorAll('.tp')].find((e) => !e.hidden);
  const low = Math.max(...[...panel.querySelectorAll('input:not([type=file]),select,textarea,button,p')].filter((e) => e.offsetHeight > 1).map((e) => e.getBoundingClientRect().bottom));
  const hit = document.elementFromPoint(tabs.getBoundingClientRect().left + 40, tabs.getBoundingClientRect().top + 10);
  const inner = list && list.scrollHeight > list.clientHeight + 1; const res = { inner: !!inner, moved: Math.round(tabs.getBoundingClientRect().top - t0), gap: Math.round(body.getBoundingClientRect().bottom - low), tabsOnTop: tabs.contains(hit), scrolled: body.scrollTop, vis: Math.round(innerHeight - low) };
  return res;
});
for (const [cfg, base] of Object.entries(bases)) {
  const [photo, rawg] = cfg.split('-').map((x) => x === 'on');
  for (const [w, h] of views) for (const theme of ['light', 'dark']) {
    if (theme === 'dark' && ![1280, 375].includes(w)) continue;
    const tag = `${cfg} ${w}x${h} ${theme}`; const phone = w <= 700; // legacy.css full-screen breakpoint
    const ctx = await b.newContext({ extraHTTPHeaders: { "x-forwarded-for": `10.0.${n >> 8}.${n++ % 256}` }, viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w <= 390, isMobile: w <= 390 });
    await ctx.addInitScript((t) => localStorage.setItem('gc-theme', t), theme);
    const p = await ctx.newPage(); const errors = [];
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await p.goto(base + '/'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
    const dlg = p.getByRole('dialog', { name: 'Add a game' }); await dlg.waitFor(); await p.waitForTimeout(450);
    const tab = async (n) => { await dlg.getByRole('tab', { name: n }).click(); await p.waitForTimeout(400); };
    const frames = {};
    const state = async (name, wide = false, footer = false) => {
      await p.waitForTimeout(350); const m = await measure(p); rows.push({ tag, name, ...m });
      await p.screenshot({ path: `${OUT}/${cfg}-${w}x${h}-${theme}-${name}.png` });
      const expW = w >= 701 ? Math.min(wide ? 1080 : 560, w - (w > 760 ? 32 : 0)) : w;
      if (!wide) { ok(m.w === expW || (wide && m.w <= 1080), `${tag} ${name} width ${m.w} != ${expW}`); frames[name] = m; }
      else ok(w >= 1280 ? m.w === 1080 : m.w <= w && m.w >= Math.min(w - 48, 1080), `${tag} ${name} wide width ${m.w}`);
      ok(m.pad === '0px 20px', `${tag} ${name} body padding ${m.pad}`);
      ok(m.host === '16px', `${tag} ${name} host padding ${m.host}`);
      ok(m.pb === (footer ? '0px' : '20px'), `${tag} ${name} panel padding-bottom ${m.pb}`);
      ok(m.doc <= 0, `${tag} ${name} page h-scroll ${m.doc}`);
      ok(m.dscroll <= 1, `${tag} ${name} whole dialog scrolls ${m.dscroll}`);
      if (phone) ok(m.h === h && m.top === 0, `${tag} ${name} not full height: h=${m.h} top=${m.top}`);
      else ok(m.h <= Math.ceil(h * 0.9), `${tag} ${name} taller than 90vh ${m.h}`);
      const bt = await bottom(p); rows.at(-1).bottom = bt;
      ok(Math.abs(bt.moved) <= 1 && bt.tabsOnTop, `${tag} ${name} tab bar moved ${bt.moved} onTop=${bt.tabsOnTop}`);
      if (!footer) { ok(bt.gap >= 19, `${tag} ${name} space under last control ${bt.gap}`); if (phone) ok(bt.vis >= 19 || bt.gap >= 19, `${tag} ${name} glued to screen edge`); }
      if (bt.scrolled > 0) await p.screenshot({ path: `${OUT}/${cfg}-${w}x${h}-${theme}-${name}-end.png` });
      await p.evaluate(() => (document.querySelector('[role=dialog] .modal-body').scrollTop = 0));
    };
    ok((await dlg.getByRole('tab').count()) === (photo ? 3 : 2), `${tag} tab count`);
    if (photo) await state('photo-upload', false, true);
    if (rawg) {
      await tab('Search RAWG'); await state('search-empty');
      const q = dlg.getByLabel('Search game database');
      await q.fill('nomatch'); await dlg.getByText(/No match on RAWG/).waitFor(); await state('search-nomatch');
      await q.fill('zelda'); await dlg.locator('.meta-result').nth(9).waitFor(); await state('search-results');
      const clipped = await dlg.locator('.meta-result').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      ok(clipped === 0, `${tag} ${clipped} result rows overflow sideways`);
      await dlg.locator('.meta-result').nth(1).click(); await state('search-picked');
    } else ok((await dlg.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')) === 'true', `${tag} search not disabled`);
    await tab('Manual entry'); await state('manual');
    await dlg.getByRole('button', { name: /^Add to collection/ }).click(); await state('manual-errors');
    if (photo) {
      await tab(/From photo/);
      await dlg.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
      await state('photo-chosen', false, true);
      await dlg.getByRole('button', { name: 'Analyse photo' }).click(); await dlg.getByText('Check the suggestions').waitFor();
      await state('photo-check', true, true);
      await tab('Manual entry'); await state('manual-after-check');
      if (rawg) { await tab('Search RAWG'); await state('search-after-check'); }
      await tab(/From photo/); await state('photo-check-again', true, true);
      await p.route('**/api/games', (r) => (r.request().method() === 'POST' ? undefined : r.continue()));
      const add = dlg.getByRole('button', { name: /^Add \d/ });
      if (!rawg) { /* unmatched rows need manual confirmation: the adding step is covered with RAWG on */ }
      else if (await add.count()) { await add.click(); await p.waitForTimeout(600); if (await dlg.getByText('Adding games').count()) await state('photo-adding', true, true); else fails.push(`${tag} adding step not reached`); }
      else fails.push(`${tag} no Add N button`);
    }
    const ref = Object.values(frames)[0];
    for (const [n, m] of Object.entries(frames)) {
      ok(m.w === ref.w && m.tab === ref.tab && m.left === ref.left, `${tag} ${n} frame differs: w=${m.w}/${ref.w} tab=${m.tab}/${ref.tab} left=${m.left}/${ref.left}`);
    }
    ok(errors.length === 0, `${tag} console: ${errors.join(' | ')}`);
    await ctx.close();
  }
  console.log('done', cfg, 'pass', pass, 'fail', fails.length);
}
await b.close();
const { writeFileSync } = await import('node:fs'); writeFileSync(`${OUT}/measures.json`, JSON.stringify(rows, null, 1));
console.log(`${pass}/${pass + fails.length} checks passed`); for (const f of fails) console.log('FAIL', f);
