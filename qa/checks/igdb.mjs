// IGDB images (ROM-161, ADR-19): credentials in Settings, hidden without them, cover and logo pickers,
// console logos in both themes, batch fill, and covers kept by a metadata refresh.
// Every credential is fake; the fake Twitch and IGDB (fake-upstreams.mjs) choose their answer by name.
import { APP, AUTH, OFF, PNG, add, api, equals, expect, go, isFocused, overflow, page, record, reset, section, sleep } from '../lib.mjs';

const ID = 'fakeqaclientid0000good1234';
const SECRET = 'fakeqaclientsecretNeverShown99';
const NONE = 'Not configured. IGDB images are off: covers come from RAWG or your uploads, consoles keep their generated tiles.';
const SAVED = `Saved in the app, Client ID ends with ${ID.slice(-4)}.`;

const card = (p) => p.locator('section[aria-labelledby=set-igdb]');
const batchCard = (p) => p.locator('section[aria-labelledby=set-fill]');
const status = (p) => card(p).locator('.set-status').textContent();
const idField = (p) => p.locator('#igdb-id');
const secretField = (p) => p.locator('#igdb-secret');
const save = (p) => card(p).locator('.set-form button[type=submit]');
const removeButton = (p) => card(p).getByRole('button', { name: 'Remove saved credentials' });
const fill = async (p, id, secret) => { await idField(p).fill(id); await secretField(p).fill(secret); };
const configure = async (base = APP) => {
  const r = await api(base, '/api/settings/igdb', { method: 'PUT', body: { clientId: ID, clientSecret: SECRET } });
  if (r.status !== 200) throw new Error(`could not save the fake IGDB credentials: ${r.status} ${JSON.stringify(r.data)}`);
};
const forget = async () => { for (const base of [APP, OFF]) await api(base, '/api/settings/igdb', { method: 'DELETE' }); };
const enabled = async (base) => (await api(base, '/api/health')).data.igdbEnabled;
const game = async (id, base = APP) => (await api(base, `/api/games/${id}`)).data;
const consoleItem = async (id) => (await api(APP, `/api/consoles/${id}`)).data;
const addConsole = async (platform, base = APP, status = 'owned') => (await api(base, '/api/consoles', { method: 'POST', body: { platform, status } })).data;
const pickCover = (id, imageId, extra = {}) => api(APP, `/api/games/${id}/igdb-cover`, { method: 'POST', body: { imageId, ...extra } });
const coverForm = () => { const f = new FormData(); f.append('file', new Blob([PNG], { type: 'image/png' }), 'c.png'); return f; };
const upload = (id) => api(APP, `/api/games/${id}/cover`, { method: 'POST', form: coverForm() });
const anyIgdbAction = (p) => p.getByRole('button', { name: /choose (cover|logo)|find missing images/i }).count();
/** Every <img> under `loc` has really decoded. */
const decoded = (loc) => loc.locator('img').evaluateAll((all) => all.length > 0 && all.every((i) => i.complete && i.naturalWidth > 0));

/** Bytes of a stored file, as the browser of a logged-in user would get them. */
async function file(url) {
  const res = await fetch(APP + url);
  return { status: res.status, type: res.headers.get('content-type'), bytes: Buffer.from(await res.arrayBuffer()) };
}

async function settingsCard() {
  for (const [base, w] of [[OFF, 390], [APP, 1280]]) await section(`credentials ${w}`, async () => {
    await forget();
    const p = await page({ base, w, h: 844, url: '/settings' });
    const bodies = [];
    p.on('response', (r) => { if (r.url().includes('/api/')) bodies.push(r.text().catch(() => '')); });
    await expect(`${w}: initial status`, () => status(p), (v) => v === NONE);
    await equals(`${w}: no remove button, no batch block without credentials`, async () => [await removeButton(p).count(), await batchCard(p).getByText('Fill missing images').count()], [0, 0]);
    await equals(`${w}: the secret field hides what is typed`, () => secretField(p).getAttribute('type'), 'password');
    await save(p).click();
    await expect(`${w}: empty form asks for both and focuses the Client ID`, async () => (await p.locator('#igdb-id-error').textContent()).includes('Paste the Client ID') && (await p.locator('#igdb-secret-error').textContent()).includes('Paste the Client Secret') && (await isFocused(idField(p))));
    await fill(p, ID, 'short');
    await save(p).click();
    await expect(`${w}: malformed secret: message on that field only`, async () => (await p.locator('#igdb-secret-error').textContent()).includes('does not look like') && (await p.locator('#igdb-id-error').count()) === 0);
    for (const [label, secret, title] of [['refused', 'fakeqasecretrejected000000', 'Twitch rejected this Client ID and Secret.'], ['unreachable', 'fakeqasecretunreachable000', 'Can’t reach Twitch to check them.']]) {
      await fill(p, ID, secret);
      await save(p).click();
      await expect(`${w}: ${label} pair: message`, () => card(p).locator('.ig-formerr b').textContent(), (v) => v === title);
      await equals(`${w}: ${label} pair: message does not repeat the secret`, async () => (await card(p).locator('.ig-formerr').textContent()).includes(secret), false);
      await equals(`${w}: ${label} pair: nothing saved`, async () => [await status(p), (await api(base, '/api/settings/igdb')).data.source, await enabled(base)], [NONE, 'none', false]);
    }
    await fill(p, ID, SECRET);
    await card(p).getByRole('button', { name: 'Show secret' }).click();
    await equals(`${w}: Show secret reveals`, () => secretField(p).getAttribute('type'), 'text');
    await secretField(p).press('Enter');
    await expect(`${w}: Enter saves, status with the Client ID hint`, () => status(p), (v) => v === SAVED);
    await equals(`${w}: fields emptied, secret hidden again`, async () => [await idField(p).inputValue(), await secretField(p).inputValue(), await secretField(p).getAttribute('type')], ['', '', 'password']);
    const leaks = () => p.evaluate((s) => [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie, document.documentElement.outerHTML, ...[...document.querySelectorAll('input')].map((i) => i.value)].filter((t) => t.includes(s)).length, SECRET);
    await equals(`${w}: the secret is nowhere on the page, address, storage or cookies`, leaks, 0);
    await expect(`${w}: batch block appears without a reload`, () => batchCard(p).getByText('Fill missing images').isVisible());
    await equals(`${w}: health says IGDB is on`, () => enabled(base), true);
    await equals(`${w}: no sideways scroll once saved`, async () => (await overflow(p)) <= 0, true);
    await go(p, `${base}/settings`);
    await expect(`${w}: still saved after a reload`, () => status(p), (v) => v === SAVED);
    await equals(`${w}: nor after the reload`, leaks, 0);
    for (const path of ['/api/settings/igdb', '/api/health', '/api/games', '/api/consoles']) {
      await equals(`${w}: GET ${path} has no secret`, async () => JSON.stringify((await api(base, path)).data).includes(SECRET), false);
    }
    await equals(`${w}: the credentials file is not served`, async () => JSON.stringify((await api(base, '/covers/..%2Figdb-credentials')).data).includes(SECRET), false);
    await equals(`${w}: status answer is only configured, source and hint`, async () => Object.keys((await api(base, '/api/settings/igdb')).data).sort(), ['configured', 'hint', 'source']);

    await removeButton(p).click();
    const box = p.getByRole('alertdialog');
    await expect(`${w}: removal asks first, focus on Cancel`, () => isFocused(box.getByRole('button', { name: 'Cancel' })));
    await p.keyboard.press('Escape');
    await expect(`${w}: Esc keeps the credentials`, async () => (await box.count()) === 0 && (await enabled(base)) === true);
    await removeButton(p).click();
    await box.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(`${w}: removed: not configured again`, () => status(p), (v) => v === NONE);
    await expect(`${w}: removed: focus on the card heading, batch block gone`, async () => (await isFocused(p.locator('#set-igdb'))) && (await batchCard(p).getByText('Fill missing images').count()) === 0);
    await equals(`${w}: removed: health says IGDB is off`, () => enabled(base), false);
    await equals(`${w}: no API answer the page received holds the secret`, async () => { const all = await Promise.all(bodies); return [all.length > 5, all.filter((b) => b.includes(SECRET)).length]; }, [true, 0]);
  });
  await section('behind the login', async () => {
    await equals('APP_PASSWORD: saving without a session answers 401', async () => (await api(AUTH, '/api/settings/igdb', { method: 'PUT', body: { clientId: ID, clientSecret: SECRET } })).status, 401);
    await equals('APP_PASSWORD: IGDB search without a session answers 401', async () => (await api(AUTH, '/api/igdb/games?q=zelda')).status, 401);
  });
}

async function hidden() {
  await section('hidden without credentials', async () => {
    await forget();
    await reset(OFF);
    const g = await add(OFF, { title: 'Fake Hidden', platform: 'Switch', status: 'owned' });
    const c = await addConsole('Switch', OFF);
    for (const [path, method] of [['/api/igdb/games?q=zelda', 'GET'], ['/api/igdb/platform-logos?platform=Switch', 'GET'], [`/api/games/${g.id}/igdb-suggestion`, 'GET'], [`/api/consoles/${c.id}/igdb-suggestion`, 'GET'], [`/api/games/${g.id}/igdb-cover`, 'POST'], [`/api/consoles/${c.id}/igdb-logo`, 'POST']]) {
      await equals(`not configured: ${method} ${path} answers 503`, async () => (await api(OFF, path, { method, body: method === 'POST' ? { imageId: 'cofake' } : undefined })).status, 503);
    }
    const p = await page({ base: OFF, url: `/?game=${g.id}` });
    await p.getByRole('button', { name: /^edit/i }).first().waitFor();
    await equals('not configured: no IGDB action on the game sheet', () => anyIgdbAction(p), 0);
    await go(p, `${OFF}/consoles?console=${c.id}`);
    await p.locator('.cdetail').waitFor();
    await equals('not configured: no IGDB action on the console sheet', () => anyIgdbAction(p), 0);
    await go(p, `${OFF}/settings`);
    await card(p).waitFor();
    await equals('not configured: no batch action in Settings', () => anyIgdbAction(p), 0);
    // Saving in the app switches the actions on without a reload (in-app navigation only).
    await fill(p, ID, SECRET);
    await save(p).click();
    await expect('saved: batch action appears', () => batchCard(p).getByRole('button', { name: 'Find missing images…' }).isVisible());
    await p.locator('a[href="/"]').filter({ visible: true }).first().click();
    await p.locator('.shelf-grid a.card-link, table.games .title-cell a').first().click();
    await expect('saved: the game sheet offers Choose cover, without a reload', () => anyIgdbAction(p), (n) => n > 0);
    await forget();
    await reset(OFF);
  });
}

async function coverPicker() {
  await section('cover picker', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Sure Quest', platform: 'Switch', status: 'owned', rating: 8, notes: 'fake note' });
    const p = await page({ url: `/?game=${g.id}` });
    const open = p.locator('.game-poster').getByRole('button', { name: /choose cover/i });
    await open.click();
    const d = p.getByRole('dialog', { name: 'Choose cover (IGDB)' });
    await expect('dialog is prefilled with title and platform, search field focused', async () => [await d.getByLabel('Title').inputValue(), await d.getByLabel('Platform').inputValue(), await isFocused(d.getByLabel('Title'))], (v) => v.join() === 'Sure Quest,Switch,true');
    const options = d.getByRole('radiogroup', { name: 'Covers from IGDB' }).getByRole('radio');
    await equals('two candidates are listed', async () => { await options.first().waitFor(); return options.count(); }, 2);
    await expect('previews load', () => decoded(d.locator('.ig-grid')));
    await equals('"Use this cover" is disabled before a choice', () => d.getByRole('button', { name: 'Use this cover' }).getAttribute('aria-disabled'), 'true');
    await p.keyboard.press('Escape');
    await expect('Esc closes, focus back, nothing saved', async () => (await d.count()) === 0 && (await isFocused(open)) && (await game(g.id)).coverUrl === null);
    await open.click();
    await d.locator('.ig-opt').first().click();
    await d.getByRole('button', { name: 'Use this cover' }).click();
    await expect('the pick is saved as an IGDB cover', async () => (await game(g.id)).coverSource, (v) => v === 'igdb');
    const saved = await game(g.id);
    await equals('only the cover changed', async () => [saved.title, saved.platform, saved.status, saved.rating, saved.notes], ['Sure Quest', 'Switch', 'owned', 8, 'fake note']);
    await equals('the cover is a local .jpg, served as JPEG', async () => { const f = await file(saved.coverUrl); return [/^\/covers\/.+\.jpg$/.test(saved.coverUrl), f.status, f.type]; }, [true, 200, 'image/jpeg']);
    await p.locator('.game-technical summary').click();
    await expect('the sheet shows it and says it comes from IGDB', async () => (await p.locator('.game-poster img.shelf-cover').first().getAttribute('src')) === saved.coverUrl && (await p.getByText('From IGDB · kept when you refresh metadata').isVisible()));
    await go(p, APP);
    await expect('the collection card shows it', () => p.locator('.shelf-grid img').first().getAttribute('src'), (v) => v === saved.coverUrl);
  });
  await section('replacing an upload', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Sure Upload', platform: 'Switch', status: 'owned' });
    const up = (await upload(g.id)).data;
    const p = await page({ url: `/?game=${g.id}`, w: 390, h: 844 });
    await p.locator('.game-poster').getByRole('button', { name: /choose cover/i }).click();
    await p.locator('.ig-opt').first().click();
    await equals('390: no sideways scroll in the cover picker', async () => (await overflow(p)) <= 0, true);
    await p.getByRole('button', { name: 'Use this cover' }).click();
    const ask = p.getByRole('dialog', { name: 'Replace your uploaded cover?' });
    await expect('an uploaded cover asks before it is replaced, focus on Cancel', () => isFocused(ask.getByRole('button', { name: 'Cancel' })));
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect('Cancel keeps the upload', async () => (await ask.count()) === 0 && (await game(g.id)).coverUrl === up.coverUrl);
    await equals('onlyIfEmpty never replaces an upload (409)', async () => [(await pickCover(g.id, 'cofake', { onlyIfEmpty: true })).status, (await game(g.id)).coverUrl], [409, up.coverUrl]);
    await p.locator('.game-poster').getByRole('button', { name: /choose cover/i }).click();
    await p.locator('.ig-opt').first().click();
    await p.getByRole('button', { name: 'Use this cover' }).click();
    await ask.getByRole('button', { name: 'Replace cover' }).click();
    await expect('Replace cover replaces it', async () => (await game(g.id)).coverSource, (v) => v === 'igdb');
    await equals('the uploaded file is deleted', async () => (await file(up.coverUrl)).status, 404);
  });
  await section('pick failures', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Brokenimg Game', platform: 'Switch', status: 'owned' });
    const p = await page({ url: `/?game=${g.id}` });
    await p.locator('.game-poster').getByRole('button', { name: /choose cover/i }).click();
    const d = p.getByRole('dialog', { name: 'Choose cover (IGDB)' });
    await d.locator('.ig-opt').first().click();
    await d.getByRole('button', { name: 'Use this cover' }).click();
    await expect('a failed download keeps the dialog open with a message', () => d.getByRole('alert').textContent(), (v) => v.includes('could not be downloaded'));
    await equals('nothing changed', async () => (await game(g.id)).coverUrl, null);
    await d.getByLabel('Title').fill('nomatch here');
    await d.getByLabel('Title').press('Enter');
    await expect('no result: empty state', () => d.getByRole('heading', { name: /no cover found/i }).isVisible());
    await d.getByLabel('Title').fill('igdbdown now');
    await d.getByLabel('Title').press('Enter');
    await expect('IGDB error: message with Try again', () => d.getByRole('button', { name: 'Try again' }).isVisible(), (v) => v === true, 8000);
    await equals('a URL is not accepted as an image id', async () => (await pickCover(g.id, 'https://example.invalid/x.jpg')).status, 400);
  });
  await section('refresh metadata', async () => {
    await reset(APP);
    const g = (await api(APP, '/api/games', { method: 'POST', body: { title: 'Sure Linked', platform: 'Switch', status: 'owned', rawgId: 103 } })).data;
    const picked = (await pickCover(g.id, 'cosurelinkeda')).data;
    record('pick replaces a RAWG cover', g.coverSource === 'rawg' && picked.coverSource === 'igdb' && picked.coverUrl !== g.coverUrl, [g.coverSource, picked.coverSource]);
    const r = await api(APP, `/api/games/${g.id}/refresh-metadata`, { method: 'POST' });
    record('Refresh metadata keeps the IGDB cover (API)', r.status === 200 && r.data.coverSource === 'igdb' && r.data.coverUrl === picked.coverUrl, r.data);
    const p = await page({ url: `/?game=${g.id}` });
    const done = p.waitForResponse((x) => x.url().endsWith('/refresh-metadata'));
    await p.getByRole('button', { name: 'Manage game' }).click();
    await p.getByRole('menuitem', { name: 'Refresh metadata' }).click();
    await equals('Refresh metadata button answers 200', async () => (await done).status(), 200);
    await expect('the sheet still shows the IGDB cover', () => p.locator('.game-poster img.shelf-cover').first().getAttribute('src'), (v) => v === picked.coverUrl);
    const link = await api(APP, `/api/games/${g.id}/rawg-link`, { method: 'POST', body: { rawgId: 104 } });
    record('Fix RAWG link keeps the IGDB cover', link.status === 200 && link.data.coverUrl === picked.coverUrl && link.data.coverSource === 'igdb', link);
    await equals('the file is still served', async () => (await file(picked.coverUrl)).status, 200);
  });
}

async function logos() {
  await section('console logo', async () => {
    await reset(APP);
    const c = await addConsole('Switch');
    const p = await page({ url: `/consoles?console=${c.id}` });
    const open = p.getByRole('button', { name: 'Choose logo (IGDB)' });
    await open.click();
    const d = p.getByRole('dialog', { name: 'Choose logo (IGDB)' });
    const options = d.getByRole('radiogroup', { name: 'Logos from IGDB' }).getByRole('radio');
    await expect('platform logo and version listed, focus on the first', async () => (await options.count()) === 2 && (await isFocused(options.first())));
    await d.getByRole('group', { name: 'Preview background' }).getByRole('button', { name: 'Dark' }).click();
    await equals('preview background switches to dark', () => d.locator('.cplate.preview.dark').count(), 2);
    await d.locator('.ig-opt').first().click();
    await d.getByRole('button', { name: 'Use this logo' }).click();
    await expect('the pick is saved as an IGDB logo', async () => (await consoleItem(c.id)).imageSource, (v) => v === 'igdb');
    const url = (await consoleItem(c.id)).imageUrl;
    await equals('stored as a local .png, served as PNG', async () => { const f = await file(url); return [url.endsWith('.png'), f.status, f.type, f.bytes[25]]; }, [true, 200, 'image/png', 6]); // byte 25: PNG colour type, 6 = with alpha
    await expect('the sheet shows the logo', () => p.locator(`.console-brand .cplate image[href="${url}"]`).count(), (n) => n === 1);
    for (const theme of ['light', 'dark']) for (const w of [390, 1280]) {
      const q = await page({ url: `/consoles?console=${c.id}`, theme, w, h: 844 });
      const plate = q.locator('.console-brand .cplate');
      await q.locator('.console-hero img.console-photo-img').waitFor();
      const image = plate.locator(`image[href="${url}"]`);
      await expect(`sheet ${w} ${theme}: logo shown, cropped to its ink on the light plate`, async () => {
        const box = await image.boundingBox();
        const view = await plate.locator('svg').getAttribute('viewBox');
        return box !== null && box.width > 0 && Number(view.split(' ')[2]) < 140 && (await plate.getAttribute('class')).split(' ').includes('light');
      });
      await equals(`sheet ${w} ${theme}: plate colour does not depend on the theme`, () => plate.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(238, 240, 243)');
      await equals(`sheet ${w} ${theme}: no sideways scroll`, async () => (await overflow(q)) <= 0, true);
      await q.context().close();
    }
    // A white logo gets the dark plate.
    await api(APP, `/api/consoles/${c.id}/igdb-logo`, { method: 'POST', body: { imageId: 'logowhite130' } });
    await equals('a new pick deletes the previous file', async () => (await file(url)).status, 404);
    for (const theme of ['light', 'dark']) {
      const q = await page({ url: `/consoles?console=${c.id}`, theme });
      await expect(`sheet ${theme}: a white logo sits on the dark plate`, async () => (await q.locator('.console-brand .cplate.dark image').count()) === 1);
      await q.context().close();
    }
    const white = (await consoleItem(c.id)).imageUrl;
    await go(p, `${APP}/consoles?console=${c.id}`);
    await p.getByRole('button', { name: 'Remove logo' }).click();
    await expect('Remove logo: keeps the console photo, focus on Choose logo', async () => (await consoleItem(c.id)).imageUrl === null && (await p.locator('.console-brand .cplate').count()) === 0 && (await isFocused(open)));
    await equals('Remove logo deletes the file', async () => (await file(white)).status, 404);
    const again = (await api(APP, `/api/consoles/${c.id}/igdb-logo`, { method: 'POST', body: { imageId: 'logodark130' } })).data;
    await forget();
    await go(p, `${APP}/consoles?console=${c.id}`);
    await expect('credentials removed: the logo stays, only Remove logo is offered', async () => (await p.locator('.console-brand .cplate').count()) === 1 && (await anyIgdbAction(p)) === 0 && (await p.getByRole('button', { name: 'Remove logo' }).isVisible()));
    await configure();
    await api(APP, `/api/consoles/${c.id}`, { method: 'DELETE' });
    await equals('deleting the console deletes its logo file', async () => (await file(again.imageUrl)).status, 404);
  });
}

async function batch() {
  await section('uncertain: other platform', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Elsewhere Quest', platform: 'Switch', status: 'owned' });
    const r = (await api(APP, `/api/games/${g.id}/igdb-suggestion`)).data;
    record('a match found only on another platform is not confident', r.confident === false && r.candidates.length === 1, r);
  });
  await section('batch fill', async () => {
    await reset(APP);
    const make = (title) => add(APP, { title, platform: 'Switch', status: 'owned' });
    const g = {};
    for (const [key, title] of [['sure', 'Sure Quest'], ['twin', 'Twin Racer'], ['none', 'Nomatch Land'], ['down', 'Igdbdown Saga'], ['flaky', 'Flaky Tales'], ['broken', 'Brokenimg Hero'], ['race', 'Sure Race'], ['uploaded', 'Sure Uploaded'], ['covered', 'Sure Covered'], ['last', 'Zzz Sure Last']]) g[key] = await make(title);
    const uploaded = (await upload(g.uploaded.id)).data;
    const covered = (await pickCover(g.covered.id, 'cocovered')).data;
    const sw = await addConsole('Switch');
    const other = await addConsole('Emulation');
    const withLogo = await addConsole('PS5');
    const logo = (await api(APP, `/api/consoles/${withLogo.id}/igdb-logo`, { method: 'POST', body: { imageId: 'logodark167' } })).data;

    const p = await page({ url: '/settings' });
    const picks = [];
    p.on('request', (r) => { if (/\/igdb-(cover|logo)$/.test(r.url())) picks.push(r.postDataJSON()); });
    await expect('counts: only items without an image', () => batchCard(p).locator('.ig-counts li').allTextContents(), (v) => v.map((s) => s.trim()).join('|') === '8 games without a cover|2 consoles without a logo');
    await batchCard(p).getByRole('button', { name: 'Find missing images…' }).click();
    const d = p.getByRole('dialog', { name: 'Find missing images' });
    await d.getByRole('button', { name: 'Find images for 10 items' }).click();
    const row = (name) => d.locator('.bf-row').filter({ has: p.locator('.bf-t > b', { hasText: name }) });
    const box = (name) => row(name).locator('> input[type=checkbox]');
    await expect('review: a row per item, despite failed searches', () => d.locator('.bf-row').count(), (n) => n === 10, 20000);
    await equals('items with a cover or logo are not listed', async () => [await row('Sure Uploaded').count(), await row('Sure Covered').count(), await row('PS5').count()], [0, 0, 0]);
    await equals('filters count sure / to check / no match / failed', async () => (await d.locator('.bf-filt .chip').allTextContents()).map((s) => s.replace(/\s+/g, ' ').trim()), ['All 10', 'Sure 5', 'To check 2', 'No match 1', 'Failed 2']);
    await equals('sure matches are ticked', async () => Promise.all(['Sure Quest', 'Brokenimg Hero', 'Sure Race', 'Zzz Sure Last', 'Switch'].map((n) => box(n).isChecked())), [true, true, true, true, true]);
    await equals('uncertain, unmatched and failed rows are not ticked', async () => Promise.all(['Twin Racer', 'Emulation', 'Nomatch Land', 'Igdbdown Saga', 'Flaky Tales'].map((n) => box(n).isChecked())), [false, false, false, false, false]);
    await equals('an uncertain row has no candidate chosen', () => row('Twin Racer').locator('.bf-alts input:checked').count(), 0);
    await box('Twin Racer').click();
    await expect('ticking it without a choice leads to the candidates instead', async () => !(await box('Twin Racer').isChecked()) && (await isFocused(row('Twin Racer').locator('.bf-alts input').first())));
    await expect('review previews load', () => decoded(d.locator('.bf-alts').first()));
    await equals('nothing is written before Save', async () => [picks.length, (await api(APP, '/api/games')).data.items.filter((x) => x.coverUrl).length], [0, 2]);
    await row('Flaky Tales').getByRole('button', { name: /try again/i }).click();
    await expect('Try again finds the item whose search failed once', () => box('Flaky Tales').isChecked(), (v) => v === true, 10000);

    // An image appears between Find and Save: the user uploads a cover on another device.
    const raced = (await upload(g.race.id)).data;
    await d.getByRole('button', { name: 'Save 6 images' }).click();
    const tiles = () => d.locator('.bf-tiles li').allTextContents().then((v) => v.map((s) => s.replace(/\s+/g, '')));
    await expect('summary counts: 4 saved, 1 skipped, 1 failed, 4 not changed', () => tiles().then((v) => v.join(' ')), (v) => v === '4Saved 1Skipped 1Failed 4Notchanged', 20000);
    await equals('every save asked for onlyIfEmpty', async () => [picks.length, picks.every((b) => b.onlyIfEmpty === true)], [6, true]);
    await equals('the failure did not stop the others', async () => [(await game(g.sure.id)).coverSource, (await game(g.flaky.id)).coverSource, (await game(g.last.id)).coverSource, (await consoleItem(sw.id)).imageSource], ['igdb', 'igdb', 'igdb', 'igdb']);
    await equals('the failed game has no cover', async () => (await game(g.broken.id)).coverUrl, null);
    await equals('a cover that appeared meanwhile is kept', async () => [(await game(g.race.id)).coverUrl, (await game(g.race.id)).coverSource], [raced.coverUrl, 'upload']);
    await equals('existing covers and logos are untouched', async () => [(await game(g.uploaded.id)).coverUrl, (await game(g.covered.id)).coverUrl, (await consoleItem(withLogo.id)).imageUrl], [uploaded.coverUrl, covered.coverUrl, logo.imageUrl]);
    await equals('unticked and unmatched items stay without an image', async () => [(await game(g.twin.id)).coverUrl, (await game(g.none.id)).coverUrl, (await game(g.down.id)).coverUrl, (await consoleItem(other.id)).imageUrl], [null, null, null, null]);
    await equals('the failed item is named with its reason', async () => (await d.getByRole('list', { name: 'Failed' }).textContent()).replace(/\s+/g, ' ').includes('Brokenimg HeroThe image could not be downloaded'), true);
    await d.getByRole('button', { name: 'Retry 1 failed' }).click();
    await expect('Retry runs only the failed one and fails again', async () => picks.length === 7 && (await d.getByRole('button', { name: 'Retry 1 failed' }).isVisible()));
    await d.getByRole('button', { name: 'Done' }).click();
    await expect('Done: counts updated without a reload', () => batchCard(p).locator('.ig-counts li').allTextContents(), (v) => v.map((s) => s.trim()).join('|') === '4 games without a cover|1 console without a logo');
  });
  await section('batch: pick by hand', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Twin Island', platform: 'Switch', status: 'owned' });
    const c = await addConsole('Emulation', APP, 'wishlist');
    const p = await page({ url: '/settings', w: 390, h: 844, theme: 'dark' });
    await batchCard(p).getByRole('button', { name: 'Find missing images…' }).click();
    const d = p.getByRole('dialog', { name: 'Find missing images' });
    await d.getByRole('button', { name: 'Find images for 2 items' }).click();
    await d.locator('.bf-row').nth(1).waitFor({ timeout: 15000 });
    await equals('390: nothing ticked, Save disabled', () => d.getByRole('button', { name: 'Save 0 images' }).getAttribute('aria-disabled'), 'true');
    await equals('390: no sideways scroll in the review', async () => (await overflow(p)) <= 0, true);
    await d.locator('.bf-row').first().locator('.bf-alt').nth(1).click();
    await d.locator('.bf-row').nth(1).locator('.bf-alt').first().click();
    await d.getByRole('button', { name: 'Save 2 images' }).click();
    await expect('390: both hand picks saved', async () => [(await game(g.id)).coverSource, (await consoleItem(c.id)).imageSource].join(), (v) => v === 'igdb,igdb', 15000);
    await equals('390: no sideways scroll in the summary', async () => (await overflow(p)) <= 0, true);
  });
  await section('batch: leaving', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Sure Leaver', platform: 'Switch', status: 'owned' });
    const p = await page({ url: '/settings' });
    await batchCard(p).getByRole('button', { name: 'Find missing images…' }).click();
    const d = p.getByRole('dialog', { name: 'Find missing images' });
    await d.getByRole('button', { name: 'Find images for 1 item' }).click();
    await d.locator('.bf-row').waitFor({ timeout: 15000 });
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    await sleep(500);
    await equals('closing the review saves nothing', async () => (await game(g.id)).coverUrl, null);
  });
}

export default async function igdb() {
  await reset(APP);
  await reset(OFF);
  try {
    await settingsCard();
    await hidden();
    await configure();
    await coverPicker();
    await logos();
    await batch();
  } finally {
    await forget(); // other suites expect both apps without IGDB
    await reset(APP);
  }
}
