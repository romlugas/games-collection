import { SteamCredentials } from '../src/steamCredentials.js';
import type { HTTPMethods } from 'fastify';
import { afterEach, expect, it, vi } from 'vitest';
import { routes } from '../src/routePolicy.js';
import { FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';

const password = 'private-fixture-password';
let ctx: TestContext;
afterEach(async () => {
  await ctx?.close();
  vi.useRealTimers();
});
async function start(opts: Parameters<typeof setup>[0] = {}) {
  ctx = await setup({ ...opts, appPassword: password });
}
type Headers = Record<string, string>;
function send(headers: Headers, url: string, method: HTTPMethods = 'GET', payload?: object) {
  return ctx.app.inject({ method, url, headers, payload });
}
async function login(login = 'owner', pw = password, headers: Headers = {}) {
  const r = await send(headers, '/api/login', 'POST', { login, password: pw });
  expect(r.statusCode, r.body).toBe(200);
  expect(r.headers['set-cookie']).toMatch(/HttpOnly.*SameSite=Strict/);
  const { contextId, csrfToken } = r.json();
  return {
    cookie: String(r.headers['set-cookie']).split(';')[0],
    'x-atlas-context': contextId,
    'x-atlas-csrf': csrfToken,
  };
}
function provisionTestKeys() {
  const keys = new SteamCredentials(ctx.db, ctx.dataDir);
  const rows = ctx.db.prepare('SELECT collection_id,steamId FROM steam_settings').all() as {
    collection_id: string;
    steamId: string;
  }[];
  rows.forEach((row, i) => keys.save(row.collection_id, row.steamId, String(i + 1).repeat(32)));
}
async function member(owner: Headers, name: string) {
  const { code } = (await send(owner, '/api/admin/invitations', 'POST')).json();
  const { backup } = (
    await send({}, '/api/invitations/accept', 'POST', { code, login: name, password })
  ).json();
  const headers = await login(name);
  return { headers, backup, id: (await send(headers, '/api/session')).json().user.id };
}
it('denies every private route anonymously including legacy cookies, HEAD and encoded paths', async () => {
  await start();
  expect((await send({}, '/api/session')).json()).toEqual({ protocol: 20, authenticated: false });
  expect((await send({}, '/api/health')).statusCode).toBe(200);
  for (const [scope, keys] of Object.entries(routes)) {
    if (['public', 'shell'].includes(scope)) continue;
    for (const key of keys) {
      const [verb, path] = key.split(' ');
      if (path === '/api/logout') continue;
      const url = path.replace(/:\w+/g, '1');
      for (const method of verb === 'GET' ? ['GET', 'HEAD'] : [verb])
        expect(
          (await send({ cookie: 'session=old; atlas_session=bogus' }, url, method as HTTPMethods)).statusCode,
          key,
        ).toBe(401);
    }
  }
  for (const path of ['/covers/file.png', '/%63overs/file.png', '/%61pi/games', '/api/%67ames'])
    expect([401, 404]).toContain((await send({}, path)).statusCode);
});
it('isolates develop sessions from legacy and release cookies on the same host', async () => {
  vi.stubEnv('ATLAS_DEVELOP_SHA', 'test-build');
  try {
    await start();
    const other = { cookie: 'session=legacy; atlas_session=release' };
    const initial = await send(other, '/api/session');
    expect(initial.json().authenticated).toBe(false);
    expect(initial.headers['set-cookie']).toBeUndefined();
    const a = await login('owner', password, other);
    expect(a.cookie).toMatch(/^atlas_dev_session=/);
    const mixed = { ...a, cookie: other.cookie + '; ' + a.cookie };
    expect((await send(mixed, '/api/session')).json().authenticated).toBe(true);
    const release = { cookie: a.cookie.replace('atlas_dev_session=', 'atlas_session=') };
    expect((await send(release, '/api/session')).json().authenticated).toBe(false);
    const logout = await send(mixed, '/api/logout', 'POST');
    expect(logout.statusCode).toBe(204);
    expect(logout.headers['set-cookie']).toMatch(/^atlas_dev_session=/);
    expect((await send(mixed, '/api/session')).json().authenticated).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
it('rotates opaque cookies and rejects stale tabs, invalid CSRF and origins', async () => {
  await start();
  const a = await login('OWNER');
  const b = await login('owner', password, a);
  expect(a.cookie).not.toEqual(b.cookie);
  expect((await send(a, '/api/games')).statusCode).toBe(401);
  expect((await send({ ...b, cookie: b.cookie + 'x' }, '/api/games')).statusCode).toBe(401);
  expect((await send({ ...b, 'x-atlas-protocol': '19' }, '/api/games')).statusCode).toBe(426);
  const stale = await send({ ...a, cookie: b.cookie }, '/api/games', 'POST', {});
  expect(stale.statusCode).toBe(409);
  expect(stale.headers['x-atlas-session']).toBe('changed');
  for (const headers of [
    { ...b, origin: 'https://other.invalid' },
    { ...b, 'x-atlas-csrf': 'bad' },
  ])
    expect((await send(headers, '/api/logout', 'POST')).statusCode).toBe(403);
  const r = await send(b, '/api/logout', 'POST');
  expect(r.statusCode).toBe(204);
  expect(r.headers['set-cookie']).toMatch(/Max-Age=0|1970/);
  expect((await send(b, '/api/games')).statusCode).toBe(401);
});
it('expires sessions after inactivity and at the absolute deadline', async () => {
  await start();
  const a = await login();
  ctx.db.exec('UPDATE sessions SET last_seen_at=1');
  expect((await send(a, '/api/games')).statusCode).toBe(401);
  const b = await login();
  ctx.db.exec('UPDATE sessions SET created_at=1,expires_at=2');
  expect((await send(b, '/api/games')).statusCode).toBe(401);
});
it('sets Secure behind the HTTPS proxy and never logs credentials or codes', async () => {
  const lines: string[] = [];
  await start({
    trustProxy: true,
    logger: { level: 'trace', stream: { write: (s: string) => void lines.push(s) } },
  });
  const proxy = { host: 'atlas.example', 'x-forwarded-proto': 'https', origin: 'https://atlas.example' };
  const r = await send(proxy, '/api/login', 'POST', { login: 'owner', password });
  expect(r.headers['set-cookie']).toMatch(/; Secure/);
  const a = await login();
  const { code } = (await send(a, '/api/admin/invitations', 'POST')).json();
  for (const secret of [password, a.cookie.split('=')[1], a['x-atlas-csrf'], code])
    expect(lines.join('')).not.toContain(secret);
});
it('rejects credentials without enumeration and limits failures per login', async () => {
  await start();
  const wrong = (login: string) => send({}, '/api/login', 'POST', { login, password: 'bad' });
  const unknown = await wrong('nobody');
  for (let i = 0; i < 5; i++) {
    const r = await wrong('owner');
    expect(r.statusCode).toBe(401);
    expect(r.headers['set-cookie']).toBeUndefined();
    expect(r.body).toEqual(unknown.body);
  }
  expect((await wrong('Owner')).statusCode).toBe(429);
});
it('consumes an invitation atomically, supports revocation and protects the last administrator', async () => {
  await start();
  const admin = await login();
  const issue = async () => (await send(admin, '/api/admin/invitations', 'POST')).json().code;
  const code = await issue();
  const accept = (login: string, token = code) =>
    send({}, '/api/invitations/accept', 'POST', { code: token, login, password });
  const pair = await Promise.all([accept('alpha'), accept('beta')]);
  expect(pair.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  expect(ctx.db.prepare('SELECT count(*) FROM collections').pluck().get()).toBe(2);
  const revoked = await issue();
  const index = (await send(admin, '/api/admin/users')).json();
  expect(JSON.stringify(index)).not.toContain(revoked);
  await send(admin, '/api/admin/invitations/' + index.invitations[0].id, 'DELETE');
  expect((await accept('new', revoked)).statusCode).toBe(400);
  expect((await send(admin, '/api/admin/users/owner', 'PATCH', { status: 'suspended' })).statusCode).toBe(
    403,
  );
});
it('requires both recovery proofs, rotates secrets and revokes sessions on password changes', async () => {
  await start();
  const admin = await login();
  const a = await member(admin, 'alpha');
  const b = await member(admin, 'beta');
  const { code } = (await send(admin, '/api/admin/users/' + a.id + '/recovery', 'POST')).json();
  const reset = (backup: string) =>
    send({}, '/api/recovery/complete', 'POST', { code, backup, password: 'replacement-credential' });
  expect((await reset(b.backup)).statusCode).toBe(400);
  const proof = await reset(a.backup);
  expect(proof.json().backup).not.toBe(a.backup);
  expect((await reset(a.backup)).statusCode).toBe(400);
  expect((await send(a.headers, '/api/games')).statusCode).toBe(401);
  const h = await login('alpha', 'replacement-credential');
  expect(
    (await send(h, '/api/me/password', 'POST', { current: 'replacement-credential', password })).statusCode,
  ).toBe(200);
  expect((await send(h, '/api/games')).statusCode).toBe(401);
  expect((await send(b.headers, '/api/games')).statusCode).toBe(200);
});
it('isolates games, notes, platform totals, consoles, all private images and administrative routes', async () => {
  const metadata = new FakeMetadata();
  const get = vi.spyOn(metadata, 'getGame');
  await start({ metadata });
  const admin = await login();
  const { headers: a } = await member(admin, 'alpha');
  const { headers: b } = await member(admin, 'beta');
  for (const k of routes.admin) {
    const [method, url] = k.split(' ');
    expect((await send(b, url.replace(':id', '1'), method as HTTPMethods)).statusCode, k).toBe(403);
  }
  const fields = { platform: 'PS5', status: 'owned', notes: 'private' };
  const game = (await send(a, '/api/games', 'POST', { ...fields, title: 'Secret' })).json();
  const unit = (await send(a, '/api/consoles', 'POST', fields)).json();
  const g = '/api/games/' + game.id,
    c = '/api/consoles/' + unit.id;
  for (const url of [
    g + '/cover',
    g + '/photos/front',
    g + '/photos/back',
    g + '/photos/contents',
    c + '/photo',
  ]) {
    const payload = Buffer.concat([
      Buffer.from(
        '--abc\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n',
      ),
      PNG_1PX,
      Buffer.from('\r\n--abc--\r\n'),
    ]);
    const upload = await send(
      { ...a, 'content-type': 'multipart/form-data; boundary=abc' },
      url,
      'POST',
      payload,
    );
    expect(upload.statusCode, upload.body).toBe(200);
    expect((await send(b, url, 'DELETE')).statusCode).toBe(404);
  }
  const files = ctx.db.prepare('SELECT filename FROM media_refs').pluck().all();
  expect(files).toHaveLength(5);
  for (const file of files) {
    const url = '/media/' + a['x-atlas-context'] + '/' + file;
    expect((await send(a, url)).headers['cache-control']).toContain('no-store');
    expect((await send(a, url)).rawPayload).toEqual(PNG_1PX);
    for (const h of [admin, b]) {
      expect((await send(h, url)).statusCode).toBe(404);
      expect((await send(h, '/media/' + h['x-atlas-context'] + '/' + file)).statusCode).toBe(404);
      expect((await send(h, '/covers/' + file)).statusCode).toBe(404);
    }
  }
  for (const h of [admin, b]) {
    for (const url of [g, c]) {
      expect((await send(h, url)).statusCode).toBe(404);
      expect((await send(h, url, 'PATCH', { notes: 'changed' })).statusCode).toBe(404);
      expect((await send(h, url, 'DELETE')).statusCode).toBe(404);
    }
    for (const url of ['/api/games', '/api/consoles', '/api/platforms', '/api/games?q=private'])
      expect((await send(h, url)).body).not.toMatch(/Secret|PS5|private/);
    expect((await send(h, g + '/rawg-link', 'POST', { rawgId: 1 })).statusCode).toBe(404);
    expect(
      (await send(h, '/api/consoles', 'POST', { ...fields, copyImageFrom: unit.id })).statusCode,
    ).toBeGreaterThanOrEqual(400);
  }
  expect(get).not.toHaveBeenCalled();
  expect((await send(a, g)).json().notes).toBe('private');
  expect(ctx.db.prepare('SELECT count(*) FROM consoles').pluck().get()).toBe(1);
});
it('isolates the same Steam AppID, tokens, stats and histories between owners', async () => {
  const library = vi.fn(async (id: string) => ({
    games: [{ appId: 1, title: id, minutes: id.endsWith('1') ? 12 : 85 }],
    invalid: 0,
    duplicates: 0,
  }));
  await start({ steam: { provider: { library } } });
  const admin = await login();
  const { headers: a } = await member(admin, 'a');
  const { headers: b } = await member(admin, 'b');
  ctx.db.exec(
    "UPDATE steam_settings SET steamId=CASE WHEN collection_id=(SELECT id FROM collections WHERE owner_user_id=(SELECT id FROM users WHERE login='a')) THEN '76561198000000001' ELSE '76561198000000002' END",
  );
  provisionTestKeys();
  const save = (h: Headers, token: string) =>
    send(h, '/api/steam/import', 'POST', { token, include: [1], exclude: [] });
  for (const h of [a, b]) {
    const { token } = (await send(h, '/api/steam/preview', 'POST', { sync: false, free: false })).json();
    expect((await save(h === a ? b : a, token)).statusCode).toBe(409);
    expect((await save(h, token)).statusCode).toBe(200);
  }
  for (const h of [a, b, admin, a]) {
    const report = (await send(h, '/api/virtual/stats?store=Steam')).json();
    expect(report.totals.minutes ?? 0).toBe(h === a ? 12 : h === b ? 85 : 0);
    expect((await send(h, '/api/steam/library')).json().history).toHaveLength(h === admin ? 0 : 1);
  }
});
it('blocks work returning after suspension and does not restore old sessions', async () => {
  let finish!: () => void;
  let entered!: () => void;
  const started = new Promise<void>((r) => {
    entered = r;
  });
  const library = vi.fn(async () => {
    entered();
    await new Promise<void>((r) => {
      finish = r;
    });
    return { games: [], invalid: 0, duplicates: 0 };
  });
  await start({ steam: { provider: { library } } });
  const admin = await login();
  const a = await member(admin, 'alice');
  ctx.db.exec("UPDATE steam_settings SET steamId='76561198000000001'");
  provisionTestKeys();
  const change = (status: string) => send(admin, '/api/admin/users/' + a.id, 'PATCH', { status });
  const request = send(a.headers, '/api/steam/preview', 'POST', { sync: true, free: false }).then((r) => r);
  await started;
  expect((await change('suspended')).statusCode).toBe(200);
  finish();
  expect((await request).statusCode).toBe(401);
  expect(ctx.db.prepare('SELECT count(*) FROM steam_history').pluck().get()).toBe(0);
  await change('active');
  expect((await send(a.headers, '/api/games')).statusCode).toBe(401);
  await login('alice');
});

it('requires a one-use Steam assertion on the same HTTPS origin and in the initiating session', async () => {
  const library = vi.fn(async () => ({ games: [], invalid: 0, duplicates: 0 }));
  const fetchFn = vi.fn(async () => new Response('is_valid:true\n'));
  const origin = 'https://atlas.example';
  await start({ trustProxy: true, steam: { origin, provider: { library }, fetchFn } });
  const proxy = { host: 'atlas.example', 'x-forwarded-proto': 'https', origin };
  const a = { ...(await login()), ...proxy },
    b = { ...(await login()), ...proxy };
  const id = '76561198000000001';
  const save = () =>
    send(a, '/api/steam/settings', 'PUT', { steamId: id, hours: 0, free: false, apiKey: 'F'.repeat(32) });
  expect((await save()).statusCode).toBe(403);
  expect(library).not.toHaveBeenCalled();
  const begin = async () => {
    const r = await send(a, '/api/steam/link/start', 'POST');
    const u = new URL(r.json().url);
    expect(u.origin).toBe('https://steamcommunity.com');
    const ret = new URL(u.searchParams.get('openid.return_to')!);
    const identity = 'https://steamcommunity.com/openid/id/' + id;
    const q = new URLSearchParams({
      'openid.ns': u.searchParams.get('openid.ns')!,
      'openid.mode': 'id_res',
      'openid.op_endpoint': u.origin + u.pathname,
      'openid.identity': identity,
      'openid.claimed_id': identity,
      'openid.return_to': ret.href,
      'openid.response_nonce': new Date().toISOString().slice(0, 19) + 'Znonce',
      'openid.assoc_handle': 'handle',
      'openid.sig': 'test',
      'openid.signed': 'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    });
    return ret.pathname + ret.search + '&' + q;
  };
  const altered = (await begin()).replace('openid.identity=https', 'openid.identity=http');
  expect((await send(proxy, altered)).statusCode).toBe(400);
  expect(fetchFn).not.toHaveBeenCalled();
  const url = await begin();
  const r = await send(proxy, url);
  expect(r.statusCode, r.body).toBe(303);
  expect((await send(proxy, url)).statusCode).toBe(400);
  const token = r.headers.location!.split('#steam=')[1];
  const confirm = (h: Headers) => send(h, '/api/steam/link/confirm', 'POST', { token });
  expect((await confirm(b)).statusCode).toBe(400);
  expect((await confirm(a)).json().steamId).toBe(id);
  expect((await confirm(a)).statusCode).toBe(400);
  expect((await save()).statusCode).toBe(200);
  expect(library).toHaveBeenCalledExactlyOnceWith(id, false);
});

it('requires a personal key, checks it before saving, separates scheduled credentials and clears only the requesting member', async () => {
  const keys = ['B'.repeat(32), 'C'.repeat(32)];
  const calls: string[][] = [];
  const libraryFetch: typeof fetch = async (url) => {
    const params = new URL(String(url)).searchParams;
    calls.push([params.get('steamid')!, params.get('key')!]);
    if (params.get('key') === 'D'.repeat(32)) return new Response(null, { status: 403 });
    return Response.json({ response: { game_count: 0, games: [] } });
  };
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  await start({ steam: { libraryFetch } });
  const admin = await login();
  const a = await member(admin, 'alpha'),
    b = await member(admin, 'beta');
  const put = (h: Headers, id: string, apiKey?: string) =>
    send(h, '/api/steam/settings', 'PUT', { steamId: id, apiKey, hours: 6, free: false });
  const users = [a, b];
  const ids = ['76561198000000001', '76561198000000002'];
  for (const [i, user] of users.entries()) {
    const id = ids[i];
    ctx.db
      .prepare(
        'UPDATE steam_settings SET steamId=? WHERE collection_id=(SELECT id FROM collections WHERE owner_user_id=?)',
      )
      .run(id, user.id);
    expect((await put(user.headers, id)).statusCode).toBe(400);
    expect((await put(user.headers, id, keys[i])).statusCode).toBe(200);
    expect((await send(user.headers, '/api/steam/settings')).json().configured).toBe(true);
    for (const url of ['/api/steam/settings', '/api/steam/library', '/api/virtual/library', '/api/session'])
      for (const key of keys) expect((await send(user.headers, url)).body).not.toContain(key);
  }
  expect(calls).toEqual([
    [ids[0], keys[0]],
    [ids[1], keys[1]],
  ]);
  expect((await put(a.headers, ids[0], keys[1])).statusCode).toBe(409);
  expect((await put(a.headers, ids[0], 'D'.repeat(32))).statusCode).toBe(400);
  expect(ctx.db.serialize().includes(Buffer.from(keys[0]))).toBe(false);
  calls.length = 0;
  ctx.db.exec('UPDATE steam_settings SET nextRun=1');
  await vi.advanceTimersByTimeAsync(60000);
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  expect(calls).toEqual(
    expect.arrayContaining([
      [ids[0], keys[0]],
      [ids[1], keys[1]],
    ]),
  );
  expect((await send(a.headers, '/api/steam/key', 'DELETE')).statusCode).toBe(204);
  expect((await send(a.headers, '/api/steam/settings')).json()).toMatchObject({
    configured: false,
    hours: 0,
    steamId: ids[0],
  });
  expect((await send(b.headers, '/api/steam/settings')).json()).toMatchObject({ configured: true, hours: 6 });
  expect((await send(a.headers, '/api/steam/preview', 'POST', { free: true, sync: true })).statusCode).toBe(
    400,
  );
  expect(calls).toHaveLength(2);
});
