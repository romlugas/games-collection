// Xbox and Sega platforms (ROM-183, ADR-21): RAWG prefill, a console and a game on the same new platform,
// filter and sort with "|" in the address, legacy values kept, model picker, IGDB platform ids.
// Every value is fake; the fake RAWG (fake-upstreams.mjs) serves four results for a search that starts with `qaplat`.
import { APP, add, api, equals, expect, go, listbox, page, reset, section, sortedTitles, trigger } from '../lib.mjs';

const XBOX = 'Xbox Series X|S';
const ID = 'fakeqaclientid0000good1234';
const SECRET = 'fakeqaclientsecretNeverShown99';
const text = (loc) => loc.evaluate((e) => e.textContent.replace(/\s+/g, ' ').trim());
const consoleItem = async (id) => (await api(APP, `/api/consoles/${id}`)).data;

export default async function () {
  await section('rawg prefill', prefill);
  await section('console and game on the same platform', samePlatform);
  await section('filter and sort', filterAndSort);
  await section('legacy values', legacy);
  await section('console model picker', models);
  await section('igdb platform ids', igdb);
}

async function prefill() {
  await reset(APP);
  const p = await page();
  const picks = [
    ['QA Platform Genesis', 'Mega Drive'],
    ['QA Platform Saturn', 'Saturn'],
    ['QA Platform Series', XBOX],
    ['QA Platform Two Xbox', ''], // Xbox 360 and Xbox Series X|S: two listed hits, nothing is guessed
  ];
  for (const [title, expected] of picks) {
    await p.getByRole('button', { name: /add/i }).filter({ visible: true }).first().waitFor();
    await p.locator('.fab').click();
    await p.getByRole('button', { name: /^add game/i }).click();
    const d = p.getByRole('dialog', { name: 'Add a game' });
    await d.getByRole('tab', { name: 'Search RAWG' }).click();
    await d.getByLabel('Search game database').fill('qaplat');
    await d.getByRole('button', { name: new RegExp(title) }).click();
    await equals(`RAWG "${title}": platform preselected as "${expected || 'nothing'}"`, () => d.getByLabel('Platform', { exact: true }).inputValue(), expected);
    if (expected) {
      await d.getByRole('button', { name: 'Add to collection' }).click();
      await expect(`RAWG "${title}": added with the stored value "${expected}"`, async () => (await api(APP, '/api/games')).data.items.find((g) => g.title === title)?.platform, (v) => v === expected);
    } else {
      await d.getByRole('button', { name: 'Cancel' }).click();
    }
    await d.waitFor({ state: 'hidden' });
  }
  const select = await (async () => {
    await p.locator('.fab').click();
    await p.getByRole('button', { name: /^add game/i }).click();
    const d = p.getByRole('dialog', { name: 'Add a game' });
    await d.getByRole('tab', { name: 'Manual entry' }).click();
    return d.getByLabel('Platform');
  })();
  const values = await select.locator('option').evaluateAll((all) => all.map((o) => o.value));
  const sega = ['Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast', 'Game Gear'];
  await equals('the platform list offers every Xbox and Sega label', async () => ['Xbox', 'Xbox 360', 'Xbox One', XBOX, ...sega].filter((l) => !values.includes(l)), []);
  await equals('Game Gear is a handheld, the others are home consoles', () => select.evaluate((s) => Object.fromEntries([...s.querySelectorAll('optgroup')].map((g) => [g.label, [...g.querySelectorAll('option')].filter((o) => ['Game Gear', 'Dreamcast'].includes(o.value)).map((o) => o.value)]))), { 'Home consoles': ['Dreamcast'], 'Handheld consoles': ['Game Gear'], PC: [] });
}

async function samePlatform() {
  await reset(APP);
  const game = await add(APP, { title: 'Fake Xbox Game', platform: XBOX, status: 'owned' });
  const console_ = (await api(APP, '/api/consoles', { method: 'POST', body: { platform: XBOX, status: 'owned', model: 'xboxseries-s' } })).data;
  await equals('console created on Xbox Series X|S with its model label', async () => [console_.platform, console_.model, console_.modelLabel], [XBOX, 'xboxseries-s', 'Series S']);
  const p = await page({ url: '/consoles' });
  const group = p.locator(`section.cgroup[aria-label="${XBOX}"]`);
  await expect('the console group counts the game', () => text(group.locator('h2.ghead')), (v) => /Xbox Series X\|S\s*·\s*1 console\s*·\s*1 game/.test(v));
  await group.getByRole('link', { name: /1 game on Xbox Series X\|S/ }).click();
  await equals('the games link opens the collection on that platform', () => sortedTitles(p), [game.title]);
  await equals('the address carries the "|" and decodes back to the label', async () => new URL(p.url()).searchParams.get('platform'), XBOX);
  await go(p, `${APP}/?game=${game.id}`);
  await expect('the game sheet shows the console block', () => p.getByText(/Xbox Series X\|S/).count(), (n) => n > 0);
  const stats = await page({ url: '/stats' });
  await equals('statistics count the console once, with its games', () =>
    stats.locator('section[aria-labelledby="st-cg"] .hb-row:has(.hb-bar)').evaluateAll(rows =>
      rows.map(row => [row.querySelector('.hb-label').title, row.querySelector('.hb-val').textContent])), [[XBOX, '1']]);
}

async function filterAndSort() {
  await reset(APP);
  for (const [title, platform] of [['Aaa Switch', 'Switch'], ['Bbb Xbox', XBOX], ['Ccc Xbox 360', 'Xbox 360'], ['Ddd Xbox', XBOX], ['Eee Mega', 'Mega Drive']]) await add(APP, { title, platform, status: 'owned' });
  const p = await page();
  await trigger(p, /^Platform/).click();
  const opt = listbox(p, 'Platform').getByRole('option', { name: /^Xbox Series X\|S/ });
  await equals('the platform menu counts Xbox Series X|S', () => text(opt), `${XBOX}2`);
  await opt.click();
  await equals('filter on Xbox Series X|S: only its games, not Xbox 360', () => sortedTitles(p), ['Bbb Xbox', 'Ddd Xbox']);
  await equals('the address decodes back to the label', async () => new URL(p.url()).searchParams.get('platform'), XBOX);
  await go(p, `${APP}/?platform=Xbox%20Series%20X%7CS`);
  await equals('an encoded link restores the filter after a reload', () => sortedTitles(p), ['Bbb Xbox', 'Ddd Xbox']);
  await go(p, `${APP}/?sort=platform&order=asc`);
  await expect('sort by platform keeps the two Xbox Series X|S games side by side', async () => (await p.locator('.shelf-grid .card-title').allTextContents()).map((s) => s.trim()), (t) => t.length === 5 && Math.abs(t.indexOf('Bbb Xbox') - t.indexOf('Ddd Xbox')) === 1);
  await go(p, `${APP}/?platform=Xbox%20Series%20X%7CS&sort=title&order=desc`);
  await equals('filter and sort combine', async () => (await p.locator('.shelf-grid .card-title').allTextContents()).map((s) => s.trim()), ['Ddd Xbox', 'Bbb Xbox']);
  const api1 = await api(APP, `/api/games?platform=${encodeURIComponent(XBOX)}`);
  await equals('the API filters by the same label', async () => (api1.data.items ?? []).map((g) => g.title).sort(), ['Bbb Xbox', 'Ddd Xbox']);
}

async function legacy() {
  await reset(APP);
  const game = await add(APP, { title: 'Fake Genesis Game', platform: 'Genesis', status: 'owned', rating: 6 });
  const owned = (await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'Genesis', status: 'owned' } })).data;
  const p = await page({ url: `/?game=${game.id}` });
  await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click();
  const edit = p.getByRole('dialog').last();
  await equals('game Edit: the stored "Genesis" is selected, not replaced by "Mega Drive"', () => edit.getByLabel('Platform').inputValue(), 'Genesis');
  await equals('game Edit: "Genesis" is offered as an extra choice next to "Mega Drive"', async () => { const v = await edit.getByLabel('Platform').locator('option').evaluateAll((all) => all.map((o) => o.value)); return [v.includes('Genesis'), v.includes('Mega Drive')]; }, [true, true]);
  await edit.getByLabel(/^title/i).first().fill('Fake Genesis Renamed');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await equals('game save: the title changed, the platform is still "Genesis"', async () => { const g = (await api(APP, `/api/games/${game.id}`)).data; return [g.title, g.platform, g.rating]; }, ['Fake Genesis Renamed', 'Genesis', 6]);

  const q = await page({ url: `/consoles?console=${owned.id}` });
  await q.getByRole('button', { name: 'Edit' }).filter({ visible: true }).first().click();
  const dialog = q.getByRole('dialog').last();
  const sel = dialog.locator('#cf-platform');
  await equals('console Edit: "Genesis (current)" is selected', async () => [await sel.inputValue(), await sel.locator('option:checked').textContent()], ['Genesis', 'Genesis (current)']);
  await equals('console Edit: no model list for a free value', () => dialog.locator('#cf-model-none').count(), 1);
  await dialog.locator('#cf-edition').fill('Fake edition');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await equals('console save: the edition changed, the platform is still "Genesis"', async () => { const c = await consoleItem(owned.id); return [c.edition, c.platform]; }, ['Fake edition', 'Genesis']);
  await equals('the legacy game is not linked to a "Mega Drive" console', async () => (await api(APP, '/api/games')).data.items.map((g) => g.platform), ['Genesis']);
}

async function models() {
  await reset(APP);
  const catalogue = (await (await fetch(`${APP}/api/console-models`)).json()).platforms;
  const labels = (platform) => (catalogue.find((g) => g.platform === platform)?.models ?? []).map((m) => m.label);
  for (const platform of ['Xbox', 'Xbox 360', 'Xbox One', XBOX, 'Mega Drive', 'Saturn', 'Game Gear']) await equals(`catalogue: ${platform} has models`, async () => labels(platform).length > 0, true);
  const created = (await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'Mega Drive', status: 'owned' } })).data;
  const p = await page({ url: `/consoles?console=${created.id}` });
  await p.getByRole('button', { name: 'Edit' }).filter({ visible: true }).first().click();
  const dialog = p.getByRole('dialog').last();
  await dialog.locator('#cf-platform').selectOption(XBOX);
  await dialog.locator('#cf-model').click();
  const shown = await dialog.getByRole('listbox', { name: 'Model' }).getByRole('option').locator('b').allTextContents();
  await equals('the picker for Xbox Series X|S offers the catalogue models', async () => labels(XBOX).every((l) => shown.map((s) => s.trim()).includes(l)), true);
  await dialog.getByRole('listbox', { name: 'Model' }).getByRole('option').filter({ hasText: 'Series S' }).first().click();
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await equals('saved: platform and model changed together', async () => { const c = await consoleItem(created.id); return [c.platform, c.model]; }, [XBOX, 'xboxseries-s']);
}

async function igdb() {
  await reset(APP);
  const set = await api(APP, '/api/settings/igdb', { method: 'PUT', body: { clientId: ID, clientSecret: SECRET } });
  if (set.status !== 200) throw new Error(`could not save the fake IGDB credentials: ${set.status}`);
  try {
    // The fake IGDB builds the logo image id from the platform id it was asked for (fake-upstreams.mjs).
    for (const [platform, id] of [[XBOX, 169], ['Xbox 360', 12], ['Mega Drive', 29], ['Saturn', 32]]) {
      await equals(`IGDB platform id of ${platform} is ${id}`, async () => { const r = await api(APP, `/api/igdb/platform-logos?platform=${encodeURIComponent(platform)}`); return r.status === 200 && JSON.stringify(r.data).includes(`logodark${id}`); }, true);
    }
    await equals('a legacy spelling ("Genesis") has no IGDB platform id: the search is not filtered', async () => { const r = await api(APP, '/api/igdb/platform-logos?platform=Genesis'); return [r.status, JSON.stringify(r.data).includes('logodark')]; }, [200, false]);
  } finally {
    await api(APP, '/api/settings/igdb', { method: 'DELETE' });
  }
}
