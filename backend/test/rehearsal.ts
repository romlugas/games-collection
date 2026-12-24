import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app.js';
import { makeCandidate } from '../src/maintenance/candidate.js';
import { verifyCopy, inspectCopy } from '../src/maintenance/inventory.js';
import { activate, openInstance } from '../src/maintenance/instance.js';
import { legacyFixture } from './legacyFixture.js';

// Only generated fixtures are accepted. The optional argument contains old
// compiled application code, never a data path.
const legacyDir = process.argv[2];
assert(legacyDir, 'Pass the compiled backend/dist directory of the v19 checkout.');
const load = (name: string) => import(pathToFileURL(resolve(legacyDir, name + '.js')).href);
const oldApp = await load('app');
const oldDB = await load('db');
function bytes(dir: string): number {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entry) => {
    const file = join(dir, entry.name);
    return total + (entry.isDirectory() ? bytes(file) : fs.statSync(file).size);
  }, 0);
}

for (const version of [7, 8, 12] as const) {
  const f = legacyFixture(version);
  try {
    const backup = join(f.root, 'backup'),
      target = join(f.root, 'candidate'),
      restore = join(f.root, 'rollback');
    const before = inspectCopy(f.dir);
    fs.cpSync(f.dir, backup, { recursive: true });
    assert(verifyCopy(backup, before));
    const owner = { login: 'Test', password: randomUUID() };
    const wall = Date.now();
    const start = performance.now();
    const { report } = await makeCandidate({ directory: f.dir, manifest: before }, target, async () => owner);
    assert(verifyCopy(target, before));
    activate(target, report);
    const db = openInstance(target);
    const api = await buildApp({ db, dataDir: target });
    let games, stats;
    try {
      const headers = { origin: 'http://localhost', 'x-atlas-protocol': '20' };
      const login = await api.inject({ method: 'POST', url: '/api/login', payload: owner, headers });
      assert.equal(login.statusCode, 200);
      const h = {
        ...headers,
        cookie: String(login.headers['set-cookie']).split(';')[0],
        'x-atlas-context': login.json().contextId,
      };
      games = (await api.inject({ url: '/api/games', headers: h })).json().items;
      stats = (
        await api.inject({ url: '/api/virtual/stats?store=Steam&from=1&to=10000', headers: h })
      ).json();
      assert(games.length && stats.totals);
    } finally {
      await api.close();
      db.close();
    }
    const migrated = performance.now();
    fs.cpSync(backup, restore, { recursive: true });
    assert(verifyCopy(restore, before));
    const old = oldDB.openDatabase(join(restore, 'games.db'));
    const restored = await oldApp.buildApp({ db: old, dataDir: restore });
    try {
      const list = (await restored.inject('/api/games')).json();
      assert.deepEqual(
        games.map((g: { id: number }) => g.id),
        list.items.map((g: { id: number }) => g.id),
      );
      const prior = (await restored.inject('/api/virtual/stats?store=Steam&from=1&to=10000')).json();
      // Schema 7/8 had no Steam history. Each independent upgrade starts
      // coverage at its own wall-clock time. Compare every preexisting value.
      if (version < 12) {
        for (const result of [stats, prior]) {
          const since = result.activity.library.since;
          assert(since >= wall && since <= Date.now());
          assert.equal(result.totals.owned, 0);
          assert.deepEqual(result.activity.library.points, []);
          result.activity.library.since = 'first-upgrade-time';
        }
      }
      assert.deepEqual(stats, prior);
    } finally {
      await restored.close();
      old.close();
    }
    const restoredAt = performance.now();
    assert(verifyCopy(f.dir, before) && verifyCopy(backup, before));
    console.log(
      JSON.stringify({
        version,
        unchanged: true,
        statsMatch: true,
        rollback: true,
        sourceBytes: bytes(f.dir),
        candidateBytes: bytes(target),
        migrationMs: Math.round(migrated - start),
        restoreMs: Math.round(restoredAt - migrated),
      }),
    );
  } finally {
    f.cleanup();
  }
}
