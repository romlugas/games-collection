// ROM-135 smoke of the production compose stack with a fake APP_PASSWORD, RAWG off, real ocr, empty throw-away data.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const A = 'http://127.0.0.1:18135'; const PASS = 'fake-qa-password'; const b = await chromium.launch(); let bad = 0;
const ok = (c, n, d = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : '-> ' + d); };
ok((await fetch(A + '/api/health')).ok, 'health public');
for (const path of ['/api/games', '/api/version', '/covers/x.png']) { const s = (await fetch(A + path)).status; ok(s === 401, `401 without cookie ${path}`, s); }
const art = await b.newPage({ viewport: { width: 900, height: 600 } });
await art.setContent('<body style="margin:0;background:#fff;font:bold 54px sans-serif;color:#000;padding:50px"><p>HOLLOW KNIGHT</p><p>CELESTE</p><p>PORTAL 2</p></body>');
const shelf = await art.screenshot({ type: 'png' });
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
  const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  const api = async (path) => (await c.request.get(A + path)).json(); const games = async () => (await api('/api/games')).items;
  const hs = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await p.goto(A + '/'); await p.waitForTimeout(800);
  const pw = p.locator('input[type=password]'); await pw.fill('wrong-fake'); await pw.press('Enter'); await p.waitForTimeout(800); ok(await pw.count() === 1, `${w} wrong password stays on login`);
  await pw.fill(PASS); await pw.press('Enter'); await p.waitForTimeout(1500); ok(await pw.count() === 0, `${w} login`);
  const cookie = (await c.cookies())[0]; ok(cookie?.httpOnly, `${w} HttpOnly cookie`);
  const v = await api('/api/version'); ok(v.current === '0.8.1' || v.version === '0.8.1', `${w} version 0.8.1`, JSON.stringify(v));
  for (let i = 0; i < 60 && !(await api('/api/import/status')).enabled; i++) { await p.waitForTimeout(2000); }
  await p.reload(); await p.waitForTimeout(1000);
  const openAdd = async () => { await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(450); return d; };
  const T = `Smoke manual ${w}`;
  let d = await openAdd(); await d.getByRole('tab', { name: 'Manual entry' }).click(); await d.getByLabel(/^Title/).fill(T); await d.getByLabel(/^Platform/).selectOption('Switch'); await d.getByRole('button', { name: 'Add to collection' }).click(); await d.waitFor({ state: 'detached' });
  ok((await games()).some((g) => g.title === T), `${w} manual add`);
  d = await openAdd(); const st = d.getByRole('tab', { name: 'Search RAWG' }); console.log('  search tab aria-disabled:', await st.getAttribute('aria-disabled')); await st.click({ force: true }); await p.waitForTimeout(500); const txt = (await d.locator('.tp:not([hidden])').innerText()).replace(/\s+/g, ' ');
  const q = d.getByLabel('Search game database'); if (await q.count() && await q.isEditable()) { await q.fill('zelda'); await p.waitForTimeout(1500); }
  const txt2 = (await d.locator('.tp:not([hidden])').innerText()).replace(/\s+/g, ' '); ok(/RAWG/i.test(await d.innerText()), `${w} search tab explains RAWG off`, txt2); console.log('  panel:', txt2.slice(0, 220)); await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' });
  d = await openAdd(); const chooser = p.waitForEvent('filechooser'); await d.getByRole('button', { name: w < 500 ? 'Choose from library' : 'Choose a photo' }).click(); await (await chooser).setFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: shelf });
  await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor({ timeout: 90000 });
  const rows = await d.locator('.pi-row').count(); await d.getByRole('button', { name: 'Select all' }).click(); await d.getByLabel('Platform for all rows').selectOption('Steam'); await d.getByRole('button', { name: 'Apply to all' }).click();
  const typed = d.getByPlaceholder('No match. Type the title'); for (let i = 0, k = await typed.count(); i < k; i++) await typed.nth(i).fill(`Smoke photo ${w} ${i}`);
  const before = (await games()).length; await d.getByRole('button', { name: /^Add \d/ }).click(); await p.waitForTimeout(3000); const added = (await games()).length - before; ok(rows === 3 && added === 3, `${w} photo import (real ocr)`, `rows ${rows} added ${added}`);
  await p.screenshot({ path: `/out/prod-photo-done-${w}.png` }); await d.getByRole('button', { name: /view/i }).click(); await p.waitForTimeout(800);
  await p.goto(A + '/'); await p.waitForTimeout(900); ok(await p.getByText(T).count() > 0, `${w} collection loads`); ok(await hs() <= 0, `${w} collection no sideways`, await hs()); await p.screenshot({ path: `/out/prod-collection-${w}.png` });
  // edit
  await p.locator(`a.card-link[aria-label^="${T},"]`).first().click(); await p.waitForTimeout(700); await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click(); d = p.getByRole('dialog'); await d.waitFor(); await d.getByLabel(/^title/i).first().fill(T + ' edited'); await d.getByLabel(/^Platform/).first().selectOption('Steam'); await d.getByRole('button', { name: 'Save changes' }).click(); await d.waitFor({ state: 'detached' });
  let g = (await games()).find((x) => x.title === T + ' edited'); ok(g?.platform === 'Steam', `${w} edit saved`);
  const patch = await c.request.patch(`${A}/api/games/${g.id}`, { data: { status: 'playing', rating: 9 } }); ok(patch.ok(), `${w} status + rating`);
  const up = await c.request.post(`${A}/api/games/${g.id}/cover`, { multipart: { file: { name: 'c.png', mimeType: 'image/png', buffer: shelf } } }); const cov = await up.json(); ok(up.ok() && cov.coverSource === 'upload', `${w} cover upload`);
  ok((await c.request.get(A + cov.coverUrl)).ok(), `${w} cover served`);
  const rf = await c.request.post(`${A}/api/games/${g.id}/refresh-metadata`); ok(rf.status() === 503, `${w} refresh disabled 503`, rf.status());
  // delete confirmation: cancel keeps, confirm removes
  await p.reload(); await p.waitForTimeout(900); const del = () => p.getByRole('button', { name: /^delete/i }).filter({ visible: true }).first();
  await del().click(); let cd = p.locator('[role=alertdialog],[role=dialog]').last(); await cd.waitFor(); await p.screenshot({ path: `/out/prod-delete-${w}.png` }); await cd.getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(500); ok((await games()).some((x) => x.id === g.id), `${w} delete cancel keeps`);
  await del().click(); cd = p.locator('[role=alertdialog],[role=dialog]').last(); await cd.waitFor(); await cd.locator('.btn-danger').click(); await p.waitForTimeout(1200); ok(!(await games()).some((x) => x.id === g.id), `${w} delete confirm removes`); ok((await c.request.get(A + cov.coverUrl)).status() === 404, `${w} cover removed with game`);
  // filters
  await p.goto(A + '/?platform=Steam&q=Smoke%20photo'); await p.waitForTimeout(900); ok(await p.locator('.active-filters .chip').filter({ visible: true }).count() >= 1, `${w} filter chips from URL`); await p.reload(); await p.waitForTimeout(900); ok(p.url().includes('platform=Steam'), `${w} filter survives reload`, p.url());
  if (w > 500) { await p.goto(A + '/'); await p.waitForTimeout(800); await p.locator('.fbar').getByRole('button', { name: /^Platform/ }).click(); await p.getByRole('listbox', { name: /Platform/ }).getByRole('option', { name: /^Steam/ }).click(); await p.waitForTimeout(500); ok(p.url().includes('platform=Steam'), 'desktop platform menu writes URL', p.url()); }
  else { await p.goto(A + '/'); await p.waitForTimeout(800); await p.getByRole('button', { name: /^filters/i }).filter({ visible: true }).first().click(); const s = p.getByRole('dialog'); await s.waitFor(); await s.getByRole('button', { name: /^Steam/ }).first().click(); await p.waitForTimeout(500); ok(p.url().includes('platform=Steam'), 'phone sheet writes URL', p.url()); await p.keyboard.press('Escape'); }
  // wishlist
  const wr = await c.request.post(A + '/api/games', { data: { title: `Smoke wish ${w}`, platform: 'Steam', status: 'wishlist' } }); const wg = await wr.json();
  await p.goto(A + '/wishlist'); await p.waitForTimeout(900); ok(await p.getByText(`Smoke wish ${w}`).count() > 0, `${w} wishlist shows`); ok(await hs() <= 0, `${w} wishlist no sideways`); await p.screenshot({ path: `/out/prod-wishlist-${w}.png` });
  await c.request.patch(`${A}/api/games/${wg.id}`, { data: { status: 'owned' } }); await p.reload(); await p.waitForTimeout(900); ok(await p.locator('main').getByText(`Smoke wish ${w}`).count() === 0, `${w} owned leaves wishlist`);
  // consoles
  await p.goto(A + '/consoles'); await p.waitForTimeout(900); await p.getByRole('button', { name: /add (a |your first )?console|^add$/i }).filter({ visible: true }).first().click(); d = p.getByRole('dialog'); await d.waitFor(); await d.locator('#cf-platform').selectOption('Switch'); await d.locator('#cf-edition').fill(`QA edition ${w}`); await d.locator('.btn-primary').click(); await p.waitForTimeout(1500);
  const cons = (await api('/api/consoles')); const list = cons.items ?? cons; ok(list.some((x) => JSON.stringify(x).includes(`QA edition ${w}`)), `${w} console added`);
  await p.goto(A + '/consoles'); await p.waitForTimeout(900); ok(await p.getByText(`QA edition ${w}`).count() > 0, `${w} consoles page lists it`); ok(await hs() <= 0, `${w} consoles no sideways`); await p.screenshot({ path: `/out/prod-consoles-${w}.png` });
  for (const path of ['/stats', '/']) { await p.goto(A + path); await p.waitForTimeout(800); ok((await p.locator('main').innerText()).length > 20 && await hs() <= 0, `${w} page ${path}`); }
  ok(errors.length === 0, `${w} no page errors`, errors.join('|')); await c.close();
}
const codes = []; for (let i = 0; i < 8; i++) codes.push((await fetch(A + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"wrong-fake"}' })).status);
ok(codes.includes(401) && codes.at(-1) === 429, '401 then 429', codes.join());
await b.close(); console.log('failures', bad);
