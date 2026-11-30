import { afterEach, describe, expect, it, vi } from 'vitest';
import { Writable } from 'node:stream';
import { isNewer, parseTag, readAppVersion, UpdateChecker } from '../src/updateCheck.js';
import { setup, type TestContext } from './helpers.js';

const TOKEN = 'ghp_SECRET_TOKEN_placeholder';
const REL = 'https://github.com/romlugas/games-collection/releases/tag/v0.3.0';
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('version helpers', () => {
  it('compares versions strictly and ignores -dev', () => {
    const table: [string, string, boolean][] = [
      ['0.3.0', '0.2.0', true],
      ['0.2.0', '0.2.0', false],
      ['0.2.0', '0.2.0-dev', false],
      ['0.3.0', '0.2.0-dev', true],
      ['0.1.9', '0.2.0', false],
      ['1.0.0', '0.99.99', true],
      ['0.10.0', '0.9.0', true],
      ['0.2.1', '0.2.0', true],
      ['0.2.0', '0.2.1', false],
      ['garbage', '0.2.0', false],
    ];
    for (const [a, b, want] of table) expect(isNewer(a, b), `${a} vs ${b}`).toBe(want);
  });
  it('parses tags strictly', () => {
    expect(parseTag('v1.2.3')).toBe('1.2.3');
    expect(parseTag('1.2.3')).toBe('1.2.3');
    for (const bad of ['v1.2', 'v1.2.3-rc.1', '1.2.3+x', 'latest', '', 'vv1.2.3', 5, null, undefined]) expect(parseTag(bad)).toBeUndefined();
  });
  it('reads the package version and appends -dev outside production', () => {
    expect(readAppVersion({ NODE_ENV: 'production' })).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readAppVersion({} as NodeJS.ProcessEnv)).toMatch(/^\d+\.\d+\.\d+-dev$/);
  });
});

describe('UpdateChecker', () => {
  const warns: Record<string, unknown>[] = [];
  const log = { warn: (o: Record<string, unknown>) => void warns.push(o) };
  afterEach(() => {
    warns.length = 0;
  });
  const make = (fetchFn: typeof fetch, extra: { now?: () => number; token?: string | undefined } = {}) =>
    new UpdateChecker({ version: '0.2.0', token: 'token' in extra ? extra.token : TOKEN, fetchFn, log, now: extra.now });

  it('no token: no fetch, check off', async () => {
    const f = vi.fn();
    expect(await make(f as unknown as typeof fetch, { token: undefined }).info()).toEqual({
      version: '0.2.0', updateCheck: false, latest: null, url: null, updateAvailable: false,
    });
    expect(f).not.toHaveBeenCalled();
  });

  it('reports an update and sends the ADR headers', async () => {
    const f = vi.fn(async () => ok({ tag_name: 'v0.3.0', html_url: REL }));
    expect(await make(f as unknown as typeof fetch).info()).toEqual({
      version: '0.2.0', updateCheck: true, latest: '0.3.0', url: REL, updateAvailable: true,
    });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/repos/romlugas/games-collection/releases/latest');
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h.Accept).toBe('application/vnd.github+json');
    expect(h['X-GitHub-Api-Version']).toBe('2022-11-28');
    expect(h['User-Agent']).toBeTruthy();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('no update when equal', async () => {
    const r = await make((async () => ok({ tag_name: '0.2.0', html_url: REL })) as typeof fetch).info();
    expect(r).toMatchObject({ latest: '0.2.0', updateAvailable: false });
  });

  it('falls back to the releases page for a foreign html_url', async () => {
    const r = await make((async () => ok({ tag_name: 'v0.3.0', html_url: 'https://evil.example/x' })) as typeof fetch).info();
    expect(r.url).toBe('https://github.com/romlugas/games-collection/releases');
    expect(r.updateAvailable).toBe(true);
  });

  const failures: [string, () => Promise<Response>, Record<string, unknown>][] = [
    ['401', async () => new Response('{}', { status: 401 }), { kind: 'unauthorized', status: 401 }],
    ['403', async () => new Response('{}', { status: 403 }), { kind: 'rate-limited', status: 403 }],
    ['429', async () => new Response('{}', { status: 429 }), { kind: 'rate-limited', status: 429 }],
    ['404', async () => new Response('{}', { status: 404 }), { kind: 'not-found', status: 404 }],
    ['500', async () => new Response('{}', { status: 500 }), { kind: 'http', status: 500 }],
    ['timeout', async () => { throw new DOMException('timed out', 'TimeoutError'); }, { kind: 'timeout' }],
    ['network', async () => { throw new TypeError(`fetch failed ${TOKEN}`); }, { kind: 'network' }],
    ['bad json', async () => new Response('<html>', { status: 200 }), { kind: 'bad-json' }],
    ['pre-release tag', async () => ok({ tag_name: 'v0.3.0-rc.1', html_url: REL }), { kind: 'invalid-tag' }],
    ['invalid tag', async () => ok({ tag_name: 'nightly' }), { kind: 'invalid-tag' }],
    ['non-object', async () => ok(null), { kind: 'invalid-tag' }],
  ];
  for (const [name, fn, logged] of failures) {
    it(`failure (${name}): latest null, one warn, no token in log`, async () => {
      const r = await make(fn as typeof fetch).info();
      expect(r).toEqual({ version: '0.2.0', updateCheck: true, latest: null, url: null, updateAvailable: false });
      expect(warns).toEqual([logged]);
      expect(JSON.stringify(warns)).not.toContain(TOKEN);
    });
  }

  it('caches success and failure for 24 h, then fetches again', async () => {
    for (const first of [() => ok({ tag_name: 'v0.3.0' }), () => new Response('{}', { status: 500 })]) {
      let t = 1_000;
      const f = vi.fn(async () => first());
      const c = make(f as unknown as typeof fetch, { now: () => t });
      await c.info();
      t += 24 * 3600_000 - 1;
      await c.info();
      expect(f).toHaveBeenCalledTimes(1);
      t += 1;
      await c.info();
      expect(f).toHaveBeenCalledTimes(2);
    }
  });

  it('shares one in-flight call between concurrent callers', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const f = vi.fn(async () => {
      await gate;
      return ok({ tag_name: 'v0.3.0' });
    });
    const c = make(f as unknown as typeof fetch);
    const all = Promise.all([c.info(), c.info(), c.info()]);
    release();
    const res = await all;
    expect(f).toHaveBeenCalledTimes(1);
    expect(res.every((r) => r.latest === '0.3.0')).toBe(true);
  });
});

describe('GET /api/version', () => {
  let ctx: TestContext;
  afterEach(async () => ctx?.close());

  it('check off without a token: exact shape, no fetch', async () => {
    const f = vi.fn();
    ctx = await setup({ version: '0.2.0', updateCheck: { fetchFn: f as unknown as typeof fetch } });
    const res = await ctx.app.inject('/api/version');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ version: '0.2.0', updateCheck: false, latest: null, url: null, updateAvailable: false });
    expect(f).not.toHaveBeenCalled();
  });

  it('returns the update and never the token', async () => {
    ctx = await setup({ updateCheck: { token: TOKEN, fetchFn: (async () => ok({ tag_name: 'v0.3.0', html_url: REL })) as typeof fetch } });
    const res = await ctx.app.inject('/api/version');
    expect(res.json()).toEqual({ version: '0.2.0', updateCheck: true, latest: '0.3.0', url: REL, updateAvailable: true });
    expect(res.body).not.toContain(TOKEN);
  });

  it('answers 200 with latest null on failure and logs without the token', async () => {
    let logs = '';
    const stream = new Writable({ write(c, _e, cb) { logs += c.toString(); cb(); } });
    ctx = await setup({
      logger: { level: 'warn', stream },
      updateCheck: { token: TOKEN, fetchFn: (async () => new Response('{}', { status: 403 })) as typeof fetch },
    });
    const res = await ctx.app.inject('/api/version');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ version: '0.2.0', updateCheck: true, latest: null, url: null, updateAvailable: false });
    expect(logs).toContain('update check failed');
    expect(logs).not.toContain(TOKEN);
  });

  it('requires the session when APP_PASSWORD is set', async () => {
    ctx = await setup({ appPassword: 'pw-placeholder', updateCheck: { token: TOKEN, fetchFn: (async () => ok({ tag_name: 'v0.3.0' })) as typeof fetch } });
    const res = await ctx.app.inject('/api/version');
    expect(res.statusCode).toBe(401);
    expect(res.body).not.toContain('0.2.0');
  });
});
