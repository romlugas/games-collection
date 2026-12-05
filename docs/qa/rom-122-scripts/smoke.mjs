// Smoke test of the running production image: add by hand, real ocr photo import, edit, delete (ROM-122).
// BASE=http://127.0.0.1:<port> PW_FROM=<package.json next to playwright> [OUT=dir] node smoke.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const BASE = process.env.BASE; const OUT = process.env.OUT ?? 'shots'; const b = await chromium.launch();
const games = async () => (await (await fetch(BASE + '/api/games')).json()).items;
for (let i = 0; i < 60 && !(await (await fetch(BASE + '/api/import/status')).json()).enabled; i++) await new Promise((r) => setTimeout(r, 2000));
const art = await (await b.newPage({ viewport: { width: 900, height: 600 } }));
await art.setContent('<body style="margin:0;background:#fff;font:bold 54px sans-serif;color:#000;padding:50px"><p>HOLLOW KNIGHT</p><p>CELESTE</p><p>PORTAL 2</p></body>');
const shelf = await art.screenshot({ type: 'png' });
for (const [w, h] of [[1280, 800], [375, 667]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
  const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(BASE + '/'); await p.waitForTimeout(800);
  const openAdd = async () => { await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400); return d; };
  let d = await openAdd(); await d.getByRole('tab', { name: 'Manual entry' }).click();
  await d.getByLabel(/^Title/).fill(`Smoke manual ${w}`); await d.getByLabel(/^Platform/).selectOption({ index: 1 });
  await d.getByRole('button', { name: 'Add to collection' }).click(); await d.waitFor({ state: 'detached' });
  console.log(w, 'manual add:', (await games()).some((g) => g.title === `Smoke manual ${w}`) ? 'saved' : 'MISSING');
  d = await openAdd();
  const wait = p.waitForEvent('filechooser'); await d.getByRole('button', { name: w < 500 ? 'Choose from library' : 'Choose a photo' }).click();
  await (await wait).setFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: shelf });
  await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor({ timeout: 90000 });
  const rows = d.locator('.pi-row'); const count = await rows.count();
  await d.getByRole('button', { name: 'Select all' }).click();
  await d.getByLabel('Platform for all rows').selectOption({ index: 1 }); await d.getByRole('button', { name: 'Apply to all' }).click();
  const titles = d.getByPlaceholder('No match. Type the title');
  for (let i = 0, k = await titles.count(); i < k; i++) await titles.nth(i).fill(`Smoke photo ${w} ${i}`);
  await p.screenshot({ path: `${OUT}/smoke-check-${w}.png` });
  const before = (await games()).length;
  await d.getByRole('button', { name: /^Add \d/ }).click(); await p.waitForTimeout(2500);
  console.log(w, 'real ocr rows:', count, '| added:', (await games()).length - before);
  await p.screenshot({ path: `${OUT}/smoke-after-${w}.png` });
  console.log(w, 'errors:', JSON.stringify(errors)); await c.close();
}
const g = (await games())[0];
const patch = await fetch(`${BASE}/api/games/${g.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rating: 9, status: 'playing' }) });
const e = await patch.json(); console.log('edit', patch.status, e.rating, e.status);
const fd = new FormData(); fd.append('file', new Blob([shelf], { type: 'image/png' }), 'cover.png');
const up = await fetch(`${BASE}/api/games/${g.id}/cover`, { method: 'POST', body: fd }); console.log('cover upload', up.status, up.ok ? 'ok' : await up.text());
{ const p = await b.newPage(); const errors = []; p.on('pageerror', (x) => errors.push(x.message));
  for (const path of ['/', '/wishlist', '/stats']) { await p.goto(BASE + path); await p.waitForTimeout(900); console.log('page', path, (await p.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 90)); }
  console.log('page errors', JSON.stringify(errors)); await p.close(); }
const del = await fetch(`${BASE}/api/games/${g.id}`, { method: 'DELETE' }); console.log('delete', del.status, 'gone:', !(await games()).some((x) => x.id === g.id), '| left', (await games()).length);
await b.close();
