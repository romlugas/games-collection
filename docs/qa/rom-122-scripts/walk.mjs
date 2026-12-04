// Tab / Shift+Tab walk of "Add a game": is any focused control under the sticky tabs, notice or footer? (ROM-122)
// TARGETS="after=http://...,before=http://..." PW_FROM=<package.json next to playwright> [OUT=dir] node walk.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const targets = process.env.TARGETS.split(',').map((s) => s.split('='));
const OUT = process.env.OUT ?? 'shots';
const b = await chromium.launch(); let n = 1;
const probe = () => {
  const d = document.querySelector('[role=dialog]'); const e = document.activeElement;
  if (!d || !d.contains(e)) return { out: true };
  const body = d.querySelector('.modal-body'); const host = d.querySelector('.tab-host');
  const name = (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 34);
  const foot = [...host.querySelectorAll('.pi-foot')].find((f) => f.offsetHeight > 0);
  const footH = foot ? Math.round(foot.getBoundingClientRect().height) : 0;
  if (!host.contains(e) || foot?.contains(e)) return { name, footH };
  const br = body.getBoundingClientRect(); const tabs = d.querySelector('[role=tablist]').getBoundingClientRect();
  let top = Math.max(br.top, tabs.bottom); let bot = Math.min(br.bottom, innerHeight);
  const notice = [...host.querySelectorAll('.pi-notice')].find((f) => f.offsetHeight > 0 && getComputedStyle(f).position === 'sticky');
  if (notice && !notice.contains(e) && notice.getBoundingClientRect().top <= tabs.bottom + 2) top = Math.max(top, notice.getBoundingClientRect().bottom);
  if (foot) bot = Math.min(bot, foot.getBoundingClientRect().top);
  // A visually hidden native control (checkbox, radio) is judged by its label.
  let t = e; if (e.getBoundingClientRect().height < 4 && e.labels?.[0]) t = e.labels[0];
  const r = t.getBoundingClientRect();
  const seen = Math.max(0, Math.min(r.bottom, bot) - Math.max(r.top, top));
  const cut = Math.round(Math.min(r.height, bot - top) - seen);
  return { name, footH, hidden: seen <= 1, cut, h: Math.round(r.height), room: Math.round(bot - top) };
};
const states = ['photo-upload', 'photo-chosen', 'photo-check', 'search-results', 'search-picked', 'manual', 'manual-errors'];
const sizes = [[320, 568], [375, 667], [768, 600], [1280, 600]];
for (const [label, base] of targets) for (const [w, h] of sizes) for (const state of states) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, extraHTTPHeaders: { 'x-forwarded-for': `10.1.${n >> 8}.${n++ % 256}` } });
  const p = await c.newPage(); const errors = []; p.on('pageerror', (x) => errors.push(x.message));
  await p.goto(base + '/'); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
  let tab = /From photo/;
  if (state === 'photo-chosen' || state === 'photo-check') {
    await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
    if (state === 'photo-check') { await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); }
  } else if (state.startsWith('search')) {
    tab = 'Search RAWG'; await d.getByRole('tab', { name: tab }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor();
    if (state === 'search-picked') await d.locator('.meta-result').nth(1).click();
  } else if (state.startsWith('manual')) {
    tab = 'Manual entry'; await d.getByRole('tab', { name: tab }).click();
    if (state === 'manual-errors') await d.getByRole('button', { name: /^Add to collection/ }).click();
  }
  await p.waitForTimeout(500);
  const count = await d.evaluate((x) => x.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])').length);
  const res = { n: 0, escaped: 0, hidden: new Set(), partly: new Set(), footH: 0, names: new Set() };
  await d.getByRole('tab', { name: tab }).focus();
  const steps = Math.min(count + 6, 130);
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < steps; i++) {
    await p.keyboard.press(key); await p.waitForTimeout(35); const f = await p.evaluate(probe); res.n++;
    if (f.out) { res.escaped++; continue; }
    res.names.add(f.name); res.footH = Math.max(res.footH, f.footH);
    if (f.hidden) res.hidden.add(`${key}:${f.name}`); else if (f.cut > 4) res.partly.add(`${key}:${f.name} (${f.cut}px of ${f.h}, room ${f.room})`);
  }
  const sx = await d.evaluate((x) => { const m = x.querySelector('.modal-body'); return [m.scrollWidth - m.clientWidth, x.scrollWidth - x.clientWidth, document.documentElement.scrollWidth - innerWidth, m.scrollLeft]; });
  console.log(label, `${w}x${h}`, state, JSON.stringify({ presses: res.n, distinct: res.names.size, escaped: res.escaped, footH: res.footH, sideways: sx, hidden: [...res.hidden], partly: [...res.partly], errors }));
  if (res.hidden.size || res.partly.size) await p.screenshot({ path: `${OUT}/walk-${label}-${w}-${state}.png` });
  await c.close();
}
await b.close();
