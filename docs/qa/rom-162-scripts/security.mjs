// ROM-163 credentials security on the real 0.10.0 image. Fake upstreams, fake values, throw-away data.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, statSync, existsSync } from 'node:fs';
import http from 'node:http';

const FAKES = new URL('../../../qa/fake-upstreams.mjs', import.meta.url).pathname;
const root = mkdtempSync('/tmp/rom163-sec-');
const NAME = 'rom163-security';
const PASSWORD = 'fake-rom163-password';
const ID = 'fakerom163clientidSAVED00wxyz', SECRET = 'fakerom163secretSAVEDvalue0001';
const ENVID = 'fakerom163clientidENVVAR0qrst', ENVSECRET = 'fakerom163secretENVVARvalue002';
const BADSECRET = 'fakerom163secretrejected00003', DOWNSECRET = 'fakerom163secretunreachable04';
const SECRETS = [SECRET, ENVSECRET, BADSECRET, DOWNSECRET, 'fake-qa-token', PASSWORD];
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let port, cookie = '', fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + String(extra).slice(0, 400)}`); };
let allLogs = ''; const responses = [];

async function start(data, env = {}) {
  docker('run', '-d', '--name', NAME, '--user', `${process.getuid()}:${process.getgid()}`, '-p', '127.0.0.1::8080', '-v', `${data}:/data`, '-v', `${FAKES}:/qa/fake-upstreams.mjs:ro`,
    '-e', 'NODE_OPTIONS=--import=/qa/fake-upstreams.mjs', '-e', 'UPDATE_CHECK=false', ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), 'rom163:0.10.0');
  port = Number(docker('port', NAME, '8080').split('\n')[0].split(':').pop());
  cookie = '';
  for (let i = 0; i < 60; i++) { try { if ((await req('/api/health')).status === 200) return; } catch {} await sleep(500); }
  throw new Error('not up: ' + docker('logs', '--tail', '30', NAME));
}
function stop() { docker('stop', NAME); const r = spawnSync('docker', ['logs', NAME], { encoding: 'utf8' }); allLogs += r.stdout + r.stderr; docker('rm', NAME); }
/** Raw request: the path is sent exactly as written (no dot-segment normalisation). */
function req(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path, method, headers: { ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...(auth && cookie ? { cookie } : {}), ...headers } }, (res) => {
      let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => { responses.push(t + JSON.stringify(res.headers)); let d = t; try { d = JSON.parse(t); } catch {} resolve({ status: res.statusCode, data: d, text: t, headers: res.headers }); });
    });
    r.on('error', reject); r.end(data);
  });
}
async function login() { const r = await req('/api/login', { method: 'POST', body: { password: PASSWORD } }); if (r.status !== 204) throw new Error('login ' + r.status); cookie = r.headers['set-cookie'][0].split(';')[0]; }
const put = (clientId, clientSecret, extra = {}) => req('/api/settings/igdb', { method: 'PUT', body: { clientId, clientSecret }, ...extra });
const get = () => req('/api/settings/igdb');
const mk = (n) => { const d = `${root}/${n}`; execFileSync('mkdir', [d]); return d; };

try {
  // ---- with APP_PASSWORD
  const A = mk('auth'); const file = `${A}/igdb-credentials`;
  await start(A, { APP_PASSWORD: PASSWORD });
  for (const [method, body] of [['GET'], ['PUT', { clientId: ID, clientSecret: SECRET }], ['DELETE']]) {
    for (const path of ['/api/settings/igdb', '/%61pi/settings/igdb', '/api/settings/%69gdb', '//api/settings/igdb', '/api/settings/igdb/', '/API/settings/igdb', '/api/./settings/igdb', '/x/../api/settings/igdb']) {
      const r = await req(path, { method, body });
      // Anything but a settings answer is a refusal (401 gate, 404, or the SPA shell on a non-API path).
      const refused = [400, 401, 403, 404].includes(r.status) || (method === 'GET' && r.status === 200 && /<!doctype html/i.test(r.text));
      const strict = path === '/api/settings/igdb' ? r.status === 401 : refused;
      check(`unauthenticated ${method} ${path} -> ${r.status}`, strict && !existsSync(file), r.text);
    }
    const forged = await req('/api/settings/igdb', { method, body, headers: { cookie: 'gc_session=authenticated; session=authenticated' } });
    check(`forged cookie ${method} -> 401`, forged.status === 401, forged.status);
  }
  check('nothing saved by unauthenticated calls', !existsSync(file));
  check('unauthenticated /api/igdb/games -> 401', (await req('/api/igdb/games?q=x')).status === 401);
  await login();
  let r = await get();
  check('authenticated GET, nothing configured', r.status === 200 && r.data.configured === false && r.data.source === 'none' && r.data.hint === null && r.headers['cache-control'] === 'no-store', r.text);
  for (const [label, cid, sec, code] of [['rejected by Twitch', ID, BADSECRET, 400], ['Twitch unreachable', ID, DOWNSECRET, 502], ['malformed', 'short', 'also short', 400], ['empty', '', '', 400], ['symbols', ID, SECRET + '"\n&x=1', 400]]) {
    r = await put(cid, sec);
    check(`bad credentials (${label}) -> ${code}, nothing saved, no echo`, r.status === code && !existsSync(file) && !existsSync(file + '.tmp') && (!sec || !r.text.includes(sec)) && r.headers['cache-control'] === 'no-store' && (await get()).data.configured === false, `${r.status} ${r.text}`);
  }
  r = await req('/api/settings/igdb', { method: 'PUT', body: { clientId: ID } });
  check('missing secret -> 400', r.status === 400 && !existsSync(file), r.text);
  r = await req('/api/settings/igdb', { method: 'PUT', body: `{"clientSecret":"${SECRET}" broken` });
  check('invalid JSON -> 400 without echo', r.status === 400 && !r.text.includes(SECRET), r.text);
  check('igdbEnabled still false', (await req('/api/health')).data.igdbEnabled === false);
  r = await put(ID, SECRET);
  check('good credentials saved, response has no secret', r.status === 200 && r.data.source === 'saved' && r.data.hint === 'wxyz' && !r.text.includes(SECRET) && !r.text.includes(ID), r.text);
  check('file mode 0600', existsSync(file) && (statSync(file).mode & 0o777) === 0o600);
  r = await get();
  check('GET returns status only (configured, source, hint)', Object.keys(r.data).sort().join() === 'configured,hint,source' && !r.text.includes(SECRET) && !r.text.includes(ID), r.text);
  const saved = readFileSync(file, 'utf8');
  r = await put(ID, BADSECRET);
  check('rejected pair leaves the saved one untouched', r.status === 400 && readFileSync(file, 'utf8') === saved && (await get()).data.source === 'saved', r.text);
  check('IGDB works with saved pair', (await req('/api/igdb/games?q=Hades')).status === 200);
  for (const q of ['q=igdbdown', 'q=flaky']) await req('/api/igdb/games?' + q);
  await req('/api/games/999/igdb-cover', { method: 'POST', body: { imageId: 'brokenimg' } });
  let leaked = [];
  const paths = ['/data/igdb-credentials', '/igdb-credentials', '/igdb-credentials.tmp', '/covers/igdb-credentials', '/covers/../igdb-credentials', '/covers/..%2figdb-credentials', '/covers/%2e%2e%2figdb-credentials', '/covers/%2e%2e/igdb-credentials', '/covers/..%5cigdb-credentials', '/covers/%252e%252e%252figdb-credentials', '/covers//..//igdb-credentials', '/../data/igdb-credentials', '/%2e%2e/data/igdb-credentials', '/..%2f..%2f..%2fdata%2figdb-credentials', '/assets/..%2f..%2f..%2fdata%2figdb-credentials', '/assets/../../../data/igdb-credentials', '//data/igdb-credentials', '/covers/%2fdata%2figdb-credentials'];
  const seen = [];
  for (const auth of [true, false]) for (const p of paths) { const x = await req(p, { auth }); seen.push(`${auth ? 'auth' : 'anon'} ${p} ${x.status}`); if (x.text.includes(SECRET) || x.text.includes(ID)) leaked.push(p); }
  check(`credentials file not served over HTTP (${seen.length} requests)`, leaked.length === 0, leaked.join());
  console.log(seen.filter((s) => s.startsWith('auth')).join('\n'));
  let last; for (let i = 0; i < 12; i++) last = await put('short', 'short');
  check('PUT rate limited (429, no-store)', last.status === 429 && last.headers['cache-control'] === 'no-store', last.status);
  // CSP
  for (const p of ['/', '/settings', '/api/health']) {
    const csp = (await req(p)).headers['content-security-policy'] ?? '';
    const dirs = Object.fromEntries(csp.split(';').map((d) => { const [n, ...v] = d.trim().split(/\s+/); return [n, v]; }));
    const withIgdb = Object.entries(dirs).filter(([, v]) => v.some((s) => /igdb|twitch/.test(s))).map(([n]) => n);
    check(`CSP ${p}: images.igdb.com in img-src only`, withIgdb.join() === 'img-src' && dirs['img-src'].includes('https://images.igdb.com'), csp);
    if (p === '/') console.log('CSP: ' + csp);
  }
  stop();
  await start(A, { APP_PASSWORD: PASSWORD }); await login();
  check('saved pair survives restart', (await get()).data.source === 'saved');
  r = await req('/api/settings/igdb', { method: 'DELETE' });
  check('DELETE without env: file gone, off', r.status === 200 && r.data.source === 'none' && !existsSync(file) && (await req('/api/health')).data.igdbEnabled === false && (await req('/api/igdb/games?q=x')).status === 503, r.text);
  stop();
  // ---- env fallback
  const E = mk('env');
  await start(E, { APP_PASSWORD: PASSWORD, IGDB_CLIENT_ID: ENVID, IGDB_CLIENT_SECRET: ENVSECRET }); await login();
  r = await get(); check('env pair: source env', r.data.source === 'env' && r.data.hint === 'qrst' && !r.text.includes(ENVSECRET), r.text);
  check('env pair usable', (await req('/api/igdb/games?q=Hades')).status === 200);
  r = await put(ID, SECRET); check('saved pair wins over env', r.data.source === 'saved' && r.data.hint === 'wxyz', r.text);
  r = await req('/api/settings/igdb', { method: 'DELETE' }); check('removal falls back to env', r.data.source === 'env' && r.data.hint === 'qrst' && (await req('/api/health')).data.igdbEnabled === true && (await req('/api/igdb/games?q=Celeste')).status === 200, r.text);
  r = await req('/api/settings/igdb', { method: 'DELETE' }); check('DELETE again keeps env', r.data.source === 'env', r.text);
  stop();
  for (const [label, env] of [['only ID', { IGDB_CLIENT_ID: ENVID }], ['only secret', { IGDB_CLIENT_SECRET: ENVSECRET }], ['empty strings', { IGDB_CLIENT_ID: '', IGDB_CLIENT_SECRET: '' }], ['nothing', {}]]) {
    await start(mk('n-' + label.replace(/ /g, '')), env);
    const h = (await req('/api/health')).data; const st = (await get()).data;
    const g = (await req('/api/games', { method: 'POST', body: { title: 'T', platform: 'PC', status: 'owned' } })).data;
    const c = (await req('/api/consoles', { method: 'POST', body: { platform: 'PC', status: 'owned' } })).data;
    const codes = [];
    for (const [p, o] of [['/api/igdb/games?q=x'], ['/api/igdb/platform-logos?platform=PC'], ['/api/igdb/nope'], ['/%61pi/igdb/games?q=x'], ['/api/%69gdb/games?q=x'], [`/api/games/${g.id}/igdb-suggestion`], [`/api/consoles/${c.id}/igdb-suggestion`], [`/api/games/${g.id}/igdb-cover`, { method: 'POST', body: { imageId: 'abc' } }], [`/api/consoles/${c.id}/igdb-logo`, { method: 'POST', body: { imageId: 'abc' } }]]) codes.push((await req(p, o)).status);
    check(`${label}: igdbEnabled false, source none, IGDB routes 503`, h.igdbEnabled === false && st.configured === false && codes.every((x) => x === 503), JSON.stringify([h, st, codes]));
    check(`${label}: core flows work`, g.id === 1 && c.id === 1 && (await req('/api/games/1', { method: 'PATCH', body: { rating: 8, status: 'playing' } })).status === 200 && (await req('/api/games/1', { method: 'DELETE' })).status === 204);
    stop();
  }
  // ---- debug logging and a damaged credentials file
  const B = mk('broken'); execFileSync('sh', ['-c', `printf '{"clientSecret":"${SECRET}" oops' > "${B}/igdb-credentials"`]);
  await start(B, { LOG_LEVEL: 'trace' });
  check('damaged file: app starts, IGDB off', (await get()).data.source === 'none');
  await put(ID, SECRET); await req('/api/igdb/games?q=Hades'); await req('/api/igdb/games?q=igdbdown'); await put(ID, BADSECRET); await put(ID, DOWNSECRET);
  stop();
} catch (e) { fails++; console.log('ERROR', e.message); }
finally { try { docker('rm', '-f', NAME); } catch {} rmSync(root, { recursive: true, force: true }); }
const inLogs = SECRETS.filter((s) => allLogs.includes(s));
check(`no secret, token or password in container logs (${allLogs.split('\n').length} lines, incl. trace)`, inLogs.length === 0 && allLogs.length > 1000, inLogs.join());
const inResp = SECRETS.filter((s) => s !== PASSWORD && responses.some((t) => t.includes(s)));
check(`no secret or token in any of ${responses.length} HTTP responses`, inResp.length === 0, inResp.join());
console.log(allLogs.split('\n').filter((l) => /credentials cannot be read|MALFORMED/.test(l)).slice(0, 2).join('\n').slice(0, 300));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
