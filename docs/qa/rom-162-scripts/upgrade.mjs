// ROM-163 upgrade test: 0.9.0 data -> 0.10.0 on a copy. Images rom163:0.9.0 / rom163:0.10.0, fake upstreams, throw-away data.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const FAKES = new URL('../../../qa/fake-upstreams.mjs', import.meta.url).pathname;
const root = mkdtempSync('/tmp/rom163-up-');
const D9 = `${root}/data-090`; const D10 = `${root}/data-0100`;
execFileSync('mkdir', [D9]);
const NAME = 'rom163-upgrade';
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let base; let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + extra}`); };

async function start(image, data) {
  docker('run', '-d', '--name', NAME, '--user', `${process.getuid()}:${process.getgid()}`, '-p', '127.0.0.1::8080', '-v', `${data}:/data`,
    '-v', `${FAKES}:/qa/fake-upstreams.mjs:ro`, '-e', 'NODE_OPTIONS=--import=/qa/fake-upstreams.mjs', '-e', 'UPDATE_CHECK=false', '-e', 'RAWG_API_KEY=fakerom163rawgkey0000', image);
  base = `http://${docker('port', NAME, '8080').split('\n')[0]}`;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) return; } catch {} await sleep(500); }
  throw new Error('not up: ' + docker('logs', '--tail', '30', NAME));
}
const stop = () => { docker('stop', NAME); const logs = docker('logs', NAME); docker('rm', NAME); return logs; };
async function api(path, method = 'GET', body, form) {
  const r = await fetch(base + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: form ?? (body && JSON.stringify(body)) });
  const t = await r.text(); let d = t; try { d = JSON.parse(t); } catch {}
  return { status: r.status, data: d };
}
const sql = (code) => JSON.parse(docker('exec', NAME, 'node', '-e',
  `const D=require('/app/backend/node_modules/better-sqlite3');const db=new D('/data/games.db',{readonly:true});console.log(JSON.stringify((()=>{${code}})()))`));
const dump = () => sql(`return {v:db.pragma('user_version',{simple:true}),games:db.prepare('select * from games order by id').all(),consoles:db.prepare('select * from consoles order by id').all(),seq:db.prepare('select name,seq from sqlite_sequence order by name').all(),integ:db.pragma('integrity_check',{simple:true}),fk:db.pragma('foreign_key_check'),schema:db.prepare("select type,name,sql from sqlite_master order by type,name").all()}`);
async function coverHashes(games) {
  const out = {};
  for (const g of games) if (g.coverUrl) { const r = await fetch(base + g.coverUrl); out[g.id] = `${r.status} ${r.headers.get('content-type')} ${createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex')}`; }
  return out;
}
const state = async () => { const games = (await api('/api/games?sort=title')).data.items; return { games, consoles: (await api('/api/consoles')).data.items, platforms: (await api('/api/platforms')).data, covers: await coverHashes(games) }; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const upload = (id) => { const f = new FormData(); f.append('file', new Blob([PNG], { type: 'image/png' }), 'c.png'); return api(`/api/games/${id}/cover`, 'POST', undefined, f); };
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

try {
  // ---- 0.9.0 data
  await start('rom163:0.9.0', D9);
  check('0.9.0 version', (await api('/api/version')).data.current === '0.9.0' || JSON.stringify((await api('/api/version')).data).includes('0.9.0'), JSON.stringify((await api('/api/version')).data));
  const add = async (g) => { const r = await api('/api/games', 'POST', g); if (r.status !== 201) throw new Error(JSON.stringify(r)); return r.data; };
  const rawg = await add({ title: 'Elden Ring', platform: 'PC', status: 'completed', rating: 9, notes: 'Accented é "quoted" 日本', rawgId: 104 });
  const up = await add({ title: 'Hades', platform: 'Nintendo Switch', status: 'playing', rating: 10 }); await upload(up.id);
  const both = await add({ title: 'Celeste', platform: 'PlayStation 4', status: 'owned', rawgId: 107 }); await upload(both.id);
  await add({ title: 'No Cover', platform: 'Custom Old Platform', status: 'owned', notes: 'x'.repeat(500), genres: ['A', 'B'], releaseDate: '1999-12-31', description: 'd' });
  await add({ title: 'Wish', platform: 'PlayStation 5', status: 'wishlist' });
  const gone = await add({ title: 'Deleted Last', platform: 'PC', status: 'owned' });
  await api(`/api/games/${gone.id}`, 'DELETE');
  for (const c of [{ platform: 'Nintendo Switch', status: 'owned', edition: 'OLED', condition: 'good', purchaseDate: '2024-02-29', purchasePrice: 29999, estimatedValue: 20000, serialNumber: 'FAKE-SN', notes: 'n', accessories: [{ name: 'Dock', quantity: 1 }] }, { platform: 'PlayStation 5', status: 'wishlist' }]) {
    const r = await api('/api/consoles', 'POST', c); if (r.status !== 201) throw new Error(JSON.stringify(r));
  }
  const before = await state(); const beforeDb = dump();
  check('0.9.0 data is at migration 3', beforeDb.v === 3, beforeDb.v);
  check('seed has a rawg cover and two uploads', before.games.filter((g) => g.coverSource === 'rawg').length === 1 && before.games.filter((g) => g.coverSource === 'upload').length === 2 && Object.values(before.covers).every((c) => c.startsWith('200')), JSON.stringify(before.covers));
  console.log(`seed: ${beforeDb.games.length} games, ${beforeDb.consoles.length} consoles, seq ${JSON.stringify(beforeDb.seq)}`);
  stop();
  cpSync(D9, D10, { recursive: true });

  // ---- 0.10.0 on the copy
  await start('rom163:0.10.0', D10);
  check('0.10.0 version', JSON.stringify((await api('/api/version')).data).includes('0.10.0'));
  const after = await state(); const afterDb = dump();
  check('migration 4 applied', afterDb.v === 4, afterDb.v);
  check('integrity ok, no fk violation', afterDb.integ === 'ok' && afterDb.fk.length === 0);
  check('every game row and id identical', same(beforeDb.games, afterDb.games.map((g) => pick(g, Object.keys(beforeDb.games[0])))) && same(Object.keys(beforeDb.games[0]).sort(), Object.keys(afterDb.games[0]).sort()));
  check('every console row identical, new image columns null', same(beforeDb.consoles, afterDb.consoles.map((c) => pick(c, Object.keys(beforeDb.consoles[0])))) && afterDb.consoles.every((c) => c.image_url === null && c.image_source === null));
  check('games AUTOINCREMENT counter kept', same(beforeDb.seq, afterDb.seq), JSON.stringify([beforeDb.seq, afterDb.seq]));
  check('indexes present, no games_new left', ['idx_games_platform', 'idx_games_status', 'idx_consoles_platform', 'idx_consoles_status'].every((n) => afterDb.schema.some((s) => s.name === n)) && !afterDb.schema.some((s) => s.name === 'games_new'));
  check('API games identical', same(before.games, after.games));
  check('API consoles identical plus null imageUrl/imageSource', same(before.consoles, after.consoles.map((c) => pick(c, Object.keys(before.consoles[0])))) && after.consoles.every((c) => c.imageUrl === null && c.imageSource === null), JSON.stringify(after.consoles));
  check('platforms identical', same(before.platforms, after.platforms));
  check('every cover served with the same bytes', same(before.covers, after.covers), JSON.stringify([before.covers, after.covers]));
  const h = (await api('/api/health')).data;
  check('no IGDB credentials: igdbEnabled false', h.ok === true && h.igdbEnabled === false && h.metadataEnabled === true, JSON.stringify(h));
  const fresh = await add({ title: 'After Upgrade', platform: 'PC', status: 'owned' });
  check('deleted id is not reused', fresh.id === gone.id + 1, `${fresh.id} vs deleted ${gone.id}`);
  await api(`/api/games/${both.id}/refresh-metadata`, 'POST');
  check('refresh keeps an upload from 0.9.0', (await api(`/api/games/${both.id}`)).data.coverUrl === before.games.find((g) => g.id === both.id).coverUrl);
  const save = await api('/api/settings/igdb', 'PUT', { clientId: 'fakerom163clientid0000abcd', clientSecret: 'fakerom163secret00000000000' });
  const igdb = await api(`/api/games/${up.id + 0}/igdb-suggestion`);
  const noCover = after.games.find((g) => g.title === 'No Cover');
  const picked = await api(`/api/games/${noCover.id}/igdb-cover`, 'POST', { imageId: 'cofakea', onlyIfEmpty: true });
  check('IGDB works on upgraded data (save, suggest, pick -> coverSource igdb)', save.status === 200 && igdb.status === 200 && picked.status === 200 && picked.data.coverSource === 'igdb', JSON.stringify([save, igdb.status, picked]));
  const con = after.consoles[0];
  const logo = await api(`/api/consoles/${con.id}/igdb-logo`, 'POST', { imageId: 'logodark1' });
  check('console logo on upgraded console', logo.status === 200 && logo.data.imageSource === 'igdb', JSON.stringify(logo));
  await api('/api/settings/igdb', 'DELETE');
  const s1 = await state(); const d1 = dump();
  for (let i = 0; i < 90; i++) { if (docker('inspect', '-f', '{{.State.Health.Status}}', NAME) !== 'starting') break; await sleep(1000); }
  check('container healthcheck healthy after upgrade', docker('inspect', '-f', '{{.State.Health.Status}}', NAME) === 'healthy');
  // ---- restart
  docker('restart', NAME); base = `http://${docker('port', NAME, '8080').split('\n')[0]}`;
  for (let i = 0; i < 90; i++) { if (docker('inspect', '-f', '{{.State.Health.Status}}', NAME) === 'healthy') break; await sleep(1000); }
  check('healthy after restart', docker('inspect', '-f', '{{.State.Health.Status}}', NAME) === 'healthy');
  const s2 = await state(); const d2 = dump();
  check('migration not re-run: version 4, rows, schema, counter and covers unchanged', d2.v === 4 && same(d1, d2) && same(s1, s2));
  const logs = stop();
  const bad = logs.split('\n').filter((l) => /"level":(50|60)|SqliteError|migrat.*fail/i.test(l));
  check('no error in 0.10.0 logs', bad.length === 0, bad.slice(0, 5).join('\n'));
  // ---- rollback note: what 0.9.0 does with migrated data
  await start('rom163:0.9.0', D10);
  const back = await api('/api/games');
  console.log(`INFO 0.9.0 on migrated data: GET /api/games ${back.status}, ${back.data.total} games`);
  stop();
} catch (e) { fails++; console.log('ERROR', e.message); }
finally { try { docker('rm', '-f', NAME); } catch {} rmSync(root, { recursive: true, force: true }); }
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
