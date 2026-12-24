import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HTTPMethods } from 'fastify';
import { expect, it } from 'vitest';
import { routes, scopeFor } from '../src/routePolicy.js';
import { setup } from './helpers.js';

it('classifies the complete Fastify surface including dynamic uploads, auth and the SPA', async () => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-shell-'));
  writeFileSync(join(root, 'index.html'), 'test');
  const ctx = await setup({ staticDir: root, appPassword: 'fixture-only' });
  try {
    await ctx.app.ready();
    for (const [scope, keys] of Object.entries(routes)) {
      for (const key of keys) {
        const [method, url] = key.split(' ');
        expect(scopeFor(method, url)).toBe(scope);
        expect(ctx.app.hasRoute({ method: method as HTTPMethods, url }), key).toBe(true);
        if (method === 'GET') expect(scopeFor('HEAD', url)).toBe(scope);
      }
    }
    expect(scopeFor('HEAD', '/media/:context/:name')).toBe('media');
    expect(scopeFor('GET', '/api/steam/settings')).toBe('collection');
    expect(scopeFor('GET', '/api/settings/igdb')).toBe('admin');
    expect(() => scopeFor('GET', '/api/unclassified')).toThrow('Missing Atlas route policy');
  } finally {
    await ctx.close();
    rmSync(root, { recursive: true, force: true });
  }
});
