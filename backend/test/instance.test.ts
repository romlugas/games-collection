import fs from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { makeCandidate } from '../src/maintenance/candidate.js';
import { activate, openInstance, recover } from '../src/maintenance/instance.js';
import { inspectCopy, verifyCopy } from '../src/maintenance/inventory.js';
import { verifyPassword } from '../src/password.js';
import { legacyFixture } from './legacyFixture.js';

it.each([true, false])(
  'guards activation, restart, administrator recovery and cold restore, migrated=%s',
  async (migrate) => {
    const f = legacyFixture(12, true);
    try {
      const manifest = inspectCopy(f.dir);
      const dir = join(f.root, 'destination');
      const credentials = { login: 'Owner', password: 'only-a-fixture' };
      const { report } = await makeCandidate(
        migrate ? { directory: f.dir, manifest } : null,
        dir,
        async () => credentials,
      );
      expect(() => openInstance(dir)).toThrow();
      expect(() => activate(dir, manifest)).toThrow();
      const db = openInstance(dir, true);
      const app = await buildApp({ db, validation: true, dataDir: dir });
      try {
        const headers = { origin: 'http://localhost', 'x-atlas-protocol': '20' };
        const login = await app.inject({ url: '/api/login', method: 'POST', headers, payload: credentials });
        expect(login.statusCode, login.body).toBe(200);
        const h = {
          ...headers,
          cookie: String(login.headers['set-cookie']).split(';')[0],
          'x-atlas-context': login.json().contextId,
          'x-atlas-csrf': login.json().csrfToken,
        };
        expect((await app.inject({ url: '/api/games', headers: h })).statusCode).toBe(200);
        expect(
          (await app.inject({ url: '/api/games', method: 'POST', headers: h, payload: {} })).statusCode,
        ).toBe(403);
        expect(db.prepare('SELECT count(*) FROM main.sessions').pluck().get()).toBe(0);
      } finally {
        await app.close();
        db.close();
      }
      expect(verifyCopy(dir, report)).toBe(true);
      activate(dir, report);
      expect(() => activate(dir, report)).toThrow();
      const live = openInstance(dir);
      live.close();
      await recover(dir, async () => ({ ...credentials, password: 'replacement' }));
      const reboot = openInstance(dir);
      try {
        const hash = reboot.prepare('SELECT password_hash FROM users').pluck().get() as string;
        expect(await verifyPassword(hash, 'replacement')).toBe(true);
      } finally {
        reboot.close();
      }
      const restored = join(f.root, 'restored-v19');
      fs.cpSync(f.dir, restored, { recursive: true });
      expect(verifyCopy(restored, manifest)).toBe(true);
      expect(verifyCopy(f.dir, manifest)).toBe(true);
      expect(() => openInstance(restored)).toThrow();
    } finally {
      f.cleanup();
    }
  },
);
