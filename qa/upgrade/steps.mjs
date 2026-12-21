// Runs INSIDE an app container (docker exec -i ... node --input-type=module -), STEP picks the step.
// Used by scripts/qa-upgrade.sh. Fake values only; the fake IGDB is preloaded by NODE_OPTIONS.
const STEP = process.env.STEP;
const base = 'http://127.0.0.1:8080';
const call = async (path, method = 'GET', body) => {
  const res = await fetch(base + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data };
};
const fails = [];
const check = (name, ok, detail = '') => { console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-> ${JSON.stringify(detail).slice(0, 200)}`); if (!ok) fails.push(name); };
const finish = () => process.exit(fails.length ? 1 : 0);

if (STEP === 'seed') {
  // A 0.10.0 database: games, owned and wished consoles with free-text editions (some awkward), one logo.
  const put = await call('/api/settings/igdb', 'PUT', { clientId: 'fakeqaclientid0000good1234', clientSecret: 'fakeqaclientsecretNeverShown99' });
  check('seed: fake IGDB credentials saved', put.status === 200, put);
  for (const [title, platform, status] of [['Fake A', 'PS3', 'owned'], ['Fake B', 'PS3', 'completed'], ['Fake C', 'Game Boy Color', 'owned'], ['Fake D', 'Switch', 'wishlist']]) {
    check(`seed: game ${title}`, (await call('/api/games', 'POST', { title, platform, status })).status === 201);
  }
  const editions = ['Slim 120GB', 'Super Slim 500GB', 'Atomic Purple', 'SP Platinum', 'Édition “spéciale” – 日本 \' " <b>', null];
  const platforms = ['PS3', 'PS3', 'Game Boy Color', 'Game Boy Advance', 'PS3', 'Switch'];
  const ids = [];
  for (const [i, edition] of editions.entries()) {
    const r = await call('/api/consoles', 'POST', { platform: platforms[i], status: i === 5 ? 'wishlist' : 'owned', ...(edition ? { edition } : {}), serialNumber: `FAKE-${i}`, purchasePrice: 1000 * (i + 1), notes: `fake note ${i}`, accessories: [{ name: 'Controller', quantity: i + 1 }] });
    check(`seed: console ${i} created`, r.status === 201, r);
    ids.push(r.data.id);
  }
  const logo = await call(`/api/consoles/${ids[0]}/igdb-logo`, 'POST', { imageId: 'logodark167' });
  check('seed: a logo on the first console', logo.status === 200 && /^\/covers\//.test(logo.data.imageUrl ?? ''), logo);
  await call('/api/settings/igdb', 'DELETE');
  console.log(`IDS ${ids.join(',')}`);
  finish();
}

const list = async () => (await call('/api/consoles')).data.items;
if (STEP === 'migrated') {
  // The new image started on the 0.10.0 database.
  const health = await call('/api/health');
  check('new image: healthy on the old database', health.status === 200, health);
  const items = await list();
  check('new image: all 6 consoles listed, models empty', items.length === 6 && items.every((c) => c.model === null && c.modelLabel === null), items.map((c) => c.model));
  check('Personal photos start empty', items.every(c => c.photoUrl === null), items.map(c => c.photoUrl));
  const logoOwner = items.find((c) => c.imageUrl);
  check('new image: the logo is still served', !!logoOwner && (await fetch(base + logoOwner.imageUrl)).status === 200, logoOwner);
  const models = await call('/api/console-models');
  check('new image: catalogue served', models.status === 200 && models.data.platforms.length > 5, models.status);
  const sug = await call('/api/consoles/model-suggestions');
  check('new image: suggestions exist for the old editions', sug.status === 200 && sug.data.length >= 3, sug);
  finish();
}

if (STEP === 'set-model') {
  const items = await list();
  const first = items.find((c) => c.edition === 'Slim 120GB');
  const set = await call(`/api/consoles/${first.id}`, 'PATCH', { model: 'ps3-slim' });
  check('new image: a model can be set', set.status === 200 && set.data.model === 'ps3-slim', set);
  console.log(`MODEL_ID ${first.id}`);
  finish();
}

if (STEP === 'old-again') {
  // The 0.10.0 image started on the migrated database.
  const health = await call('/api/health');
  check('0.10.0 image: starts on the migrated database', health.status === 200, health);
  const items = await list();
  check('0.10.0 image: lists the 6 consoles', items.length === 6, items.length);
  // A baseline without the model column (0.10.0) never shows it; a later one (>= 0.11.0) does.
  const oldHasModel = process.env.OLD_HAS_MODEL === 'true';
  check(oldHasModel ? 'old image: answers carry the model' : '0.10.0 image: ignores the model in answers', items.every((c) => ('model' in c) === oldHasModel), Object.keys(items[0] ?? {}));
  const first = items.find((c) => c.edition === 'Slim 120GB');
  const edit = await call(`/api/consoles/${first.id}`, 'PATCH', { edition: 'Slim 250GB' });
  check('0.10.0 image: its PATCH still works', edit.status === 200 && edit.data.edition === 'Slim 250GB', edit);
  const games = (await call('/api/games')).data;
  check('0.10.0 image: games listed', (games.items ?? games).length === 4, games);
  finish();
}

if (STEP === 'final') {
  // The new image again, after the old one edited the database.
  const items = await list();
  const first = items.find((c) => c.id === Number(process.env.MODEL_ID));
  check('new image: the model survived an edit by the 0.10.0 image', first?.model === 'ps3-slim' && first?.edition === 'Slim 250GB', first);
  check('new image: other consoles still without a model', items.filter((c) => c.model !== null).length === 1, items.map((c) => c.model));
  finish();
}
console.log(`unknown STEP ${STEP}`);
process.exit(2);
