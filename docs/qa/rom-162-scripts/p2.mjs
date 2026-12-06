// ROM-164: additions to the igdb suite (keyboard, every logo placement and theme, hidden actions, slow/failed network, UI relink).
import { APP, OFF, OUT, PNG, add, api, equals, expect, go, isFocused, overflow, page, record, reset, section, sleep, focusName } from '../lib.mjs';
const ID = 'fakeqaclientid0000good1234', SECRET = 'fakeqaclientsecretNeverShown99';
const game = async (id) => (await api(APP, `/api/games/${id}`)).data;
const cons = async (id) => (await api(APP, `/api/consoles/${id}`)).data;
const addConsole = async (platform, status = 'owned', base = APP) => (await api(base, '/api/consoles', { method: 'POST', body: { platform, status } })).data;
const configure = () => api(APP, '/api/settings/igdb', { method: 'PUT', body: { clientId: ID, clientSecret: SECRET } });
const upload = (id) => { const f = new FormData(); f.append('file', new Blob([PNG], { type: 'image/png' }), 'c.png'); return api(APP, `/api/games/${id}/cover`, { method: 'POST', form: f }); };
const igdbActions = (p) => p.getByRole('button', { name: /choose (cover|logo)|find missing images/i }).count();
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
const inside = (p) => p.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].at(-1); return !!d && d.contains(document.activeElement); });
async function trap(p, name, n = 14) {
  const out = [];
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < n; i++) { await p.keyboard.press(key); if (!(await inside(p))) out.push(`${key}#${i}:${await focusName(p)}`); }
  record(`${name}: Tab and Shift+Tab stay inside`, out.length === 0, out.slice(0, 4));
}
/** Tab until `loc` is focused: proves it is reachable by keyboard. */
async function tabTo(p, loc, name, max = 60) {
  for (let i = 0; i < max; i++) { if (await isFocused(loc).catch(() => false)) return record(`${name}: reachable with Tab`, true); await p.keyboard.press('Tab'); }
  record(`${name}: reachable with Tab`, false, `focus is on ${await focusName(p)}`); await loc.focus();
}
/** A visible focus indicator on the element or the card / label around it. */
const ring = (p) => p.evaluate(() => { let e = document.activeElement; for (let i = 0; e && i < 3; i++, e = e.parentElement) { for (const n of [e, ...(i ? [] : [e.nextElementSibling].filter(Boolean))]) { const s = getComputedStyle(n); if ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && n.matches(':focus-visible, :has(:focus-visible), :focus-visible + *'))) return true; } } return false; });
const logoRoute = async (p) => { // visible previews for screenshots
  const png = Buffer.from(await (await fetch(APP + logoUrl)).arrayBuffer());
  await p.context().route('https://images.igdb.com/**', (r) => r.fulfill({ contentType: 'image/png', body: png }));
};
let logoUrl;

export default async function p2() {
  await reset(APP); await reset(OFF);
  await configure();

  await section('keyboard: cover picker', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Twin Keys', platform: 'Switch', status: 'owned' });
    const up = (await upload(g.id)).data;
    for (const [w, theme] of [[1280, 'light'], [390, 'dark']]) {
      const p = await page({ url: `/?game=${g.id}`, w, h: 844, theme });
      const open = p.locator('.detail-actions').getByRole('button', { name: /choose cover/i });
      await tabTo(p, open, `${w} sheet "Choose cover"`);
      await p.keyboard.press('Enter');
      const d = p.getByRole('dialog', { name: 'Choose cover (IGDB)' });
      await d.locator('.ig-opt').first().waitFor();
      await expect(`${w}: focus starts in the title field`, () => isFocused(d.getByLabel('Title')));
      await trap(p, `${w} cover picker`);
      const radios = d.getByRole('radio');
      await tabTo(p, radios.first(), `${w} first cover`);
      await equals(`${w}: the focused cover shows a focus ring`, () => ring(p), true);
      await p.keyboard.press('ArrowRight');
      await expect(`${w}: arrow selects the second cover`, () => radios.nth(1).isChecked());
      await shot(p, `picker-${w}-${theme}`);
      await tabTo(p, d.getByRole('button', { name: 'Use this cover' }), `${w} "Use this cover"`);
      await p.keyboard.press('Enter');
      const ask = p.getByRole('dialog', { name: 'Replace your uploaded cover?' });
      await expect(`${w}: confirmation, focus on Cancel`, () => isFocused(ask.getByRole('button', { name: 'Cancel' })));
      await shot(p, `confirm-${w}-${theme}`);
      await equals(`${w}: confirmation has no sideways scroll`, async () => (await overflow(p)) <= 0, true);
      await trap(p, `${w} confirmation`, 6);
      await tabTo(p, ask.getByRole('button', { name: 'Back to the covers' }), `${w} back arrow`);
      await p.keyboard.press('Enter');
      await expect(`${w}: back returns to the covers with the choice kept`, async () => (await d.getByRole('radio').nth(1).isChecked()));
      await tabTo(p, d.getByRole('button', { name: 'Use this cover' }), `${w} "Use this cover" again`);
      await p.keyboard.press('Enter');
      await ask.waitFor();
      await p.keyboard.press('Escape');
      await expect(`${w}: Esc on the confirmation closes, focus back on "Choose cover", upload kept`, async () => (await p.getByRole('dialog').count()) === 0 && (await isFocused(open)) && (await game(g.id)).coverUrl === up.coverUrl);
      if (w === 390) {
        await p.keyboard.press('Enter');
        await tabTo(p, d.getByRole('radio').first(), 'replace: first cover');
        await p.keyboard.press('Space');
        await tabTo(p, d.getByRole('button', { name: 'Use this cover' }), 'replace: use');
        await p.keyboard.press('Enter');
        await tabTo(p, ask.getByRole('button', { name: 'Replace cover' }), 'replace: confirm button');
        await p.keyboard.press('Enter');
        await expect('keyboard replace saves the IGDB cover', async () => (await game(g.id)).coverSource, (v) => v === 'igdb');
        await expect('after replacing, focus is back on "Choose cover"', async () => (await p.getByRole('dialog').count()) === 0 && (await isFocused(open)), (v) => v === true, 4000);
      }
      await p.context().close();
    }
  });

  await section('keyboard: logo picker, and logo everywhere', async () => {
    await reset(APP);
    const c = await addConsole('Switch');
    const wish = await addConsole('PS5', 'wishlist');
    const g = await add(APP, { title: 'Plays Here', platform: 'Switch', status: 'owned' });
    const p = await page({ url: `/consoles?console=${c.id}` });
    const open = p.getByRole('button', { name: 'Choose logo (IGDB)' });
    await tabTo(p, open, 'console sheet "Choose logo"');
    await p.keyboard.press('Enter');
    const d = p.getByRole('dialog', { name: 'Choose logo (IGDB)' });
    await expect('logo picker: focus on the first logo', () => isFocused(d.getByRole('radio').first()));
    await equals('logo picker: the focused logo shows a focus ring', () => ring(p), true);
    await trap(p, 'logo picker');
    await tabTo(p, d.getByRole('button', { name: 'Dark', exact: true }), 'preview "Dark"');
    await p.keyboard.press('Enter');
    await expect('preview background toggles by keyboard', async () => (await d.locator('.cplate.preview.dark').count()) === 2);
    await tabTo(p, d.getByRole('radio').first(), 'logo radio');
    await p.keyboard.press('Space');
    await tabTo(p, d.getByRole('button', { name: 'Use this logo' }), '"Use this logo"');
    await p.keyboard.press('Enter');
    await expect('keyboard pick saves the logo', async () => (await cons(c.id)).imageSource, (v) => v === 'igdb');
    await expect('focus back on "Choose logo"', () => isFocused(open));
    await api(APP, `/api/consoles/${wish.id}/igdb-logo`, { method: 'POST', body: { imageId: 'logowhite167' } });
    logoUrl = (await cons(c.id)).imageUrl;
    const remove = p.getByRole('button', { name: 'Remove logo' });
    await tabTo(p, remove, '"Remove logo"');
    const places = [['cards', '/consoles', '.ccard .cplate'], ['sheet', `/consoles?console=${c.id}`, '.cdetail-side .cplate'], ['wishlist', '/wishlist', '.w-cover .cplate'], ['game sheet', `/?game=${g.id}`, '.runs-on .cplate']];
    const colours = {};
    for (const theme of ['light', 'dark']) for (const w of [390, 1280]) for (const [where, url, sel] of places) {
      const q = await page({ url, theme, w, h: 844 });
      if (where === 'wishlist') await q.getByRole('tab', { name: /Consoles/ }).click();
      const plate = q.locator(sel).first();
      await expect(`${where} ${w} ${theme}: logo drawn on a plate`, async () => { const b = await plate.locator('image, img').first().boundingBox(); return !!b && b.width > 4 && b.height > 2; });
      colours[`${where} ${w} ${theme}`] = await plate.evaluate((e) => `${e.className.includes('dark') ? 'dark' : 'light'} ${getComputedStyle(e).backgroundColor}`).catch((e) => e.message);
      await equals(`${where} ${w} ${theme}: no sideways scroll`, async () => (await overflow(q)) <= 0, true);
      await plate.scrollIntoViewIfNeeded().catch(() => {});
      if (w === 390 || where !== 'cards') await shot(q, `logo-${where.replace(' ', '-')}-${w}-${theme}`);
      if (where === 'sheet') {
        await q.getByRole('button', { name: 'Edit', exact: true }).click();
        const ed = q.getByRole('dialog', { name: 'Edit console' });
        await expect(`edit dialog ${w} ${theme}: logo in the preview`, async () => (await ed.locator('.cf-preview .cplate image, .cf-preview .cplate img').count()) === 1);
        await shot(q, `logo-edit-${w}-${theme}`);
      }
      await q.context().close();
    }
    const kinds = {};
    for (const [k, v] of Object.entries(colours)) { const place = k.split(' ').slice(0, -1).join(' '); (kinds[place] ??= new Set()).add(v); }
    record('every plate looks the same in light and dark theme', Object.values(kinds).every((s) => s.size === 1), Object.fromEntries(Object.entries(kinds).map(([k, s]) => [k, [...s]])));
    for (const theme of ['light', 'dark']) for (const w of [390, 1280]) {
      const q = await page({ url: `/consoles?console=${c.id}`, theme, w, h: 844 });
      await logoRoute(q);
      await q.getByRole('button', { name: 'Choose logo (IGDB)' }).click();
      const dd = q.getByRole('dialog', { name: 'Choose logo (IGDB)' });
      await dd.locator('.ig-opt').first().click();
      await equals(`logo picker ${w} ${theme}: no sideways scroll`, async () => (await overflow(q)) <= 0, true);
      await shot(q, `logopicker-${w}-${theme}`);
      await q.context().close();
    }
    await go(p, `${APP}/consoles?console=${c.id}`);
    await tabTo(p, remove, '"Remove logo" after reload');
    await p.keyboard.press('Enter');
    await expect('keyboard Remove logo: removed, focus on "Choose logo"', async () => (await cons(c.id)).imageUrl === null && (await isFocused(open)));
  });

  await section('keyboard: batch, slow save and Stop', async () => {
    await reset(APP);
    const gs = [];
    for (const t of ['Sure One', 'Sure Two', 'Sure Three', 'Sure Four', 'Twin Five']) gs.push(await add(APP, { title: t, platform: 'Switch', status: 'owned' }));
    await addConsole('Switch');
    const p = await page({ url: '/settings' });
    const open = p.getByRole('button', { name: 'Find missing images…' });
    await tabTo(p, open, '"Find missing images…"');
    await p.keyboard.press('Enter');
    const d = p.getByRole('dialog', { name: 'Find missing images' });
    await d.waitFor();
    await shot(p, 'batch-choose-1280-light');
    await trap(p, 'batch choose', 8);
    const boxes = d.locator('.bf-opt input');
    await tabTo(p, boxes.first(), 'scope: games');
    await p.keyboard.press('Space');
    await expect('Space unticks games: only the console counted', () => d.getByRole('button', { name: 'Find images for 1 item' }).isVisible());
    await p.keyboard.press('Space');
    await tabTo(p, d.getByRole('button', { name: 'Find images for 6 items' }), 'Find');
    await p.keyboard.press('Enter');
    await d.getByRole('group', { name: 'Review', exact: true }).waitFor({ timeout: 15000 });
    await expect('review: focus moves to the step', () => isFocused(d.getByRole('group', { name: 'Review', exact: true })));
    await shot(p, 'batch-review-1280-light');
    await trap(p, 'batch review', 30);
    const other = d.getByRole('button', { name: /^Other cover… for Sure One/ });
    await tabTo(p, other, '"Other cover…"');
    await p.keyboard.press('Enter');
    const pick = p.getByRole('dialog', { name: 'Choose cover (IGDB)' });
    await pick.locator('.ig-opt').first().waitFor();
    await trap(p, 'picker stacked on the batch');
    await p.keyboard.press('Escape');
    await expect('Esc closes only the picker, focus back on "Other cover…"', async () => (await pick.count()) === 0 && (await d.count()) === 1 && (await isFocused(other)));
    await p.keyboard.press('Enter');
    await tabTo(p, pick.getByRole('radio').first(), 'stacked picker radio');
    await p.keyboard.press('ArrowRight');
    await tabTo(p, pick.getByRole('button', { name: 'Use this cover' }), 'stacked use');
    await p.keyboard.press('Enter');
    await expect('hand pick marked "Picked by you", nothing written', async () => (await d.getByText('Picked by you').count()) === 1 && (await game(gs[0].id)).coverUrl === null);
    const twin = d.getByRole('radiogroup', { name: 'Covers for Twin Five' }).getByRole('radio');
    await tabTo(p, twin.first(), 'uncertain candidates');
    await equals('focused candidate shows a ring', () => ring(p), true);
    await p.keyboard.press('Space');
    let held = [];
    await p.route(/\/igdb-(cover|logo)$/, async (r) => { await new Promise((res) => held.push(res)); await r.continue(); });
    const save = d.getByRole('button', { name: 'Save 6 images' });
    await tabTo(p, save, 'Save');
    await p.keyboard.press('Enter');
    await expect('saving: focus on the step', () => isFocused(d.getByRole('group', { name: 'Save', exact: true })));
    await expect('two saves at a time', () => held.length, (v) => v === 2);
    await shot(p, 'batch-save-1280-light');
    await p.keyboard.press('Escape');
    const q = p.getByRole('alertdialog', { name: 'Stop saving?' });
    await expect('Esc while saving asks "Stop saving?", focus on Keep saving', () => isFocused(q.getByRole('button', { name: 'Keep saving' })));
    await shot(p, 'batch-stop-1280-light');
    await trap(p, '"Stop saving?"', 5);
    await p.keyboard.press('Escape');
    await expect('Esc keeps saving, batch still open', async () => (await q.count()) === 0 && (await d.count()) === 1);
    await expect('focus stays inside the batch after Keep saving', () => inside(p));
    await tabTo(p, d.getByRole('button', { name: 'Stop', exact: true }), 'Stop');
    await p.keyboard.press('Enter');
    await tabTo(p, q.getByRole('button', { name: 'Stop', exact: true }), 'confirm Stop');
    await p.keyboard.press('Enter');
    await q.waitFor({ state: 'detached' });
    held.forEach((res) => res()); held = [];
    await d.getByRole('group', { name: 'Summary', exact: true }).waitFor({ timeout: 10000 });
    const saved = async () => (await api(APP, '/api/games')).data.items.filter((x) => x.coverUrl).length + (await api(APP, '/api/consoles')).data.items.filter((x) => x.imageUrl).length;
    await sleep(700);
    const text = (await d.locator('.bf-tiles li').allTextContents()).map((s) => s.replace(/\s+/g, '')).join(' ');
    const n = await saved();
    record('Stop: summary counts what the server really saved; waiting ones not touched', text.startsWith(`${n}Saved`) && n <= 2 && text.includes(`${6 - n}Notchanged`), { text, n });
    await tabTo(p, d.getByRole('button', { name: 'Done' }), 'Done');
    await p.keyboard.press('Enter');
    await expect('Done: dialog closed, focus back on "Find missing images…"', async () => (await d.count()) === 0 && (await isFocused(open)));
  });

  await section('batch: cancel and stop while searching', async () => {
    await reset(APP);
    for (const t of ['Sure A', 'Sure B', 'Sure C', 'Sure D']) await add(APP, { title: t, platform: 'Switch', status: 'owned' });
    const p = await page({ url: '/settings', w: 390, h: 844, theme: 'dark' });
    let n = 0; const held = [];
    await p.route(/igdb-suggestion/, async (r) => { if (++n > 2) await new Promise((res) => held.push(res)); await r.continue().catch(() => {}); });
    const open = p.getByRole('button', { name: 'Find missing images…' });
    await open.click();
    const d = p.getByRole('dialog', { name: 'Find missing images' });
    await shot(p, 'batch-choose-390-dark');
    await d.getByRole('button', { name: 'Find images for 4 items' }).click();
    const stop = d.getByRole('button', { name: 'Stop and review the 2 found' });
    await stop.waitFor({ timeout: 10000 });
    await shot(p, 'batch-find-390-dark');
    await equals('390 find: no sideways scroll', async () => (await overflow(p)) <= 0, true);
    await stop.click();
    await expect('Stop and review lists only the 2 found', async () => (await d.locator('.bf-row').count()) === 2);
    await shot(p, 'batch-review-390-dark');
    held.splice(0).forEach((res) => res());
    await sleep(800);
    await equals('late answers do not add rows', () => d.locator('.bf-row').count(), 2);
    await d.getByRole('button', { name: 'Cancel' }).click();
    n = 0;
    await open.click();
    await d.getByRole('button', { name: 'Find images for 4 items' }).click();
    await d.getByRole('button', { name: /Stop and review/ }).waitFor();
    await d.getByRole('button', { name: 'Cancel' }).click();
    held.splice(0).forEach((res) => res());
    await expect('Cancel while searching closes and writes nothing', async () => (await d.count()) === 0 && (await api(APP, '/api/games')).data.items.every((x) => !x.coverUrl));
  });

  await section('batch: save and summary, phone and dark', async () => {
    for (const [w, theme] of [[390, 'dark'], [390, 'light'], [1280, 'dark']]) {
      await reset(APP);
      for (const t of ['Sure Alpha', 'Brokenimg Beta', 'Twin Gamma', 'Nomatch Delta', 'Igdbdown Eps']) await add(APP, { title: t, platform: 'Switch', status: 'owned' });
      await addConsole('Switch');
      const p = await page({ url: '/settings', w, h: 844, theme });
      await shot(p, `settings-${w}-${theme}`);
      await p.getByRole('button', { name: 'Find missing images…' }).click();
      const d = p.getByRole('dialog', { name: 'Find missing images' });
      await d.getByRole('button', { name: 'Find images for 6 items' }).click();
      await d.getByRole('group', { name: 'Review', exact: true }).waitFor({ timeout: 20000 });
      await shot(p, `batch-review-${w}-${theme}-full`);
      await equals(`${w} ${theme} review: no sideways scroll`, async () => (await overflow(p)) <= 0, true);
      await d.getByRole('button', { name: /^Save \d+ images?$/ }).click();
      await d.getByRole('group', { name: 'Summary', exact: true }).waitFor({ timeout: 20000 });
      await equals(`${w} ${theme}: summary`, async () => (await d.locator('.bf-tiles li').allTextContents()).map((s) => s.replace(/\s+/g, '')).join(' '), '2Saved 0Skipped 1Failed 3Notchanged');
      await equals(`${w} ${theme} summary: no sideways scroll`, async () => (await overflow(p)) <= 0, true);
      await shot(p, `batch-summary-${w}-${theme}`);
      await p.context().close();
    }
  });

  await section('server down and slow network', async () => {
    await reset(APP);
    const g = await add(APP, { title: 'Sure Offline', platform: 'Switch', status: 'owned' });
    const p = await page({ url: `/?game=${g.id}` });
    await p.route(/\/api\/igdb\//, (r) => r.abort());
    await p.locator('.detail-actions').getByRole('button', { name: /choose cover/i }).click();
    const d = p.getByRole('dialog', { name: 'Choose cover (IGDB)' });
    await expect('server unreachable: message with Try again', () => d.getByRole('button', { name: 'Try again' }).isVisible());
    await shot(p, 'picker-down');
    await p.unroute(/\/api\/igdb\//);
    await d.getByRole('button', { name: 'Try again' }).click();
    await expect('Try again recovers', async () => (await d.locator('.ig-opt').count()) === 2);
    await d.locator('.ig-opt').first().click();
    let release; let posts = 0;
    await p.route(/\/igdb-cover$/, async (r) => { posts++; await new Promise((res) => { release = res; }); await r.continue(); });
    const use = d.getByRole('button', { name: /use this cover|saving/i });
    await use.click(); await use.click({ force: true });
    await p.keyboard.press('Escape'); await p.mouse.click(5, 5);
    await sleep(400);
    await equals('slow save: one request, dialog cannot be closed, no ×', async () => [posts, await d.count(), await d.getByRole('button', { name: 'Close' }).count()], [1, 1, 0]);
    release();
    await expect('slow save then succeeds', async () => (await d.count()) === 0 && (await game(g.id)).coverSource === 'igdb');
  });

  await section('RAWG relink and refresh keep the IGDB cover (UI)', async () => {
    await reset(APP);
    const g = (await api(APP, '/api/games', { method: 'POST', body: { title: 'Sure Relink', platform: 'Switch', status: 'owned', rawgId: 103 } })).data;
    const cover = (await api(APP, `/api/games/${g.id}/igdb-cover`, { method: 'POST', body: { imageId: 'cosurerelinka' } })).data.coverUrl;
    for (const [w, theme] of [[1280, 'light'], [390, 'dark']]) {
      const before = (await game(g.id)).rawgId;
      const p = await page({ url: `/?game=${g.id}`, w, h: 844, theme });
      await p.getByRole('button', { name: 'Fix RAWG link' }).click();
      const d = p.getByRole('dialog', { name: 'Fix RAWG link', exact: true });
      await d.getByLabel('Search RAWG').fill('z');
      await d.getByLabel('Search RAWG').press('Enter');
      await d.getByRole('button', { name: before === 104 ? /^Portal 2/ : /^Elden Ring/ }).first().click();
      const c = p.getByRole('dialog', { name: /replace the game data/ });
      await c.getByRole('table').waitFor();
      await shot(p, `relink-${w}-${theme}`);
      const done = p.waitForResponse((x) => x.url().endsWith('/rawg-link'));
      await c.locator('.btn-primary, .btn-danger').last().click();
      await equals(`${w}: relink through the dialog answers 200`, async () => (await done).status(), 200);
      await expect(`${w}: new RAWG id, IGDB cover kept and shown`, async () => { const x = await game(g.id); return x.rawgId !== before && x.coverUrl === cover && x.coverSource === 'igdb' && (await p.locator('.detail-cover img').first().getAttribute('src')) === cover; });
      const r = p.waitForResponse((x) => x.url().endsWith('/refresh-metadata'));
      await p.locator('.detail-actions').getByRole('button', { name: 'Refresh metadata' }).click();
      await r;
      await expect(`${w}: refresh after relink keeps it, sheet says so`, async () => (await game(g.id)).coverUrl === cover && (await p.getByText('From IGDB · kept when you refresh metadata').isVisible()));
      await p.context().close();
    }
  });

  await section('no IGDB action without credentials, every page', async () => {
    await reset(OFF);
    const g = await add(OFF, { title: 'Fake Bare', platform: 'Switch', status: 'owned' });
    const w1 = await add(OFF, { title: 'Fake Wish', platform: 'Switch', status: 'wishlist' });
    const c = await addConsole('Switch', 'owned', OFF);
    await addConsole('PS5', 'wishlist', OFF);
    for (const [w, theme] of [[390, 'dark'], [1280, 'light']]) for (const url of ['/', `/?game=${g.id}`, '/wishlist', `/wishlist?game=${w1.id}`, '/consoles', `/consoles?console=${c.id}`, '/playing', '/statistics', '/settings']) {
      const p = await page({ base: OFF, url, w, h: 844, theme });
      await equals(`${w} ${url.replace(/\d+$/, 'N')}: none`, async () => [await igdbActions(p), await p.locator('.ig-incover').count()], [0, 0]);
      if (url === '/settings') await shot(p, `settings-off-${w}-${theme}`);
      if (url.startsWith('/?game')) {
        await p.getByRole('button', { name: 'Edit', exact: true }).click();
        await equals(`${w} game edit dialog: none`, () => igdbActions(p), 0);
      }
      await p.context().close();
    }
    await reset(OFF);
  });

  await section('empty collection', async () => {
    await reset(APP);
    const p = await page({ url: '/settings', w: 390, h: 844 });
    await expect('nothing missing: message, no batch button', async () => (await p.getByText('Every game has a cover and every console has a logo.').isVisible()) && (await p.getByRole('button', { name: 'Find missing images…' }).count()) === 0);
  });
  await api(APP, '/api/settings/igdb', { method: 'DELETE' });
  await reset(APP);
}
