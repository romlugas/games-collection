import { writeFileSync } from 'node:fs';
import { APP, OUT, api, expect, equals, finish, go, isFocused, overflow, page, record, results, seedLibrary, section, setSuite, sleep } from './lib.mjs';
const log = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' '));
setSuite('explore');
await seedLibrary(APP);
const games = (await api(APP, '/api/games')).data.items; const id = games.find((g) => g.title === 'Alpha Racer').id;
const wid = games.find((g) => g.title === 'Wish One').id;
const cons = (await api(APP, '/api/consoles')).data; const list = cons.items ?? cons;
// is the + on top of whatever overlay is open?
const fabOnTop = (p) => p.evaluate(() => { const f = document.querySelector('.fab'); if (!f) return false; const b = f.getBoundingClientRect(); return f.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); });
const covered = (p) => p.evaluate(() => { const f = document.querySelector('.fab'); const b = f.getBoundingClientRect(); return [...document.querySelectorAll('main :is(a,button,input,select,textarea), [role=dialog] :is(a,button,input,select,textarea)')].filter((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return r.width > 1 && x > b.left && x < b.right && y > b.top && y < b.bottom; }).map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)); });
for (const w of [390, 1280]) await section(`overlays ${w}`, async () => {
  const p = await page({ w, h: 844 });
  await p.locator('.fab').click(); await p.locator('.fab-item').first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await sleep(400);
  record(`${w}: + behind Add a game`, !(await fabOnTop(p)), 'on top');
  await p.mouse.click(5, 5); await sleep(400);
  if (!(await d.count())) lines.push(`INFO ${w} after backdrop close focus on +: ${await isFocused(p.locator('.fab'))} tag=${await p.evaluate(() => document.activeElement.tagName)}`);
  lines.push(`INFO ${w} backdrop click on add dialog: open=${await d.count()} focus=${await p.evaluate(() => document.activeElement.className)}`);
  await go(p, APP + '/');
  if (w === 390) { await p.getByRole('button', { name: /^filters/i }).click(); await p.getByRole('dialog').first().waitFor(); await sleep(400); record('390: + behind the filter sheet', !(await fabOnTop(p)), 'on top'); await go(p, APP + '/'); }
  // More menu and + menu do not stay open together
  if (w === 390) { await p.locator('.fab').click(); await p.locator('.fab-item').first().waitFor(); const m = p.locator('.topbar').getByRole('button', { name: /more/i }); await p.touchscreen.tap(...await m.boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2])); await sleep(400); lines.push(`INFO More while + open: fabMenu=${await p.locator('.fab-menu').count()} more=${await p.locator('#more-panel').count()}`); await go(p, APP + '/'); }
  // toast after adding must not hide the +
  await p.locator('.fab').click(); await p.locator('.fab-item').nth(1).click(); const c = p.getByRole('dialog', { name: 'Add a console' }); await c.waitFor();
  await c.getByLabel(/^platform/i).first().selectOption('PS2'); await c.locator('button[type=submit]:visible').last().click(); await c.waitFor({ state: 'detached' });
  await p.locator('.toast').first().waitFor(); await sleep(400); record(`${w}: toast leaves the + clickable`, await fabOnTop(p), 'covered');
});
await section('slow network', async () => {
  const p = await page(); await p.route('**/api/**', async (r) => { await sleep(1500); await r.continue(); });
  await p.goto(APP + '/', { waitUntil: 'domcontentloaded' }); await p.locator('.fab').click();
  await expect('slow network: + menu works while loading', () => p.locator('.fab-item').count(), (v) => v === 2);
  await sleep(2500); await equals('slow network: menu stays open after data arrives', () => p.locator('.fab-item').count(), 2);
  await p.unrouteAll({ behavior: 'ignoreErrors' });
});
await section('server down', async () => {
  const p = await page(); await p.route('**/api/**', (r) => r.abort());
  await p.locator('.fab').click(); await p.locator('.fab-item').nth(1).click(); const c = p.getByRole('dialog', { name: 'Add a console' }); await c.waitFor();
  await c.getByLabel(/^platform/i).first().selectOption('PS2'); await c.locator('button[type=submit]:visible').last().click();
  await expect('server down: add console shows an error and keeps the dialog', async () => (await c.getByRole('alert').count()) > 0);
});
await finish();
writeFileSync(`${OUT}/explore2.log`, lines.join('\n') + '\n');
const bad = results.filter((r) => !r.passed);
log(`${results.length - bad.length}/${results.length} passed`);
for (const f of bad.slice(0, 25)) log(`[${f.suite}] ${f.name} -> ${f.detail}`);
for (const l of lines.filter((l) => l.startsWith('INFO'))) log(l.slice(0, 200));
process.exit(bad.length ? 1 : 0);
