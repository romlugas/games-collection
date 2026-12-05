import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';

const CSP =
  "default-src 'self'; img-src 'self' data: blob: https://media.rawg.io https://images.igdb.com; style-src 'self' 'unsafe-inline'; " +
  "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

describe('security headers', () => {
  let ctx: TestContext;
  let staticDir: string;

  beforeAll(async () => {
    staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'games-spa-'));
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><div id="root"></div>');
    ctx = await setup({ staticDir });
  });
  afterAll(async () => {
    await ctx.close();
    fs.rmSync(staticDir, { recursive: true, force: true });
  });

  it('sends exactly the ADR-6 CSP on the SPA, the API, errors and fallbacks', async () => {
    for (const url of ['/', '/api/health', '/api/games/999', '/api/nope', '/some/spa/route']) {
      const res = await ctx.app.inject(url);
      expect(String(res.headers['content-security-policy']).replaceAll(';', '; ').trim(), url).toBe(CSP);
      expect(res.headers['x-content-type-options'], url).toBe('nosniff');
    }
  });

  it('does not send HSTS', async () => {
    const res = await ctx.app.inject('/api/health');
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });
});

describe('body limits', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await setup();
  });
  afterEach(async () => ctx.close());

  it('rejects a JSON body over 256 KiB with 413', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/games',
      payload: { title: 'A', platform: 'PC', status: 'owned', notes: 'x'.repeat(256 * 1024) },
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toHaveProperty('error');
  });

  it('still accepts normal JSON and a cover upload larger than 256 KiB', async () => {
    const game = await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned' });
    const file = Buffer.concat([PNG_1PX, Buffer.alloc(400 * 1024)]);
    const boundary = '----t';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="c.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      file,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/api/games/${game.id}/cover`,
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload,
    });
    expect(res.statusCode).not.toBe(413);
  });
});

describe('rate limit on metadata search', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await setup({ metadata: new FakeMetadata() });
  });
  afterEach(async () => ctx.close());

  it('returns 429 { error } after 30 requests per minute', async () => {
    for (let i = 0; i < 30; i++) {
      const ok = await ctx.app.inject('/api/metadata/search?q=zelda');
      expect(ok.statusCode).toBe(200);
    }
    const res = await ctx.app.inject('/api/metadata/search?q=zelda');
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'Too many requests, try again later' });
    expect(res.headers['retry-after']).toBeDefined();
    // Other routes are not limited.
    expect((await ctx.app.inject('/api/health')).statusCode).toBe(200);
  });
});
