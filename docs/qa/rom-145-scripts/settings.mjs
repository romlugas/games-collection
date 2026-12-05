import { writeFileSync } from 'node:fs';
import { APP, OFF, AUTH, PASSWORD, OUT, add, api, equals, expect, finish, go, isFocused, overflow, page, record, results, reset, section, seedLibrary, setSuite, sleep } from './lib.mjs';
const log = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' '));
const GOOD = 'fakeqakey0000000good1234', BAD = 'fakeqakeyrejected00000', DOWN = 'fakeqakeyunreachable00', SLOW = 'fakeqakeyslowkey005678';
const h1 = (p) => p.locator('main h1').textContent();
const attr = (p, n) => p.evaluate((a) => document.documentElement.getAttribute(a), n);
const bg = (p) => p.evaluate(() => getComputedStyle(document.querySelector('.set-card')).backgroundColor);
const radio = (p, group, name) => p.getByRole('group', { name: group }).getByRole('radio', { name, exact: true });
const pick = (p, group, name) => p.locator('fieldset').filter({ hasText: group }).locator('label', { hasText: new RegExp(`^${name}$`) }).click();
const status = (p) => p.locator('.set-status').textContent();
const field = (p) => p.locator('#rawg-key');
const save = (p) => p.locator('.set-form button[type=submit]');
const removeBtn = (p) => p.getByRole('button', { name: 'Remove saved key' });
const err = (p) => p.locator('#rawg-key-error').textContent({ timeout: 100 });
const focusName = (p) => p.evaluate(() => { const e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40) || e.tagName; });
const fits = async (p) => (await overflow(p)) <= 0;
const meta = (base) => async () => (await api(base, '/api/health')).data.metadataEnabled;
const leaks = (p, key) => p.evaluate((k) => [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie, document.body.innerText].filter((s) => s.includes(k)).length, key);

await api(OFF, '/api/settings/rawg', { method: 'DELETE' }); await api(APP, '/api/settings/rawg', { method: 'DELETE' });
await seedLibrary(APP); await reset(OFF);

setSuite('navigation');
await section('sidebar', async () => {
  const p = await page();
  const link = p.locator('.sidebar-foot').getByRole('link', { name: 'Settings' });
  await equals('1280: Settings button in sidebar foot', () => link.count(), 1);
  const g = await p.evaluate(() => { const s = document.querySelector('.sidebar-foot a'); const f = document.querySelector('.sidebar-foot'); const side = f.parentElement.getBoundingClientRect(); return { bottomGap: Math.round(side.bottom - f.getBoundingClientRect().bottom), vh: innerHeight, top: Math.round(s.getBoundingClientRect().top) }; });
  record('1280: Settings sits at the bottom of the sidebar', g.top > g.vh * 0.7, g);
  await link.click();
  await expect('1280: goes to /settings', async () => new URL(p.url()).pathname === '/settings' && (await h1(p)) === 'Settings');
  await equals('1280: link is current', () => link.getAttribute('aria-current'), 'page');
  await p.goBack(); await expect('1280: Back returns to collection', () => new URL(p.url()).pathname === '/');
  await link.focus(); await p.keyboard.press('Enter'); await expect('1280: keyboard opens Settings', () => new URL(p.url()).pathname === '/settings');
  lines.push(`INFO 1280 focus after nav: ${await focusName(p)}; title ${await p.title()}`);
  for (const url of ['/', '/consoles', '/wishlist', '/stats', '/settings']) { await go(p, APP + url);
    await equals(`1280 ${url}: no Display settings control`, () => p.getByRole('button', { name: /display/i }).count(), 0); }
});
for (const w of [320, 390]) await section(`phone ${w}`, async () => {
  const p = await page({ w, h: 844 });
  const more = p.locator('.topbar').getByRole('button', { name: /more/i });
  await more.click();
  const panel = p.locator('#more-panel');
  await equals(`${w}: More has no theme/animation controls`, () => panel.locator('input, fieldset').count(), 0);
  const link = panel.getByRole('link', { name: 'Settings' });
  await expect(`${w}: More has Settings`, () => link.isVisible());
  await link.click();
  await expect(`${w}: goes to /settings and the panel closes`, async () => new URL(p.url()).pathname === '/settings' && (await panel.count()) === 0);
  lines.push(`INFO ${w} focus after More>Settings: ${await focusName(p)}`);
  await equals(`${w}: no sideways scroll on settings`, () => fits(p), true);
  await go(p, APP + '/'); await more.focus(); await p.keyboard.press('Enter'); await link.waitFor();
  await expect(`${w}: keyboard: More focuses its first entry`, () => isFocused(link));
  await p.keyboard.press('Escape'); await expect(`${w}: Esc closes More, focus back`, async () => (await panel.count()) === 0 && (await isFocused(more)));
  await p.keyboard.press('Enter'); await link.waitFor(); await p.keyboard.press('Enter');
  await expect(`${w}: keyboard opens Settings`, () => new URL(p.url()).pathname === '/settings');
  // bottom of the page: the last control is not hidden behind the + button or the bottom nav
  await p.evaluate(() => scrollTo(0, 1e6));
  await equals(`${w}: Save key not covered at page end`, () => save(p).evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }), true);
});

setSuite('appearance');
for (const w of [390, 1280]) await section(`appearance ${w}`, async () => {
  const p = await page({ w, h: 844, url: '/settings', theme: 'light', motion: 'full' });
  const light = await bg(p);
  await pick(p, 'Theme', 'Dark'); await equals(`${w}: Dark applies`, () => attr(p, 'data-theme'), 'dark');
  const dark = await bg(p); record(`${w}: background changes`, light !== dark, [light, dark]);
  await pick(p, 'Animations', 'Off'); await equals(`${w}: Off applies`, () => attr(p, 'data-motion'), 'off');
  await p.reload({ waitUntil: 'networkidle' });
  await equals(`${w}: Dark + Off survive reload`, async () => [await attr(p, 'data-theme'), await attr(p, 'data-motion'), await radio(p, 'Theme', 'Dark').isChecked(), await radio(p, 'Animations', 'Off').isChecked(), await bg(p)], ['dark', 'off', true, true, dark]);
  await pick(p, 'Animations', 'Reduced'); await p.reload({ waitUntil: 'networkidle' });
  await equals(`${w}: Reduced survives reload`, () => attr(p, 'data-motion'), 'reduced');
  await pick(p, 'Animations', 'Full'); await p.reload({ waitUntil: 'networkidle' });
  await equals(`${w}: Full survives reload`, async () => [await attr(p, 'data-motion'), await radio(p, 'Animations', 'Full').isChecked()], [null, true]);
  await pick(p, 'Theme', 'Light'); await p.emulateMedia({ colorScheme: 'dark' }); await equals(`${w}: Light wins over a dark device`, () => bg(p), light);
  await pick(p, 'Theme', 'System'); await equals(`${w}: System follows a dark device`, () => bg(p), dark);
  await p.emulateMedia({ colorScheme: 'light' }); await equals(`${w}: System follows a light device`, () => bg(p), light);
  await p.reload({ waitUntil: 'networkidle' }); await equals(`${w}: System survives reload`, async () => [await attr(p, 'data-theme'), await radio(p, 'Theme', 'System').isChecked()], [null, true]);
  await radio(p, 'Theme', 'System').focus(); await p.keyboard.press('ArrowRight');
  await equals(`${w}: arrow key selects Light`, async () => [await radio(p, 'Theme', 'Light').isChecked(), await attr(p, 'data-theme')], [true, 'light']);
  await p.keyboard.press('Tab'); await expect(`${w}: Tab moves to Animations group`, () => isFocused(radio(p, 'Animations', 'Full')));
  await p.keyboard.press('ArrowLeft'); await equals(`${w}: arrow wraps to Off`, () => attr(p, 'data-motion'), 'off');
});
await section('two tabs', async () => {
  const a = await page({ url: '/settings' }); const b = await a.context().newPage(); await go(b, APP + '/settings');
  await pick(a, 'Theme', 'Dark'); await expect('theme follows in a second tab', async () => (await attr(b, 'data-theme')) === 'dark');
});
for (const w of [320, 390, 761, 1280]) for (const theme of ['light', 'dark']) await section(`layout ${w} ${theme}`, async () => {
  const p = await page({ w, h: 844, url: '/settings', theme });
  await equals(`${w} ${theme}: /settings fits`, () => fits(p), true);
  await field(p).fill(BAD); await p.getByRole('button', { name: 'Show key' }).click(); await save(p).click();
  await expect(`${w} ${theme}: invalid key message`, () => err(p), (v) => v === 'RAWG rejected this key');
  await equals(`${w} ${theme}: fits with the error and long key`, () => fits(p), true);
  await p.screenshot({ path: `${OUT}/settings-${w}-${theme}.png`, fullPage: true });
});

setSuite('rawg');
for (const [base, w, initial] of [[OFF, 390, 'Not configured. RAWG search is off; you can still add games by hand.'], [APP, 1280, 'From RAWG_API_KEY, ends with e1v9.']]) await section(`key cycle ${w}`, async () => {
  await api(base, '/api/settings/rawg', { method: 'DELETE' });
  const p = await page({ base, w, h: 844, url: '/settings' });
  const envOn = base === APP;
  await expect(`${w}: initial status`, () => status(p), (v) => v === initial);
  await equals(`${w}: no remove button without a saved key`, () => removeBtn(p).count(), 0);
  await equals(`${w}: field is a password`, () => field(p).getAttribute('type'), 'password');
  await save(p).click(); await expect(`${w}: empty -> "Paste a key first."`, async () => (await err(p)) === 'Paste a key first.' && (await isFocused(field(p))));
  for (const [key, label] of [['short', 'malformed'], [BAD, 'rejected'], [DOWN, 'unreachable']]) {
    await field(p).fill(key); await save(p).click();
    await expect(`${w}: ${label}: message shown`, async () => { const t = await err(p); lines.push(`INFO ${w} ${label}: ${t}`); return !!t && !t.includes(key); });
    await equals(`${w}: ${label}: field invalid, keeps focus and value`, async () => [await field(p).getAttribute('aria-invalid'), await isFocused(field(p)), await field(p).inputValue() === key], ['true', true, true]);
    await equals(`${w}: ${label}: status unchanged`, () => status(p), initial);
    await equals(`${w}: ${label}: nothing saved`, async () => (await api(base, '/api/settings/rawg')).data.source, envOn ? 'env' : 'none');
    await field(p).fill(''); await equals(`${w}: ${label}: typing clears the error`, () => p.locator('#rawg-key-error').count(), 0);
  }
  await p.getByRole('button', { name: 'Show key' }).click(); await equals(`${w}: Show key reveals`, () => field(p).getAttribute('type'), 'text');
  await field(p).fill(GOOD); await p.keyboard.press('Tab'); await field(p).press('Enter');
  await expect(`${w}: save -> Saved status`, () => status(p), (v) => v === 'Saved in the app, ends with 1234.');
  await equals(`${w}: field cleared and hidden again`, async () => [await field(p).inputValue(), await field(p).getAttribute('type')], ['', 'password']);
  await equals(`${w}: key not in URL/storage/cookie/page`, () => leaks(p, GOOD), 0);
  await expect(`${w}: toast`, () => p.getByText('RAWG key saved').first().isVisible());
  await equals(`${w}: fits when saved`, () => fits(p), true);
  // in-app navigation, no reload: RAWG search must be usable
  const nav = async (name) => w < 500 ? p.locator('.bottom-nav a, nav a').filter({ hasText: name }).filter({ visible: true }).first().click() : p.locator('.sidebar a').filter({ hasText: name }).first().click();
  const searchTab = async () => { await nav('Collection'); await p.locator('.fab').click(); await p.locator('.fab-item').first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); const v = await d.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled'); await sleep(300); await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); return v; };
  record(`${w}: Search RAWG enabled after save, no reload`, (await searchTab()) !== 'true', 'tab disabled');
  await go(p, base + '/settings');
  await expect(`${w}: saved status after reload`, () => status(p), (v) => v === 'Saved in the app, ends with 1234.');
  await removeBtn(p).click(); const box = p.getByRole('alertdialog');
  await expect(`${w}: confirm opens, focus on Cancel`, () => isFocused(box.getByRole('button', { name: 'Cancel' })));
  await equals(`${w}: fits with confirm`, () => fits(p), true);
  await p.keyboard.press('Escape'); await expect(`${w}: Esc cancels, focus on Remove saved key`, async () => (await box.count()) === 0 && (await isFocused(removeBtn(p))));
  await equals(`${w}: still saved`, async () => (await api(base, '/api/settings/rawg')).data.source, 'saved');
  await p.route('**/api/settings/rawg', (r) => r.request().method() === 'DELETE' ? r.abort() : r.continue());
  await removeBtn(p).click(); await box.getByRole('button', { name: 'Remove key' }).click();
  await expect(`${w}: server down on remove: error in dialog`, async () => { const t = await box.getByRole('alert').textContent({ timeout: 100 }); lines.push(`INFO ${w} remove down: ${t}`); return !!t; });
  await p.unrouteAll();
  await box.getByRole('button', { name: 'Remove key' }).click();
  await expect(`${w}: removed -> falls back`, () => status(p), (v) => v === initial);
  await expect(`${w}: focus on the RAWG heading`, () => isFocused(p.locator('#set-rawg')));
  await equals(`${w}: remove button gone`, () => removeBtn(p).count(), 0);
  record(`${w}: Search RAWG ${envOn ? 'still on (env)' : 'off'} after removal, no reload`, ((await searchTab()) === 'true') === !envOn, 'wrong tab state');
});

setSuite('resilience');
await section('load', async () => {
  const p = await page({ base: OFF });
  let mode = 'slow';
  await p.route('**/api/settings/rawg', async (r) => { if (r.request().method() !== 'GET') return r.continue(); if (mode === 'slow') { await sleep(2000); return r.continue(); } if (mode === '500') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"QA boom"}' }); if (mode === 'down') return r.abort(); return r.continue(); });
  await p.goto(OFF + '/settings', { waitUntil: 'domcontentloaded' });
  await expect('slow GET: loading text', () => status(p), (v) => v === 'Reading the key status…', 1500);
  await expect('slow GET: then status', () => status(p), (v) => v.startsWith('Not configured'));
  mode = '500'; await go(p, OFF + '/settings');
  await expect('GET 500: unknown + message', async () => (await status(p)) === 'Key status unknown.' && (await p.locator('.set-load-error').textContent()).includes('QA boom'));
  await equals('GET 500: Theme still usable, page fits', async () => { await pick(p, 'Theme', 'Dark'); return [await attr(p, 'data-theme'), await fits(p)]; }, ['dark', true]);
  mode = 'ok'; await p.locator('.set-load-error button').click(); await expect('GET 500: Try again recovers', () => status(p), (v) => v.startsWith('Not configured'));
  mode = 'down'; await go(p, OFF + '/settings');
  const banner = p.locator('main').getByRole('alert').filter({ hasText: 'reach the server' });
  await expect('GET down: banner', () => banner.first().isVisible());
  mode = 'ok'; await banner.first().getByRole('button', { name: 'Retry' }).click(); await expect('GET down: Retry recovers', () => status(p), (v) => v.startsWith('Not configured'));
});
await section('save failures', async () => {
  const p = await page({ base: OFF, url: '/settings', w: 390 });
  await p.route('**/api/settings/rawg', (r) => r.request().method() === 'PUT' ? r.abort() : r.continue());
  await field(p).fill(GOOD); await save(p).click();
  await expect('PUT down: error shown, button usable again', async () => { const t = await err(p); lines.push(`INFO put down: ${t}`); return !!t && (await save(p).textContent()) === 'Save key'; });
  await equals('PUT down: key kept for retry', () => field(p).inputValue(), GOOD);
  await p.unrouteAll();
  await p.route('**/api/settings/rawg', (r) => r.request().method() === 'PUT' ? r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>bad gateway</h1>' }) : r.continue());
  await save(p).click(); await expect('PUT 502 html: readable message', () => err(p), (v) => v === 'Request failed (502)');
  await p.unrouteAll();
  let puts = 0; p.on('request', (r) => { if (r.method() === 'PUT') puts++; });
  await field(p).fill(SLOW); await save(p).click();
  await expect('slow PUT: Checking state', async () => (await save(p).textContent()) === 'Checking…' && (await save(p).getAttribute('aria-disabled')) === 'true' && (await field(p).getAttribute('readonly')) !== null && (await p.locator('.set-pending').textContent()).startsWith('Checking the key'), (v) => v === true, 1500);
  await p.screenshot({ path: `${OUT}/settings-checking.png` });
  await save(p).click({ force: true }); await field(p).press('Enter');
  await expect('slow PUT: ends saved', () => status(p), (v) => v === 'Saved in the app, ends with 5678.', 8000);
  await equals('slow PUT: double submit sends one request', async () => puts, 1);
  await api(OFF, '/api/settings/rawg', { method: 'DELETE' });
});
await section('leave while saving', async () => {
  const p = await page({ base: OFF, url: '/settings' });
  await field(p).fill(SLOW); await save(p).click(); await p.locator('.sidebar a').filter({ hasText: 'Collection' }).first().click();
  await expect('left during save: key still saved', async () => (await api(OFF, '/api/settings/rawg')).data.source, (v) => v === 'saved', 8000);
  await p.locator('.fab').click(); await p.locator('.fab-item').first().click();
  await expect('left during save: Search RAWG enabled without reload', async () => (await p.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')) !== 'true');
  await api(OFF, '/api/settings/rawg', { method: 'DELETE' });
});
await section('429', async () => {
  const p = await page({ base: OFF, url: '/settings' });
  let last = '';
  for (let i = 0; i < 12; i++) { await field(p).fill('short'); const done = p.waitForResponse((r) => r.request().method() === 'PUT'); await save(p).click(); const r = await done; await sleep(100); last = `${r.status()} ${await err(p)}`; if (r.status() === 429) break; }
  record('11th save: 429 with a readable message', /^429 \S.+/.test(last), last); lines.push(`INFO 429: ${last}`);
});
await section('server stops entirely', async () => {
  const p = await page({ url: '/settings' });
  await p.route('**/api/**', (r) => r.abort()); await p.locator('.sidebar a').filter({ hasText: 'Collection' }).first().click(); await p.locator('.sidebar-foot a').click();
  await expect('all API down: settings still renders with a banner', async () => (await h1(p)) === 'Settings' && (await p.getByRole('alert').count()) > 0);
  await equals('all API down: theme still applies', async () => { await pick(p, 'Theme', 'Dark'); return attr(p, 'data-theme'); }, 'dark');
});
await section('login', async () => {
  const p = await page({ base: AUTH, url: '/settings', w: 390 });
  await expect('password set: /settings shows the login', () => p.locator('input[type=password]').count(), (v) => v === 1);
  await equals('password set: no key card before login', () => p.locator('#rawg-key').count(), 0);
  await p.locator('input[type=password]').fill(PASSWORD); await p.keyboard.press('Enter');
  await expect('after login: back on Settings', () => field(p).isVisible());
  await expect('after login: status', () => status(p), (v) => v.startsWith('Not configured'));
  await p.context().clearCookies(); await field(p).fill(GOOD); await save(p).click();
  await expect('session lost on save: login screen', async () => (await p.locator('#rawg-key').count()) === 0 && (await p.locator('input[type=password]').count()) === 1);
  await equals('session lost: key not in URL/storage', () => leaks(p, GOOD), 0);
});
await finish();
writeFileSync(`${OUT}/settings.log`, lines.join('\n') + '\n');
const bad = results.filter((r) => !r.passed);
log(`${results.length - bad.length}/${results.length} passed`);
for (const f of bad.slice(0, 30)) log(`[${f.suite}] ${f.name} -> ${f.detail}`);
for (const l of lines.filter((l) => l.startsWith('INFO'))) log(l.slice(0, 200));
process.exit(bad.length ? 1 : 0);
