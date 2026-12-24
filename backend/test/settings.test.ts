import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testApp as buildApp } from './helpers.js';
import { type AppOptions } from '../src/app.js';
import Database from 'better-sqlite3';
import { RAWG_KEY_FILE } from '../src/rawgSettings.js';
import { createGame, FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';

const GOOD = 'a'.repeat(28) + 'wxyz';
const ENV = 'e'.repeat(28) + '1234';

/** Fake RAWG: accepts only GOOD. */
const rawgFetch: typeof fetch = async (input) => {
  const key = new URL(String(input)).searchParams.get('key');
  return key === GOOD
    ? new Response(JSON.stringify({ results: [] }), { status: 200 })
    : new Response('{}', { status: 401 });
};

let ctx: TestContext | undefined;
const extra: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of extra.splice(0)) await close();
  await ctx?.close();
  ctx = undefined;
});

async function make(opts: { envKey?: string; fetchFn?: typeof fetch; ocrUrl?: string; appPassword?: string; staticDir?: string; logger?: AppOptions['logger'] } = {}) {
  ctx = await setup();
  const dataDir = ctx.dataDir;
  const start = async () => {
    const db = new Database(':memory:');
    const app = await buildApp({
      db,
      dataDir,
      appPassword: opts.appPassword,
      staticDir: opts.staticDir,
      logger: opts.logger,
      rawg: { envKey: opts.envKey, fetchFn: opts.fetchFn ?? rawgFetch },
      ocr: { url: opts.ocrUrl },
    });
    extra.push(async () => {
      await app.close();
      db.close();
    });
    return app;
  };
  return { app: await start(), start, file: path.join(dataDir, RAWG_KEY_FILE) };
}

const put = (app: Awaited<ReturnType<typeof make>>['app'], key: string) =>
  app.inject({ method: 'PUT', url: '/api/settings/rawg', payload: { key } });

describe('RAWG key settings', () => {
  it('starts off without any key, and saving one turns metadata on without a restart', async () => {
    const { app, file } = await make();
    expect((await app.inject('/api/settings/rawg')).json()).toEqual({ configured: false, source: 'none', hint: null });
    expect((await app.inject('/api/metadata/search?q=x')).statusCode).toBe(503);

    const res = await put(app, `  ${GOOD} `);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ configured: true, source: 'saved', hint: 'wxyz' });
    expect(res.body).not.toContain(GOOD);
    expect(fs.readFileSync(file, 'utf8').trim()).toBe(GOOD);
    expect((await app.inject('/api/health')).json().metadataEnabled).toBe(true);
    expect((await app.inject('/api/metadata/search?q=x')).statusCode).toBe(200);
  });

  it('keeps the saved key after a restart, and removing it falls back to RAWG_API_KEY', async () => {
    const { app, start } = await make({ envKey: ENV });
    expect((await app.inject('/api/settings/rawg')).json()).toEqual({ configured: true, source: 'env', hint: '1234' });
    await put(app, GOOD);
    const again = await start();
    expect((await again.inject('/api/settings/rawg')).json().source).toBe('saved');
    const removed = await again.inject({ method: 'DELETE', url: '/api/settings/rawg' });
    expect(removed.json()).toEqual({ configured: true, source: 'env', hint: '1234' });
  });

  it('the saved key wins over RAWG_API_KEY on outbound calls, and removal applies at once', async () => {
    const used: (string | null)[] = [];
    const { app, file } = await make({
      envKey: ENV,
      fetchFn: async (input) => {
        used.push(new URL(String(input)).searchParams.get('key'));
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      },
    });
    const search = async () => {
      await app.inject('/api/metadata/search?q=x');
      return used.at(-1);
    };
    expect(await search()).toBe(ENV);
    await put(app, GOOD);
    expect(await search()).toBe(GOOD);
    await app.inject({ method: 'DELETE', url: '/api/settings/rawg' });
    expect(await search()).toBe(ENV);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('turns metadata off again when the only key is removed; removing twice is fine', async () => {
    const { app } = await make();
    await put(app, GOOD);
    const game = await createGame(app, { title: 'A', platform: 'PC', status: 'owned' });
    for (let i = 0; i < 2; i++) {
      const res = await app.inject({ method: 'DELETE', url: '/api/settings/rawg' });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ configured: false, source: 'none', hint: null });
    }
    expect((await app.inject('/api/health')).json().metadataEnabled).toBe(false);
    for (const url of ['/api/metadata/search?q=x', '/api/%6Detadata/search?q=x', '/api/%6Detadata/games/1']) {
      expect((await app.inject(url)).statusCode, url).toBe(503);
    }
    expect((await app.inject({ method: 'POST', url: `/api/games/${game.id}/refresh-metadata` })).statusCode).toBe(503);
  });

  it('writes the file with mode 0600, replaces it atomically and leaves no temporary file', async () => {
    const other = 'c'.repeat(32);
    const { app, file } = await make({ fetchFn: async () => new Response('{}', { status: 200 }) });
    fs.writeFileSync(`${file}.tmp`, 'left over', { mode: 0o644 });
    for (const key of [GOOD, other]) {
      expect((await put(app, key)).statusCode).toBe(200);
      expect(fs.readFileSync(file, 'utf8')).toBe(`${key}\n`);
      if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
      expect(fs.existsSync(`${file}.tmp`)).toBe(false);
    }
  });

  it('starts without the saved key when the file cannot be read', async () => {
    const { start, file } = await make({ envKey: ENV });
    fs.mkdirSync(file); // reading a directory fails with EISDIR, also when tests run as root
    const app = await start();
    expect((await app.inject('/api/settings/rawg')).json().source).toBe('env');
  });

  it('gives no hint for a very short RAWG_API_KEY', async () => {
    const { app } = await make({ envKey: 'abcd' });
    expect((await app.inject('/api/settings/rawg')).json()).toEqual({ configured: true, source: 'env', hint: null });
  });

  it('never caches the status and never sends the key back or logs it', async () => {
    const lines: string[] = [];
    const rejected = 'r'.repeat(32);
    const { app } = await make({
      envKey: ENV,
      logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } },
    });
    const responses = [
      await put(app, rejected),
      await put(app, `${GOOD}!`),
      await app.inject({ method: 'PUT', url: '/api/settings/rawg', headers: { 'content-type': 'application/json' }, payload: `{"key":"${GOOD}"` }),
      await app.inject({ method: 'PUT', url: '/api/settings/rawg', headers: { 'content-type': 'text/plain' }, payload: GOOD }),
      await put(app, GOOD),
      await app.inject('/api/settings/rawg'),
      await app.inject('/api/metadata/search?q=x'),
      await app.inject('/api/health'),
      await app.inject({ method: 'DELETE', url: '/api/settings/rawg' }),
    ];
    expect(responses.map((r) => r.statusCode)).toEqual([400, 400, 400, 400, 200, 200, 200, 200, 200]);
    for (const res of responses) {
      for (const key of [GOOD, ENV, rejected]) expect(res.body).not.toContain(key);
    }
    for (const i of [4, 5, 8]) expect(responses[i].headers['cache-control']).toBe('no-store');
    expect(lines.length).toBeGreaterThan(0);
    for (const key of [GOOD, ENV, rejected]) expect(lines.join('')).not.toContain(key);
  });

  it('does not log the key when saving fails on the server side', async () => {
    const lines: string[] = [];
    const { app, file } = await make({ logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } } });
    fs.mkdirSync(path.join(file, 'in-the-way'), { recursive: true }); // the rename over it fails
    const res = await put(app, GOOD);
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Internal server error' });
    expect(lines.join('')).toContain('request failed');
    expect(lines.join('')).not.toContain(GOOD);
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
    expect((await app.inject('/api/settings/rawg')).json().configured).toBe(false);
  });

  it('does not serve the key file over HTTP', async () => {
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'games-spa-'));
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><div id="root"></div>');
    extra.push(async () => fs.rmSync(staticDir, { recursive: true, force: true }));
    const { app, file } = await make({ staticDir });
    await put(app, GOOD);
    expect(fs.existsSync(file)).toBe(true);
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as { port: number };
    // node:http sends the path as written; fetch and inject() would resolve the `..` first.
    const get = (url: string) =>
      new Promise<string>((resolve, reject) => {
        http
          .get({ host: '127.0.0.1', port, path: url, agent: false }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => (body += chunk));
            res.on('end', () => resolve(body));
          })
          .on('error', reject);
      });
    const paths = [
      '/rawg-key',
      '/data/rawg-key',
      '/covers/rawg-key',
      '/covers/../rawg-key',
      '/covers/%2e%2e/rawg-key',
      '/covers/..%2frawg-key',
      '/covers/%2e%2e%2frawg-key',
      '/covers/..%5crawg-key',
      '/covers//../rawg-key',
      '/covers/%252e%252e/rawg-key',
      '/../rawg-key',
      '/%2e%2e/rawg-key',
      '/api/settings/rawg-key',
    ];
    for (const url of paths) expect(await get(url), url).not.toContain(GOOD);
  });

  it('limits PUT to 10 requests a minute', async () => {
    const { app } = await make();
    for (let i = 0; i < 10; i++) expect((await put(app, GOOD)).statusCode).toBe(200);
    const res = await put(app, GOOD);
    expect(res.statusCode).toBe(429);
    expect(res.json()).toHaveProperty('error');
  });

  it('stores nothing when the key is malformed, rejected, or RAWG is unreachable', async () => {
    const { app, file } = await make();
    const bad = await put(app, 'not a key!');
    expect(bad.statusCode).toBe(400);
    expect(bad.body).not.toContain('not a key');
    const rejected = await put(app, 'b'.repeat(32));
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json().error).toBe('RAWG rejected this key');
    expect(fs.existsSync(file)).toBe(false);

    const down = await make({ fetchFn: async () => Promise.reject(new Error(`boom ${GOOD}`)) });
    const res = await put(down.app, GOOD);
    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({ error: 'RAWG is unreachable' });
    expect(fs.existsSync(down.file)).toBe(false);
  });

  it.each([
    [403, 400, 'RAWG rejected this key'],
    [500, 502, 'Metadata provider error (HTTP 500)'],
  ])('RAWG answering %i refuses the key and writes nothing', async (rawgStatus, status, error) => {
    const { app, file } = await make({ fetchFn: async () => new Response('{}', { status: rawgStatus }) });
    const res = await put(app, GOOD);
    expect(res.statusCode).toBe(status);
    expect(res.json()).toEqual({ error });
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
    expect((await app.inject('/api/settings/rawg')).json()).toEqual({ configured: false, source: 'none', hint: null });
  });

  it.each([
    ['succeeds', 200],
    ['fails', 500],
  ])('removing the key while a RAWG request is in flight: it %s, the next one uses RAWG_API_KEY', async (_name, status) => {
    const used: (string | null)[] = [];
    let hold = false;
    let release = (): void => undefined;
    let started = (): void => undefined;
    const inFlight = new Promise<void>((resolve) => (started = resolve));
    const { app, file } = await make({
      envKey: ENV,
      fetchFn: async (input) => {
        used.push(new URL(String(input)).searchParams.get('key'));
        if (hold) {
          hold = false;
          started();
          await new Promise<void>((resolve) => (release = resolve));
          return new Response(JSON.stringify({ results: [] }), { status });
        }
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      },
    });
    await put(app, GOOD);

    hold = true;
    // `then` sends the request now; inject() alone is lazy.
    const pending = app.inject('/api/metadata/search?q=x').then((res) => res);
    await inFlight;
    expect((await app.inject({ method: 'DELETE', url: '/api/settings/rawg' })).statusCode).toBe(200);
    expect(fs.existsSync(file)).toBe(false);
    release();

    const res = await pending;
    expect(res.statusCode).toBe(status === 200 ? 200 : 502);
    expect(res.json()).toEqual(status === 200 ? { results: [] } : { error: 'Metadata provider error (HTTP 500)' });
    expect(used.at(-1)).toBe(GOOD);
    expect((await app.inject('/api/metadata/search?q=y')).statusCode).toBe(200);
    expect(used.at(-1)).toBe(ENV);
  });

  it('photo import picks up a key saved in Settings without a restart', async () => {
    const ocr = http.createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ candidates: [{ text: 'God of War', confidence: 0.9, platformHint: null }] }));
      });
    });
    await new Promise<void>((resolve) => ocr.listen(0, '127.0.0.1', resolve));
    extra.push(
      () =>
        new Promise<void>((resolve) => {
          ocr.closeAllConnections();
          ocr.close(() => resolve());
        }),
    );
    const searched: (string | null)[] = [];
    const { app } = await make({
      ocrUrl: `http://127.0.0.1:${(ocr.address() as { port: number }).port}`,
      fetchFn: async (input) => {
        const url = new URL(String(input));
        if (url.searchParams.has('search')) searched.push(url.searchParams.get('key'));
        return new Response(JSON.stringify({ results: [{ id: 1, name: 'God of War' }] }), { status: 200 });
      },
    });
    const analyse = async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/import/photo',
        headers: { 'content-type': 'multipart/form-data; boundary=----settingstest' },
        payload: Buffer.concat([
          Buffer.from('------settingstest\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'),
          PNG_1PX,
          Buffer.from('\r\n------settingstest--\r\n'),
        ]),
      });
      expect(res.statusCode).toBe(200);
      return res.json().candidates[0];
    };

    expect(await analyse()).toMatchObject({ matches: [], preselected: false });
    expect(searched).toEqual([]);
    await put(app, GOOD);
    expect(await analyse()).toMatchObject({ matches: [{ rawgId: 1, title: 'God of War' }], preselected: true });
    expect(searched).toEqual([GOOD]);
  });

  it('is behind the login', async () => {
    const { app, file } = await make({ appPassword: 'test-password' });
    expect((await app.inject('/api/settings/rawg')).statusCode).toBe(401);
    expect((await put(app, GOOD)).statusCode).toBe(401);
    expect((await app.inject({ method: 'DELETE', url: '/api/settings/rawg' })).statusCode).toBe(401);
    expect((await app.inject('/api/%73ettings/rawg')).statusCode).toBe(401);
    expect(fs.existsSync(file)).toBe(false);

    const login = await app.inject({ method: 'POST', url: '/api/login', payload: { login: 'owner', password: 'test-password' } });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    expect((await app.inject({ url: '/api/settings/rawg', headers: { cookie, 'x-atlas-context':login.json().contextId } })).statusCode).toBe(200);
  });

  it('an injected metadata provider still counts as configured', async () => {
    ctx = await setup({ metadata: new FakeMetadata() });
    expect((await ctx.app.inject('/api/settings/rawg')).json()).toEqual({ configured: true, source: 'env', hint: null });
  });
});
