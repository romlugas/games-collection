import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, type TestContext } from './helpers.js';

describe('SPA serving', () => {
  let ctx: TestContext;
  let staticDir: string;

  beforeAll(async () => {
    staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'games-spa-'));
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><div id="root"></div>');
    fs.mkdirSync(path.join(staticDir, 'assets'));
    fs.writeFileSync(path.join(staticDir, 'assets', 'app.js'), 'console.log(1)');
    ctx = await setup({ staticDir });
  });
  afterAll(async () => {
    await ctx.close();
    fs.rmSync(staticDir, { recursive: true, force: true });
  });

  it('serves index and assets', async () => {
    const index = await ctx.app.inject('/');
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain('id="root"');
    const asset = await ctx.app.inject('/assets/app.js');
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe('console.log(1)');
  });

  it('falls back to index.html for client routes but not for /api', async () => {
    const route = await ctx.app.inject('/games/12/edit');
    expect(route.statusCode).toBe(200);
    expect(route.headers['content-type']).toContain('text/html');
    expect(route.body).toContain('id="root"');

    const api = await ctx.app.inject('/api/unknown');
    expect(api.statusCode).toBe(404);
    expect(api.json()).toEqual({ error: 'Not found' });
  });
});
