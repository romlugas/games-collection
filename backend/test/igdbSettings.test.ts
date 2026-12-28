import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testApp as buildApp } from './helpers.js';
import { type AppOptions } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import Database from 'better-sqlite3';
import { IGDB_CREDENTIALS_FILE } from '../src/igdbSettings.js';
import { setup, type TestContext } from './helpers.js';
import { CLIENT_ID, CLIENT_SECRET, ENV_ID, ENV_SECRET, FakeIgdb, openQueue } from './igdbHelpers.js';

let ctx: TestContext | undefined;
const extra: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of extra.splice(0)) await close();
  await ctx?.close();
  ctx = undefined;
});

interface Options {
  env?: { envClientId?: string; envClientSecret?: string };
  fake?: FakeIgdb;
  fetchFn?: typeof fetch;
  appPassword?: string;
  logger?: AppOptions['logger'];
  timeoutMs?: number;
}

async function make(opts: Options = {}) {
  ctx = await setup();
  const dataDir = ctx.dataDir;
  const fake = opts.fake ?? new FakeIgdb();
  const start = async () => {
    const db = new Database(':memory:');
    const app = await buildApp({
      db,
      dataDir,
      appPassword: opts.appPassword,
      logger: opts.logger,
      igdb: { ...opts.env, client: { fetchFn: opts.fetchFn ?? fake.fetch, queue: openQueue(), timeoutMs: opts.timeoutMs } },
    });
    extra.push(async () => {
      await app.close();
      db.close();
    });
    return app;
  };
  return { app: await start(), start, fake, file: path.join(dataDir, IGDB_CREDENTIALS_FILE) };
}

type App = Awaited<ReturnType<typeof make>>['app'];
const put = (app: App, clientId = CLIENT_ID, clientSecret = CLIENT_SECRET) =>
  app.inject({ method: 'PUT', url: '/api/settings/igdb', payload: { clientId, clientSecret } });
const status = async (app: App) => (await app.inject('/api/settings/igdb')).json();
const search = (app: App) => app.inject('/api/igdb/games?q=zelda');
const env = { envClientId: ENV_ID, envClientSecret: ENV_SECRET };

describe('IGDB credentials', () => {
  it('starts off, and saving turns IGDB on without a restart', async () => {
    const { app, file } = await make();
    expect(await status(app)).toEqual({ configured: false, source: 'none', hint: null });
    expect((await app.inject('/api/health')).json().igdbEnabled).toBe(false);
    expect((await search(app)).statusCode).toBe(503);

    const res = await put(app, ` ${CLIENT_ID} `, ` ${CLIENT_SECRET} `);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ configured: true, source: 'saved', hint: 'wxyz' });
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
    expect((await app.inject('/api/health')).json().igdbEnabled).toBe(true);
    expect((await search(app)).statusCode).toBe(200);
  });

  it('keeps the saved pair after a restart; removing it falls back to the environment', async () => {
    const { app, start, fake, file } = await make({ env });
    expect(await status(app)).toEqual({ configured: true, source: 'env', hint: '1234' });
    await search(app);
    expect(fake.calls.at(-1)?.clientId).toBe(ENV_ID);
    await put(app);
    await search(app);
    expect(fake.calls.at(-1)?.clientId).toBe(CLIENT_ID);

    const again = await start();
    expect((await status(again)).source).toBe('saved');
    const tokensBefore = fake.tokens.length;
    for (let i = 0; i < 2; i++) {
      const removed = await again.inject({ method: 'DELETE', url: '/api/settings/igdb' });
      expect(removed.json()).toEqual({ configured: true, source: 'env', hint: '1234' });
    }
    expect(fs.existsSync(file)).toBe(false);
    await search(again);
    expect(fake.calls.at(-1)?.clientId).toBe(ENV_ID);
    expect(fake.tokens.length).toBe(tokensBefore + 1);
  });

  it('needs both environment variables', async () => {
    for (const half of [{ envClientId: ENV_ID }, { envClientSecret: ENV_SECRET }, { envClientId: ENV_ID, envClientSecret: '  ' }]) {
      const { app } = await make({ env: half });
      expect(await status(app)).toEqual({ configured: false, source: 'none', hint: null });
    }
    expect(loadConfig({ IGDB_CLIENT_ID: ' a ', IGDB_CLIENT_SECRET: ' ' })).toMatchObject({
      igdbClientId: 'a',
      igdbClientSecret: undefined,
    });
  });

  it('stores nothing when the pair is malformed', async () => {
    const { app, file } = await make({ env });
    for (const bad of ['short', `${'a'.repeat(29)}!`, 'a'.repeat(65)]) {
      expect((await put(app, bad)).statusCode).toBe(400);
      expect((await put(app, CLIENT_ID, bad)).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'PUT', url: '/api/settings/igdb', payload: {} })).statusCode).toBe(400);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('stores nothing when Twitch rejects the pair or fails', async () => {
    const { app, fake, file } = await make({ env });
    const rejected = await put(app, CLIENT_ID, 'w'.repeat(30));
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json()).toEqual({ error: 'Twitch rejected these credentials' });
    for (const code of [400, 401, 403]) {
      fake.tokenStatus = code;
      expect((await put(app)).statusCode).toBe(400);
    }
    fake.tokenStatus = 500;
    const failed = await put(app);
    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toEqual({ error: 'Twitch error (HTTP 500)' });
    expect(fs.existsSync(file)).toBe(false);
    expect((await status(app)).source).toBe('env');
  });

  it.each<[string, typeof fetch, string]>([
    ['unreachable', async (url) => Promise.reject(new Error(`boom ${String(url)}`)), 'Twitch is unreachable'],
    [
      'silent',
      (_url, init) =>
        new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))),
      'Twitch timed out',
    ],
  ])('answers 502 when Twitch is %s', async (_name, fetchFn, error) => {
    const { app, file } = await make({ fetchFn, timeoutMs: 20 });
    const res = await put(app);
    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({ error });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(fs.existsSync(file)).toBe(false);
  });

  it('never returns or logs the secret or the token, and never caches the status', async () => {
    const lines: string[] = [];
    const rejected = 'r'.repeat(30);
    const { app, fake } = await make({ env, logger: { level: 'trace', stream: { write: (l: string) => void lines.push(l) } } });
    const settings = [
      await put(app, CLIENT_ID, rejected),
      await put(app, CLIENT_ID, `${CLIENT_SECRET}!`),
      await app.inject({ method: 'PUT', url: '/api/settings/igdb', headers: { 'content-type': 'application/json' }, payload: `{"clientSecret":"${CLIENT_SECRET}"` }),
      await put(app),
      await app.inject('/api/settings/igdb'),
      await app.inject({ method: 'DELETE', url: '/api/settings/igdb' }),
    ];
    expect(settings.map((r) => r.statusCode)).toEqual([400, 400, 400, 200, 200, 200]);
    for (const res of settings) expect(res.headers['cache-control']).toBe('no-store');
    fake.apiStatuses = [500];
    const responses = [...settings, await search(app), await app.inject('/api/health')];
    fake.tokenStatus = 500;
    await app.inject({ method: 'DELETE', url: '/api/settings/igdb' });
    responses.push(await search(app));
    expect(responses.at(-1)!.statusCode).toBe(502);
    const secrets = [CLIENT_SECRET, ENV_SECRET, rejected, ...fake.tokens];
    expect(fake.tokens.length).toBeGreaterThan(0);
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of secrets) {
      for (const res of responses) expect(res.body).not.toContain(secret);
      expect(lines.join('')).not.toContain(secret);
    }
  });

  it.each(['not json {', '{"clientId":"only"}', 'null'])('ignores a malformed file (%s), logging a code only', async (content) => {
    const lines: string[] = [];
    const { start, file } = await make({ env, logger: { level: 'warn', stream: { write: (l: string) => void lines.push(l) } } });
    fs.writeFileSync(file, content);
    lines.length = 0;
    expect((await status(await start())).source).toBe('env');
    expect(lines.join('')).toContain('MALFORMED');
    expect(lines.join('')).not.toContain(content);
  });

  it('starts when the file cannot be read', async () => {
    const { start, file } = await make({ env });
    fs.mkdirSync(file);
    expect((await status(await start())).source).toBe('env');
  });

  it('limits PUT to 10 a minute', async () => {
    const { app } = await make();
    for (let i = 0; i < 10; i++) expect((await put(app)).statusCode).toBe(200);
    const res = await put(app);
    expect(res.statusCode).toBe(429);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('is behind the login', async () => {
    const { app, file } = await make({ appPassword: 'test-password', env });
    for (const url of ['/api/settings/igdb', '/api/igdb/games?q=a', '/api/%69gdb/games?q=a', '/api/consoles/1/igdb-suggestion']) {
      expect((await app.inject(url)).statusCode, url).toBe(401);
    }
    expect((await put(app)).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/games/1/igdb-cover', payload: { imageId: 'co1' } })).statusCode).toBe(401);
    expect(fs.existsSync(file)).toBe(false);
  });
});
