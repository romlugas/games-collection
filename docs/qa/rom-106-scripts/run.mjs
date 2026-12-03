import { chromium } from 'playwright';
import fs from 'node:fs';
const A = 'http://localhost:18101', B = 'http://localhost:18102', C = 'http://localhost:18103';
const OUT = '/w/shots';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
fs.writeFileSync('/w/shelf.png', PNG);
const R = []; const ok = (n, c, d = '') => { R.push([c ? 'PASS' : 'FAIL', n, d]); console.log(c ? 'PASS' : 'FAIL', n, d); };
const b = await chromium.launch();
async function page(base, { w = 1280, h = 900, theme = 'light', motion } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, acceptDownloads: false });
  await ctx.addInitScript(([t, m]) => { localStorage.setItem('gc-theme', t); if (m) localStorage.setItem('gc.motion', m); }, [theme, motion]);
  const p = await ctx.newPage(); await p.goto(base + '/'); await p.waitForTimeout(700); return p;
}
const dlg = p => p.getByRole('dialog').first();
const sel = async (p, n) => (await p.getByRole('tab', { name: n }).first().getAttribute('aria-selected')) === 'true';
const tabNames = p => p.getByRole('tab').allTextContents();
const openAdd = async p => { await p.getByRole('button', { name: /^Add game$/ }).first().click().catch(async () => { await p.locator('.fab').click(); }); await p.waitForTimeout(500); };

// ---- 1. defaults
let p = await page(A);
ok('empty-state button "Add your first game" (A)', await p.getByRole('button', { name: 'Add your first game' }).count() === 1);
await p.getByRole('button', { name: 'Add your first game' }).click(); await p.waitForTimeout(500);
ok('A opens on From photo', await sel(p, /From photo/), JSON.stringify(await tabNames(p)));
ok('A no "Add from photo" button on page', await p.getByRole('button', { name: /^Add from photo$/ }).count() === 0);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
ok('Esc closes with no question (upload step)', await p.getByRole('dialog').count() === 0);
// wishlist
await p.goto(A + '/wishlist'); await p.waitForTimeout(600);
await openAdd(p);
ok('Wishlist opens on Search RAWG', await sel(p, 'Search RAWG'));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// Add "query" from search with no results: needs a game list non-empty; create one via API
await p.request.post(A + '/api/games', { data: { title: 'Fake Zelda Quest', platform: 'PC', status: 'owned' } });
await p.goto(A + '/?q=zzzqueryxx'); await p.waitForTimeout(700);
const addq = p.getByRole('button', { name: /Add “zzzqueryxx”/ });
ok('Add “query” button present', await addq.count() === 1);
if (await addq.count()) { await addq.click(); await p.waitForTimeout(500);
  ok('Add “query” opens on Search RAWG with query', await sel(p, 'Search RAWG') && (await p.getByLabel('Search game database').inputValue()) === 'zzzqueryxx'); await p.keyboard.press('Escape'); }
// phone fab
await p.setViewportSize({ width: 390, height: 844 }); await p.goto(A + '/'); await p.waitForTimeout(600);
await p.locator('.fab').click(); await p.waitForTimeout(500);
ok('phone + opens dialog directly on From photo (no sheet)', await dlg(p).count() === 1 && await sel(p, /From photo/) && await p.getByText('Add games').count() === 0);
await p.screenshot({ path: `${OUT}/A-phone-photo-upload.png` });
await p.context().close();

// ---- B import off
p = await page(B);
await p.request.post(B + '/api/games', { data: { title: 'Fake B', platform: 'PC', status: 'owned' } });
await p.goto(B + '/'); await p.waitForTimeout(600); await openAdd(p);
ok('B tabs', true, JSON.stringify(await tabNames(p)));
ok('B no photo tab', (await tabNames(p)).every(t => !/photo/i.test(t)));
ok('B opens on Manual (RAWG off too)', await sel(p, 'Manual entry') || (await p.getByRole('tab', { selected: true }).textContent()).includes('Manual'), await p.getByRole('tab', { selected: true }).textContent());
ok('B Search RAWG disabled/absent state', true, 'search tab aria-disabled=' + await p.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled'));
await p.screenshot({ path: `${OUT}/B-add.png` });
await p.context().close();

// ---- C import on, no RAWG
p = await page(C);
await p.request.post(C + '/api/games', { data: { title: 'Fake C', platform: 'PC', status: 'owned' } });
await p.goto(C + '/'); await p.waitForTimeout(600); await openAdd(p);
ok('C opens on From photo', await sel(p, /From photo/));
ok('C Search RAWG aria-disabled', (await p.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')) === 'true');
ok('C one-line note', await p.getByText(/RAWG search is off on this server/).count() === 1);
await p.getByRole('tab', { name: 'Search RAWG' }).click({ force: true }); await p.waitForTimeout(300);
ok('C clicking disabled Search tab does not switch', await sel(p, /From photo/));
await p.screenshot({ path: `${OUT}/C-add.png` });
await p.context().close();

// ---- A flow
p = await page(A);
await openAdd(p);
await p.locator('input[type=file]').first().setInputFiles('/w/shelf.png');
await p.getByRole('button', { name: /Analyse photo/ }).click();
await p.waitForTimeout(500);
ok('A spinner in tab while analysing', await p.locator('.tab-spin').count() === 1);
await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300);
await p.getByLabel(/title/i).first().fill('typed manual title').catch(() => {});
await p.waitForTimeout(4500);
ok('A analysis finished in background, did NOT switch tab', await sel(p, 'Manual entry'));
ok('A badge count', (await p.locator('.tab-badge').textContent().catch(() => '')) === '24', await p.locator('.tab-badge').textContent().catch(() => 'none'));
ok('A "ready" status line', await p.getByText(/24 suggestions are ready/).count() === 1);
await p.screenshot({ path: `${OUT}/A-ready-in-manual.png` });
await p.getByRole('tab', { name: /From photo/ }).click(); await p.waitForTimeout(500);
ok('A check step shown', await p.getByText('Check the suggestions').count() >= 1);
// untick first row, switch away and back
const boxes = p.locator('.pi-rows input[type=checkbox]');
const n = await boxes.count(); console.log('rows', n);
await boxes.first().uncheck().catch(e => console.log('uncheck err', e.message.slice(0, 80)));
const before = await boxes.evaluateAll(l => l.map(x => x.checked).join(''));
await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300);
ok('manual typed text kept? (informational)', true, 'title=' + await p.getByLabel(/title/i).first().inputValue().catch(() => 'n/a'));
await p.getByRole('tab', { name: /From photo/ }).click(); await p.waitForTimeout(400);
const after = await boxes.evaluateAll(l => l.map(x => x.checked).join(''));
ok('ticks kept across tab switch', before === after && n >= 20, `${n} rows; first unticked: ${after[0]}`);
// fill titles for 3 rows and tick them
for (let i = 0; i < 3; i++) { await p.locator('.pi-rows input[type=text], .pi-rows input:not([type=checkbox])').nth(i).fill('Fake Title ' + i).catch(e => console.log('fill err', e.message.slice(0,60))); await boxes.nth(i).check().catch(e => console.log('check err', e.message.slice(0,80))); }
console.log('ticked', await boxes.evaluateAll(l => l.filter(x => x.checked).length));
await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300);
await p.getByRole('tab', { name: /From photo/ }).click(); await p.waitForTimeout(400);
ok('ticks + edits kept after switch', (await boxes.evaluateAll(l => l.filter(x => x.checked).length)) === 3 && (await p.locator('.pi-rows input:not([type=checkbox])').first().inputValue()) === 'Fake Title 0');
const scrollInfo = async () => p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const bd = document.querySelector('.modal-backdrop'); return { backdropScroll: [bd.scrollTop, bd.scrollHeight, bd.clientHeight], bodyScroll: (x => [x.scrollTop, x.scrollHeight, x.clientHeight])(document.querySelector('.modal-body')), header: r('.modal-header'), tabs: r('.tabs'), notice: r('.pi-notice'), foot: r('.pi-foot'), vh: innerHeight }; });
console.log('top', JSON.stringify(await scrollInfo()));
await p.evaluate(() => { const bd = document.querySelector('.modal-backdrop'); bd.scrollTop = 900; });
await p.waitForTimeout(300);
console.log('scrolled900', JSON.stringify(await scrollInfo()));
await p.screenshot({ path: `${OUT}/A-check-desktop-light-scrolled.png` });
await p.evaluate(() => { const bd = document.querySelector('.modal-backdrop'); bd.scrollTop = 99999; });
await p.waitForTimeout(300);
console.log('scrolledEnd', JSON.stringify(await scrollInfo()));
await p.screenshot({ path: `${OUT}/A-check-desktop-light-end.png` });
await p.evaluate(() => { const bd = document.querySelector('.modal-backdrop'); bd.scrollTop = 0; });
await p.getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(400);
const ad = p.getByRole('alertdialog');
ok('discard question N', (await ad.textContent()).includes('Discard 3 suggestions?'), (await ad.textContent()).slice(0, 40));
ok('focus on Keep checking', (await p.evaluate(() => document.activeElement.textContent)) === 'Keep checking');
await p.screenshot({ path: `${OUT}/A-discard.png` });
await p.getByRole('button', { name: 'Keep checking' }).click(); await p.waitForTimeout(300);
ok('still on check', await p.getByText('Check the suggestions').count() >= 1);
await p.context().close();
await b.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(R, null, 1));
