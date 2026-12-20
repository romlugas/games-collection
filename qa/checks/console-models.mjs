// Console models and editions (ROM-174, ADR-20): catalogue, validation, "Match models" review,
// "Add another", grouped grid and statistics. The upgrade checks (migration 5 on a 0.10.0 database,
// a 0.10.0 image on a migrated one) need two images and live in scripts/qa-upgrade.sh.
// Every value is fake; the fake IGDB (fake-upstreams.mjs) serves the logos.
import { APP, add, api, equals, expect, page, reset, section } from '../lib.mjs';

const ID = 'fakeqaclientid0000good1234';
const SECRET = 'fakeqaclientsecretNeverShown99';
const consoleItem = async (id) => (await api(APP, `/api/consoles/${id}`)).data;
const create = async (body) => (await api(APP, '/api/consoles', { method: 'POST', body })).data;
const owned = (platform, extra = {}) => create({ platform, status: 'owned', ...extra });
const text = (loc) => loc.evaluate((e) => e.textContent.replace(/\s+/g, ' ').trim());
/** Bytes of a stored logo, as the browser would fetch it. */
async function file(url) {
  const res = await fetch(APP + url);
  return { status: res.status, bytes: Buffer.from(await res.arrayBuffer()) };
}

export default async function () {
  await section('catalogue and validation', catalogue);
  await section('match models review', review);
  await section('add another', addAnother);
  await section('grouped grid and statistics', grouped);
}

async function catalogue() {
  await reset(APP);
  const res = await fetch(`${APP}/api/console-models`);
  const body = await res.json();
  const group = (name) => body.platforms.find((g) => g.platform === name)?.models ?? [];
  await equals('GET /api/console-models: 200 and cached for an hour', async () => [res.status, res.headers.get('cache-control')], [200, 'max-age=3600']);
  await equals('PS3 models in release order', async () => group('PS3').map((m) => m.key), ['ps3-original', 'ps3-slim', 'ps3-super-slim']);
  await equals('Game Boy Color has one hardware model', async () => group('Game Boy Color').map((m) => m.key), ['gbc-original']);
  await equals('GBA lists the original, both SP revisions and the Micro', async () => group('Game Boy Advance').map((m) => m.key), ['gba-original', 'gba-sp-ags-001', 'gba-sp-ags-101', 'gba-micro']);
  await equals('every model has a key, a label and a hidden flag-or-absent', async () => body.platforms.flatMap((g) => g.models).every((m) => m.key && m.label && (m.hidden === undefined || typeof m.hidden === 'boolean')), true);
  await equals('keys are unique', async () => { const k = body.platforms.flatMap((g) => g.models).map((m) => m.key); return new Set(k).size === k.length; }, true);

  const slim = await owned('PS3', { model: 'ps3-slim', edition: '120GB' });
  await equals('create with a model of its platform: label resolved', async () => [slim.model, slim.modelLabel, slim.edition], ['ps3-slim', 'Slim', '120GB']);
  const wrong = await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'PS3', status: 'owned', model: 'gba-micro' } });
  await equals('create with a model of another platform: 400', async () => wrong.status, 400);
  await equals('400 names the platform, nothing created', async () => [String(wrong.data.message ?? wrong.data.error ?? '').includes('PS3'), (await api(APP, '/api/consoles')).data.items.length], [true, 1]);
  await equals('create with an unknown model key: 400', async () => (await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'PS3', status: 'owned', model: 'ps3-nope' } })).status, 400);
  await equals('patch with a model of another platform: 400, console unchanged', async () => [(await api(APP, `/api/consoles/${slim.id}`, { method: 'PATCH', body: { model: 'gbc-original' } })).status, (await consoleItem(slim.id)).model], [400, 'ps3-slim']);
  await equals('patch the platform while the model stays: 400', async () => [(await api(APP, `/api/consoles/${slim.id}`, { method: 'PATCH', body: { platform: 'PS4' } })).status, (await consoleItem(slim.id)).platform], [400, 'PS3']);
  await equals('patch platform and model together: accepted', async () => { const r = await api(APP, `/api/consoles/${slim.id}`, { method: 'PATCH', body: { platform: 'PS4', model: 'ps4-slim' } }); return [r.status, r.data.model, r.data.modelLabel]; }, [200, 'ps4-slim', 'Slim']);
  await equals('patch model to null clears the label, keeps the edition', async () => { const r = await api(APP, `/api/consoles/${slim.id}`, { method: 'PATCH', body: { model: null } }); return [r.data.model, r.data.modelLabel, r.data.edition]; }, [null, null, '120GB']);
}

async function review() {
  await reset(APP);
  const slim = await owned('PS3', { edition: 'Slim 120GB' });
  const superSlim = await owned('PS3', { edition: 'Super Slim 500GB' });
  const gbc = await owned('Game Boy Color', { edition: 'Atomic Purple' });
  const sp = await owned('Game Boy Advance', { edition: 'SP Platinum' });
  const mystery = await owned('PS3', { edition: 'Mystery bundle' });
  const keep = await owned('PS3', { edition: 'slim' });
  const list = (await api(APP, '/api/consoles/model-suggestions')).data;
  const of = (c) => list.find((s) => s.consoleId === c.id);
  await equals('"Slim 120GB": model Slim, edition 120GB, alias', async () => [of(slim)?.model, of(slim)?.editionAfter, of(slim)?.reason], ['ps3-slim', '120GB', 'alias']);
  await equals('"Super Slim 500GB" is Super Slim, never Slim', async () => [of(superSlim)?.model, of(superSlim)?.editionAfter], ['ps3-super-slim', '500GB']);
  await equals('Game Boy Color "Atomic Purple": the only model, edition unchanged', async () => [of(gbc)?.model, of(gbc)?.editionAfter, of(gbc)?.reason], ['gbc-original', 'Atomic Purple', 'only-model']);
  await equals('"SP Platinum": ambiguous, no model, two candidates', async () => [of(sp)?.reason, of(sp)?.model, [...(of(sp)?.candidates ?? [])].sort()], ['ambiguous', null, ['gba-sp-ags-001', 'gba-sp-ags-101']]);
  await equals('no alias on a multi-model platform: no row', async () => of(mystery), undefined);
  await equals('suggestions change nothing by themselves', async () => (await api(APP, '/api/consoles')).data.items.filter((c) => c.model !== null).length, 0);

  const p = await page({ url: '/consoles', w: 1280, h: 900 });
  const banner = p.locator('section.mm-banner');
  await expect('banner counts the suggestions', () => text(banner.locator('b')), (v) => v === `${list.length} model suggestions`);
  await banner.getByRole('button', { name: 'Review' }).click();
  const dialog = p.getByRole('dialog', { name: 'Match models' });
  await dialog.waitFor();
  const boxName = (c) => new RegExp(`^Set a model for ${c.platform} “${c.edition.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}”`);
  const box = (c) => dialog.getByRole('checkbox', { name: boxName(c) });
  await equals('sure rows are ticked', async () => [await box(slim).isChecked(), await box(superSlim).isChecked(), await box(gbc).isChecked()], [true, true, true]);
  await equals('the ambiguous row stays unticked and disabled', async () => [await box(sp).isChecked(), await box(sp).isDisabled()], [false, true]);
  await equals('nothing is saved before Apply', async () => (await consoleItem(slim.id)).model, null);
  await dialog.locator('li.mm-row').filter({ has: p.getByRole('checkbox', { name: boxName(keep) }) }).locator('label.swt').click();
  await dialog.getByRole('button', { name: /^Apply to 4 consoles$/ }).click();
  await expect('dialog closes after Apply', () => dialog.count(), (n) => n === 0);
  await equals('applied: model set and matched words removed', async () => { const a = await consoleItem(slim.id); return [a.model, a.edition]; }, ['ps3-slim', '120GB']);
  await equals('applied: Super Slim 500GB', async () => { const a = await consoleItem(superSlim.id); return [a.model, a.edition]; }, ['ps3-super-slim', '500GB']);
  await equals('applied: Game Boy Color keeps "Atomic Purple"', async () => { const a = await consoleItem(gbc.id); return [a.model, a.edition]; }, ['gbc-original', 'Atomic Purple']);
  await equals('"Keep my text as is": model set, edition untouched', async () => { const a = await consoleItem(keep.id); return [a.model, a.edition]; }, ['ps3-slim', 'slim']);
  await equals('ambiguous and unmatched consoles untouched', async () => [(await consoleItem(sp.id)).model, (await consoleItem(sp.id)).edition, (await consoleItem(mystery.id)).model], [null, 'SP Platinum', null]);
  await equals('only the ambiguous row is still suggested', async () => (await api(APP, '/api/consoles/model-suggestions')).data.map((s) => s.consoleId), [sp.id]);
}

async function addAnother() {
  await reset(APP);
  await api(APP, '/api/settings/igdb', { method: 'PUT', body: { clientId: ID, clientSecret: SECRET } });
  try {
    const source = await owned('PS3', { model: 'ps3-slim', edition: '120GB', condition: 'good', estimatedValue: 9000, serialNumber: 'FAKE-SERIAL-1', purchaseDate: '2020-02-02', purchasePrice: 15000, notes: 'fake note', accessories: [{ name: 'Controller', quantity: 2 }] });
    const withLogo = (await api(APP, `/api/consoles/${source.id}/igdb-logo`, { method: 'POST', body: { imageId: 'logodark167' } })).data;
    await equals('the source unit has a logo', async () => /^\/covers\//.test(withLogo.imageUrl ?? ''), true);

    const p = await page({ url: `/consoles?console=${source.id}`, w: 1280, h: 900 });
    await p.getByRole('button', { name: 'Add another PS3' }).click();
    const dialog = p.getByRole('dialog', { name: 'Add another PS3' });
    await dialog.waitFor();
    await equals('dialog prefills the edition and focuses it', async () => [await dialog.locator('#cf-edition').inputValue(), await dialog.locator('#cf-edition').evaluate((e) => e === document.activeElement)], ['120GB', true]);
    await equals('dialog leaves serial, price and date empty', async () => [await dialog.locator('#cf-serial').inputValue(), await dialog.locator('#cf-price').inputValue(), await dialog.locator('#cf-date').inputValue()], ['', '', '']);
    await equals('dialog keeps the estimated value', async () => (await dialog.locator('#cf-value').inputValue()) !== '', true);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await equals('Cancel creates nothing', async () => (await api(APP, '/api/consoles')).data.items.length, 1);

    // The dialog posts the prefilled fields and copyImageFrom; the backend contract is checked here.
    const copy = await create({ platform: 'PS3', status: 'owned', model: 'ps3-slim', edition: '120GB', condition: 'good', estimatedValue: 9000, copyImageFrom: source.id });
    await equals('copy: serial, price, date and notes stay empty', async () => [copy.serialNumber, copy.purchasePrice, copy.purchaseDate, copy.notes], [null, null, null, null]);
    await equals('copy: model, edition and value carried', async () => [copy.model, copy.edition, copy.estimatedValue], ['ps3-slim', '120GB', 9000]);
    await equals('copy: a logo under a distinct file name', async () => /^\/covers\//.test(copy.imageUrl ?? '') && copy.imageUrl !== withLogo.imageUrl, true);
    const [a, b] = [await file(withLogo.imageUrl), await file(copy.imageUrl)];
    await equals('copy: both files are served with the same bytes', async () => [a.status, b.status, a.bytes.length > 0 && a.bytes.equals(b.bytes)], [200, 200, true]);
    await equals('copy from a missing console: 404, nothing created', async () => [(await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'PS3', status: 'owned', copyImageFrom: 99999 } })).status, (await api(APP, '/api/consoles')).data.items.length], [404, 2]);

    await api(APP, `/api/consoles/${copy.id}`, { method: 'DELETE' });
    await equals('deleting the copy keeps the original logo', async () => [(await file(withLogo.imageUrl)).status, (await file(copy.imageUrl)).status], [200, 404]);
    const second = await create({ platform: 'PS3', status: 'owned', copyImageFrom: source.id });
    await api(APP, `/api/consoles/${source.id}`, { method: 'DELETE' });
    await equals('deleting the original keeps the other unit’s logo', async () => [(await file(withLogo.imageUrl)).status, (await file(second.imageUrl)).status], [404, 200]);
  } finally {
    await api(APP, '/api/settings/igdb', { method: 'DELETE' });
  }
}

async function grouped() {
  await reset(APP);
  for (let i = 1; i <= 41; i++) await add(APP, { title: `Fake PS3 Game ${i}`, platform: 'PS3', status: 'owned' });
  await owned('PS3', { model: 'ps3-original' });
  await owned('PS3', { model: 'ps3-slim', edition: '120GB' });
  await owned('PS3', { model: 'ps3-super-slim' });
  await owned('Game Boy Color', { model: 'gbc-original', edition: 'Atomic Purple' });
  const p = await page({ url: '/consoles', w: 1280, h: 900 });
  const head = p.locator('section.cgroup[aria-label="PS3"] h2.ghead');
  await expect('PS3 header: 3 consoles and 41 games', () => text(head), (v) => /PS3\s*·\s*3 consoles\s*·\s*41 games/.test(v));
  await equals('"41 games" appears once on the page', async () => ((await text(p.locator('main'))).match(/41 games/g) ?? []).length, 1);
  await equals('PS3 cards are not each claiming a games link', async () => p.locator('section.cgroup[aria-label="PS3"] .ccard').count(), 3);
  await equals('Game Boy Color header: 1 console, no games yet', async () => /Game Boy Color\s*·\s*1 console\s*·\s*No games yet/.test(await text(p.locator('section.cgroup[aria-label="Game Boy Color"] h2.ghead'))), true);
  await equals('one header per platform', async () => p.locator('section.cgroup').count(), 2);
  await equals('card subtitle shows model and edition', async () => (await text(p.locator('section.cgroup[aria-label="PS3"]'))).includes('Slim · 120GB'), true);

  await p.getByLabel('Sort consoles by').selectOption('createdAt');
  await equals('other sorts: flat grid, no group headers', async () => [await p.locator('section.cgroup').count(), await p.locator('.cgrid .ccard').count()], [0, 4]);
  await equals('other sorts: each PS3 card keeps its own games link', async () => p.getByRole('link', { name: /41 games on PS3, show in Collection/ }).count(), 3);

  const stats = await page({ url: '/stats', w: 1280, h: 900 });
  const tile = stats.locator('section[aria-label="Consoles owned"]');
  await expect('statistics: 4 consoles · 2 platforms', () => text(tile.locator('.val')), (v) => /^4 consoles · 2 platforms$/.test(v));
  const chart = stats.locator('section[aria-labelledby="st-cg"]');
  await equals('statistics: one bar per platform, PS3 counted once (41, not 123)', () =>
    chart.locator('.hb-row:has(.hb-bar)').evaluateAll(rows => rows.map(row =>
      [row.querySelector('.hb-label').title, row.querySelector('.hb-val').textContent]).sort()), [['Game Boy Color', '0'], ['PS3', '41']]);
  await chart.locator('summary').click();
  await equals('statistics: accessible table matches the platform totals', () =>
    chart.getByRole('table', { name: 'Games by console platform' }).locator('tbody tr').evaluateAll(rows =>
      rows.map(row => [row.cells[0].textContent, row.cells[2].textContent]).sort()), [['Game Boy Color', '0'], ['PS3', '41']]);
}
