// /settings (ROM-143, ADR-18): ways in, appearance, layout, the RAWG key and its failures (from ROM-145 settings.mjs).
// Every key is fake; the fake RAWG (fake-upstreams.mjs) refuses, drops or delays some of them by name.
import { APP, AUTH, OFF, PASSWORD, api, equals, expect, fab, fabItems, go, isFocused, overflow, page, record, reset, section, sleep } from '../lib.mjs';

const GOOD = 'fakeqakey0000000good1234';
const BAD = 'fakeqakeyrejected00000';
const DOWN = 'fakeqakeyunreachable00';
const SLOW = 'fakeqakeyslowkey005678';
const NONE = 'Not configured. RAWG search is off; you can still add games by hand.';
const FROM_ENV = 'From RAWG_API_KEY, ends with e1v9.'; // the fake key scripts/qa.sh gives qa-app
const savedText = (key) => `Saved in the app, ends with ${key.slice(-4)}.`;

const path = (p) => new URL(p.url()).pathname;
const title = (p) => p.locator('main h1').textContent();
const root = (p, name) => p.evaluate((a) => document.documentElement.getAttribute(a), name);
const cardColor = (p) => p.evaluate(() => getComputedStyle(document.querySelector('.set-card')).backgroundColor);
const radio = (p, group, name) => p.getByRole('group', { name: group }).getByRole('radio', { name, exact: true });
const pick = (p, group, name) => p.getByRole('group', { name: group }).getByText(name, { exact: true }).click();
const rawg = (p) => p.locator('section[aria-labelledby=set-rawg]'); // the IGDB card below has the same classes
const status = (p) => rawg(p).locator('.set-status').textContent();
const field = (p) => p.locator('#rawg-key');
const save = (p) => rawg(p).locator('.set-form button[type=submit]');
const removeButton = (p) => p.getByRole('button', { name: 'Remove saved key' });
const error = async (p) => ((await p.locator('#rawg-key-error').count()) ? (await p.locator('#rawg-key-error').textContent()).trim() : '');
const fits = async (p) => (await overflow(p)) <= 0;
const source = (base) => async () => (await api(base, '/api/settings/rawg')).data.source;
const forget = async () => { for (const base of [APP, OFF]) await api(base, '/api/settings/rawg', { method: 'DELETE' }); };
/** Where a typed key must never show up. */
const leaks = (p, key) => p.evaluate((k) => [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie, document.body.innerText].filter((s) => s.includes(k)).length, key);
/** Whether "Search RAWG" is usable in Add a game, reached by in-app navigation (a reload would hide a stale state). */
async function searchTabDisabled(p) {
  await p.locator('a[href="/"]').filter({ visible: true }).first().click();
  await fab(p).click();
  await fabItems(p).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' });
  const disabled = (await d.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')) === 'true';
  await p.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });
  return disabled;
}

async function navigation() {
  await section('sidebar', async () => {
    const p = await page();
    const link = p.locator('.sidebar-foot').getByRole('link', { name: 'Settings' });
    await link.click();
    await expect('1280: the sidebar button opens Settings', async () => path(p) === '/settings' && (await title(p)) === 'Settings');
    await equals('1280: the link is marked current', () => link.getAttribute('aria-current'), 'page');
    await p.goBack();
    await expect('1280: Back returns to the collection', () => path(p) === '/');
    await link.focus();
    await p.keyboard.press('Enter');
    await expect('1280: Enter on the link opens Settings', () => path(p) === '/settings');
  });
  for (const w of [320, 390]) await section(`More ${w}`, async () => {
    const p = await page({ w, h: 844 });
    const more = p.locator('.topbar').getByRole('button', { name: /more/i });
    const panel = p.locator('#more-panel');
    const link = panel.getByRole('link', { name: 'Settings' });
    await more.focus();
    await p.keyboard.press('Enter');
    await expect(`${w}: More focuses Settings, its first entry`, () => isFocused(link));
    await p.keyboard.press('Escape');
    await expect(`${w}: Esc closes More, focus back`, async () => (await panel.count()) === 0 && (await isFocused(more)));
    await p.keyboard.press('Enter');
    await link.waitFor();
    await p.keyboard.press('Enter');
    await expect(`${w}: More > Settings opens the page and closes the panel`, async () => path(p) === '/settings' && (await panel.count()) === 0);
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect(`${w}: the last link is not covered at the end of the page`, () => p.getByRole('link', { name: /^IGDB\.com/ }).evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }));
  });
}

async function appearance() {
  for (const w of [390, 1280]) await section(`appearance ${w}`, async () => {
    const p = await page({ w, h: 844, url: '/settings', theme: 'light', motion: 'full' });
    const reload = () => p.reload({ waitUntil: 'networkidle' });
    const light = await cardColor(p);
    await pick(p, 'Theme', 'Dark');
    await equals(`${w}: Dark applies at once`, () => root(p, 'data-theme'), 'dark');
    const dark = await cardColor(p);
    record(`${w}: Dark changes the colours`, light !== dark, [light, dark]);
    await pick(p, 'Animations', 'Off');
    await equals(`${w}: Off applies at once`, () => root(p, 'data-motion'), 'off');
    await reload();
    await equals(`${w}: Dark and Off survive a reload`, async () => [await root(p, 'data-theme'), await root(p, 'data-motion'), await radio(p, 'Theme', 'Dark').isChecked(), await radio(p, 'Animations', 'Off').isChecked()], ['dark', 'off', true, true]);
    for (const [name, attr] of [['Reduced', 'reduced'], ['Full', null]]) {
      await pick(p, 'Animations', name);
      await reload();
      await equals(`${w}: ${name} survives a reload`, async () => [await root(p, 'data-motion'), await radio(p, 'Animations', name).isChecked()], [attr, true]);
    }
    await pick(p, 'Theme', 'Light');
    await p.emulateMedia({ colorScheme: 'dark' });
    await equals(`${w}: Light wins over a dark device`, () => cardColor(p), light);
    await pick(p, 'Theme', 'System');
    await equals(`${w}: System follows a dark device`, () => cardColor(p), dark);
    await p.emulateMedia({ colorScheme: 'light' });
    await equals(`${w}: System follows a light device`, () => cardColor(p), light);
    await radio(p, 'Theme', 'System').focus();
    await p.keyboard.press('ArrowRight');
    await equals(`${w}: arrow key selects Light`, async () => [await radio(p, 'Theme', 'Light').isChecked(), await root(p, 'data-theme')], [true, 'light']);
    await p.keyboard.press('Tab');
    await expect(`${w}: Tab moves to the Animations group`, () => isFocused(radio(p, 'Animations', 'Full')));
    await p.keyboard.press('ArrowLeft');
    await equals(`${w}: arrow wraps to Off`, () => root(p, 'data-motion'), 'off');
  });
  await section('two tabs', async () => {
    const a = await page({ url: '/settings' });
    const b = await a.context().newPage();
    await go(b, `${APP}/settings`);
    await pick(a, 'Theme', 'Dark');
    await equals('the theme follows in a second tab', () => root(b, 'data-theme'), 'dark');
  });
  for (const w of [320, 390, 761, 1280]) for (const theme of ['light', 'dark']) await section(`layout ${w} ${theme}`, async () => {
    const p = await page({ w, h: 844, url: '/settings', theme });
    await equals(`${w} ${theme}: no sideways scroll`, () => fits(p), true);
    await field(p).fill(BAD);
    await p.getByRole('button', { name: 'Show key' }).click();
    await save(p).click();
    await expect(`${w} ${theme}: refused key message`, () => error(p), (v) => v === 'RAWG rejected this key');
    await equals(`${w} ${theme}: no sideways scroll with the error and a shown key`, () => fits(p), true);
  });
}

async function keyCycle() {
  for (const [base, w, initial, initialSource] of [[OFF, 390, NONE, 'none'], [APP, 1280, FROM_ENV, 'env']]) await section(`key ${w}`, async () => {
    await forget();
    const p = await page({ base, w, h: 844, url: '/settings' });
    await expect(`${w}: initial status`, () => status(p), (v) => v === initial);
    await equals(`${w}: no remove button without a saved key`, () => removeButton(p).count(), 0);
    await equals(`${w}: the field hides what is typed`, () => field(p).getAttribute('type'), 'password');
    await save(p).click();
    await expect(`${w}: empty field asks for a key and takes focus`, async () => (await error(p)) === 'Paste a key first.' && (await isFocused(field(p))));
    for (const [key, label, message] of [['short', 'malformed', 'That does not look like a RAWG API key'], [BAD, 'refused', 'RAWG rejected this key'], [DOWN, 'unreachable', 'RAWG is unreachable']]) {
      await field(p).fill(key);
      await save(p).click();
      await expect(`${w}: ${label} key: message`, () => error(p), (v) => v === message);
      await equals(`${w}: ${label} key: field invalid, keeps focus and value`, async () => [await field(p).getAttribute('aria-invalid'), await isFocused(field(p)), await field(p).inputValue()], ['true', true, key]);
      await equals(`${w}: ${label} key: status unchanged`, () => status(p), initial);
      await equals(`${w}: ${label} key: nothing saved`, source(base), initialSource);
      await field(p).fill('');
      await equals(`${w}: ${label} key: typing clears the error`, () => error(p), '');
    }
    await p.getByRole('button', { name: 'Show key' }).click();
    await equals(`${w}: Show key reveals`, () => field(p).getAttribute('type'), 'text');
    await field(p).fill(GOOD);
    await field(p).press('Enter');
    await expect(`${w}: Enter saves the key`, () => status(p), (v) => v === savedText(GOOD));
    await equals(`${w}: field emptied and hidden again`, async () => [await field(p).inputValue(), await field(p).getAttribute('type')], ['', 'password']);
    await equals(`${w}: the key is not in the address, storage, cookies or page text`, () => leaks(p, GOOD), 0);
    await expect(`${w}: a toast confirms`, () => p.getByText('RAWG key saved').first().isVisible());
    await equals(`${w}: no sideways scroll once saved`, () => fits(p), true);
    await equals(`${w}: Search RAWG is usable after saving, without a reload`, () => searchTabDisabled(p), false);
    await go(p, `${base}/settings`);
    await expect(`${w}: still saved after a reload`, () => status(p), (v) => v === savedText(GOOD));

    await removeButton(p).click();
    const box = p.getByRole('alertdialog');
    await expect(`${w}: removal asks first, focus on Cancel`, () => isFocused(box.getByRole('button', { name: 'Cancel' })));
    await equals(`${w}: no sideways scroll with the question`, () => fits(p), true);
    await p.keyboard.press('Escape');
    await expect(`${w}: Esc cancels, focus on Remove saved key`, async () => (await box.count()) === 0 && (await isFocused(removeButton(p))));
    await equals(`${w}: still saved after cancelling`, source(base), 'saved');
    await p.route('**/api/settings/rawg', (r) => (r.request().method() === 'DELETE' ? r.abort() : r.continue()));
    await removeButton(p).click();
    await box.getByRole('button', { name: 'Remove key' }).click();
    await expect(`${w}: server down on removal: the question shows an error`, () => box.getByRole('alert').count(), (n) => n > 0);
    await p.unrouteAll();
    await box.getByRole('button', { name: 'Remove key' }).click();
    await expect(`${w}: removed: back to the initial status`, () => status(p), (v) => v === initial);
    await expect(`${w}: removed: focus on the card heading`, () => isFocused(p.locator('#set-rawg')));
    await equals(`${w}: removed: no remove button`, () => removeButton(p).count(), 0);
    await equals(`${w}: removed: Search RAWG ${initialSource === 'env' ? 'stays on' : 'is off'}, without a reload`, () => searchTabDisabled(p), initialSource === 'none');
  });
}

async function failures() {
  await section('reading the status', async () => {
    await forget();
    const p = await page({ base: OFF });
    let mode = 'slow';
    await p.route('**/api/settings/rawg', async (r) => {
      if (mode === 'slow') { await sleep(1500); return r.continue(); }
      if (mode === '500') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"QA boom"}' });
      if (mode === 'down') return r.abort();
      return r.continue();
    });
    await p.goto(`${OFF}/settings`, { waitUntil: 'domcontentloaded' });
    await expect('slow answer: loading text', () => status(p), (v) => v === 'Reading the key status…', 1400);
    await expect('slow answer: then the status', () => status(p), (v) => v === NONE);
    mode = '500';
    await go(p, `${OFF}/settings`);
    await expect('error 500: status unknown, with the reason', async () => (await status(p)) === 'Key status unknown.' && (await p.locator('.set-load-error').textContent()).includes('QA boom'));
    await pick(p, 'Theme', 'Dark');
    await equals('error 500: the theme still applies and the page fits', async () => [await root(p, 'data-theme'), await fits(p)], ['dark', true]);
    mode = 'ok';
    await p.getByRole('button', { name: 'Try again' }).click();
    await expect('error 500: Try again recovers', () => status(p), (v) => v === NONE);
    mode = 'down';
    await go(p, `${OFF}/settings`);
    const banner = rawg(p).getByRole('alert').filter({ hasText: 'reach the server' });
    await expect('server down: banner on the card', () => banner.isVisible());
    mode = 'ok';
    await banner.getByRole('button', { name: 'Retry' }).click();
    await expect('server down: Retry recovers', () => status(p), (v) => v === NONE);
  });
  await section('saving', async () => {
    await forget();
    const p = await page({ base: OFF, url: '/settings', w: 390 });
    await p.route('**/api/settings/rawg', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
    await field(p).fill(GOOD);
    await save(p).click();
    await expect('server down on save: error, button usable again', async () => (await error(p)) !== '' && (await save(p).textContent()) === 'Save key');
    await equals('server down on save: the key is kept for a retry', () => field(p).inputValue(), GOOD);
    await p.unrouteAll();
    await p.route('**/api/settings/rawg', (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>bad gateway</h1>' }) : r.continue()));
    await save(p).click();
    await expect('502 HTML page on save: readable message', () => error(p), (v) => v === 'Request failed (502)');
    await p.unrouteAll();
    let puts = 0;
    p.on('request', (r) => { if (r.method() === 'PUT') puts += 1; });
    await field(p).fill(SLOW);
    await save(p).click();
    await expect('slow save: shows it is checking', async () => (await save(p).textContent()) === 'Checking…' && (await save(p).getAttribute('aria-disabled')) === 'true' && (await field(p).getAttribute('readonly')) !== null, (v) => v === true, 2000);
    await save(p).click({ force: true });
    await field(p).press('Enter');
    await expect('slow save: ends saved', () => status(p), (v) => v === savedText(SLOW), 8000);
    record('slow save: a second submit sends nothing', puts === 1, `${puts} PUT requests`);
  });
  await section('leaving while saving', async () => {
    await forget();
    const p = await page({ base: OFF, url: '/settings' });
    await field(p).fill(SLOW);
    await save(p).click();
    await p.locator('a[href="/"]').filter({ visible: true }).first().click();
    await expect('left during the save: the key is saved', source(OFF), (v) => v === 'saved', 8000);
    await fab(p).click();
    await fabItems(p).first().click();
    await expect('left during the save: Search RAWG usable without a reload', async () => (await p.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')) !== 'true');
  });
  await section('too many saves', async () => {
    const p = await page({ base: OFF, url: '/settings' });
    const answers = [];
    for (let i = 0; i < 11; i++) {
      await field(p).fill('short');
      const response = p.waitForResponse((r) => r.request().method() === 'PUT');
      await save(p).click();
      answers.push((await response).status());
      await save(p).filter({ hasText: 'Save key' }).waitFor();
    }
    record('ten saves are answered 400, the eleventh 429', answers.slice(0, 10).every((s) => s === 400) && answers[10] === 429, answers.join());
    await expect('429: a message is shown', () => error(p), (v) => v !== '' && v !== 'That does not look like a RAWG API key');
  });
}

async function login() {
  await section('login', async () => {
    const p = await page({ base: AUTH, url: '/settings', w: 390 });
    await equals('APP_PASSWORD: /settings shows the login only', async () => [await p.locator('input[type=password]').count(), await field(p).count()], [1, 0]);
    await p.locator('input[type=password]').fill(PASSWORD);
    await p.keyboard.press('Enter');
    await expect('after login: back on Settings', () => field(p).isVisible());
    await expect('after login: key status', () => status(p), (v) => v === NONE);
    await p.context().clearCookies();
    await field(p).fill(GOOD);
    await save(p).click();
    await expect('session lost on save: login screen', async () => (await p.locator('#rawg-key').count()) === 0 && (await p.locator('input[type=password]').count()) === 1);
    await equals('session lost: the key is nowhere', () => leaks(p, GOOD), 0);
  });
}

export default async function settings() {
  await reset(APP);
  await reset(OFF);
  try {
    await forget();
    await navigation();
    await appearance();
    await keyCycle();
    await failures();
    await login();
  } finally {
    await forget(); // other suites expect qa-off without a key
  }
}
