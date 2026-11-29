import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, setup, type TestContext } from './helpers.js';

const PW = 'test-password-placeholder';

function sessionCookie(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers['set-cookie'];
  const line = (Array.isArray(raw) ? raw[0] : String(raw)) as string;
  return line.split(';')[0];
}

describe('auth disabled', () => {
  for (const appPassword of [undefined, '']) {
    it(`behaves as before when APP_PASSWORD is ${appPassword === undefined ? 'unset' : 'empty'}`, async () => {
      const ctx = await setup({ appPassword });
      try {
        expect((await ctx.app.inject('/api/session')).json()).toEqual({ authRequired: false, authenticated: false });
        expect((await ctx.app.inject('/api/games')).statusCode).toBe(200);
        expect((await ctx.app.inject({ method: 'POST', url: '/api/login', payload: { password: 'x' } })).statusCode).toBe(404);
      } finally {
        await ctx.close();
      }
    });
  }
});

describe('auth enabled', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await setup({ appPassword: PW });
  });
  afterEach(async () => ctx.close());

  const login = (password: unknown, extra: Record<string, unknown> = {}) =>
    ctx.app.inject({ method: 'POST', url: '/api/login', payload: { password }, ...extra });

  it('reports the session state and keeps health public', async () => {
    expect((await ctx.app.inject('/api/session')).json()).toEqual({ authRequired: true, authenticated: false });
    expect((await ctx.app.inject('/api/health')).statusCode).toBe(200);
  });

  it('rejects a wrong password and sets no cookie', async () => {
    const res = await login('nope');
    expect(res.statusCode).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect((await login('')).statusCode).toBe(401);
    expect((await ctx.app.inject({ method: 'POST', url: '/api/login', payload: {} })).statusCode).toBe(400);
  });

  it('logs in with the right password and sets a hardened cookie', async () => {
    const res = await login(PW);
    expect(res.statusCode).toBe(204);
    const line = String(res.headers['set-cookie']);
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=Strict/i);
    expect(line).toMatch(/Path=\//);
    expect(line).toMatch(/Max-Age=2592000/);
    expect(line).not.toMatch(/Secure/i);
    expect(line).not.toContain(PW);

    const cookie = sessionCookie(res);
    const session = await ctx.app.inject({ url: '/api/session', headers: { cookie } });
    expect(session.json()).toEqual({ authRequired: true, authenticated: true });
    expect((await ctx.app.inject({ url: '/api/games', headers: { cookie } })).statusCode).toBe(200);
  });

  it('adds Secure when the request is HTTPS behind a trusted proxy', async () => {
    const proxied = await (await import('./helpers.js')).setup({ appPassword: PW, trustProxy: true });
    try {
      const res = await proxied.app.inject({
        method: 'POST', url: '/api/login', payload: { password: PW }, headers: { 'x-forwarded-proto': 'https' },
      });
      expect(String(res.headers['set-cookie'])).toMatch(/Secure/i);
      const plain = await proxied.app.inject({ method: 'POST', url: '/api/login', payload: { password: PW } });
      expect(String(plain.headers['set-cookie'])).not.toMatch(/Secure/i);
    } finally {
      await proxied.close();
    }
  });

  it('protects every other /api route and /covers without a valid session', async () => {
    const game = await ctx.app.inject({ url: '/api/games' });
    expect(game.statusCode).toBe(401);
    expect(game.json()).toEqual({ error: 'Unauthorized' });
    for (const [method, url] of [
      ['GET', '/api/games/1'], ['POST', '/api/games'], ['DELETE', '/api/games/1'],
      ['GET', '/api/metadata/search?q=a'], ['GET', '/api/nope'], ['GET', '/covers/1.png'],
    ] as const) {
      const res = await ctx.app.inject({ method, url });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
      expect(res.json()).toEqual({ error: 'Unauthorized' });
    }
  });

  it('rejects forged, tampered and unsigned cookies', async () => {
    const good = sessionCookie(await login(PW));
    const value = good.split('=')[1];
    for (const cookie of [
      'session=authenticated', 'session=authenticated.forged', `${good}x`,
      `session=${value.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))}`, 'session=',
    ]) {
      expect((await ctx.app.inject({ url: '/api/games', headers: { cookie } })).statusCode, cookie).toBe(401);
    }
  });

  it('logout clears the cookie', async () => {
    const cookie = sessionCookie(await login(PW));
    const res = await ctx.app.inject({ method: 'POST', url: '/api/logout', headers: { cookie } });
    expect(res.statusCode).toBe(204);
    const line = String(res.headers['set-cookie']);
    expect(line).toMatch(/^session=;/);
    expect(line).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('invalidates old cookies when APP_PASSWORD changes', async () => {
    const cookie = sessionCookie(await login(PW));
    const other = await setup({ appPassword: 'a-different-placeholder' });
    try {
      expect((await other.app.inject({ url: '/api/games', headers: { cookie } })).statusCode).toBe(401);
      expect((await other.app.inject({ url: '/api/session', headers: { cookie } })).json().authenticated).toBe(false);
    } finally {
      await other.close();
    }
  });

  it('does not let percent-encoded paths bypass the gate', async () => {
    fs.mkdirSync(path.join(ctx.dataDir, 'covers'), { recursive: true });
    fs.writeFileSync(path.join(ctx.dataDir, 'covers', 'secret.jpg'), 'img');
    const authed = sessionCookie(await login(PW));
    expect((await ctx.app.inject({ url: '/covers/secret.jpg', headers: { cookie: authed } })).statusCode).toBe(200);
    for (const url of ['/%61pi/games', '/api/%67ames', '/%63overs/secret.jpg', '/covers/%73ecret.jpg', '/%41pi/games', '//api/games', '/%2e/api/games']) {
      const res = await ctx.app.inject(url);
      expect([url, res.statusCode]).not.toEqual([url, 200]);
      if (!url.startsWith('/%41') && !url.startsWith('/%2e') && !url.startsWith('//')) expect([url, res.statusCode]).toEqual([url, 401]);
    }
    expect((await ctx.app.inject('/api/%')).statusCode).toBe(400);
  });

  it('rate limits login to 5 attempts per minute', async () => {
    for (let i = 0; i < 5; i++) expect((await login('wrong')).statusCode).toBe(401);
    const res = await login(PW);
    expect(res.statusCode).toBe(429);
    expect(res.json()).toHaveProperty('error');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('does not log the password or cookie', async () => {
    const lines: string[] = [];
    const logged = await (await import('./helpers.js')).setup({ appPassword: PW, logger: { level: 'trace', stream: { write: (s: string) => void lines.push(s) } } });
    try {
      const res = await logged.app.inject({ method: 'POST', url: '/api/login', payload: { password: PW } });
      const cookie = sessionCookie(res);
      await logged.app.inject({ url: '/api/games', headers: { cookie } });
      const all = lines.join('');
      expect(all).not.toContain(PW);
      expect(all).not.toContain(cookie.split('=')[1]);
    } finally {
      await logged.close();
    }
  });
});
