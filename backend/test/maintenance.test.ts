import fs from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { migrate, openDatabase } from '../src/db.js';
import { run } from '../src/maintenance/cli.js';
import { inspectCopy } from '../src/maintenance/inventory.js';
import { supported, type LegacyVersion } from '../src/maintenance/source.js';
import { startupBlock } from '../src/maintenance/startup.js';
import { hashPassword, PasswordBusy, verifyPassword } from '../src/password.js';
import { legacyFixture } from './legacyFixture.js';

const cleanup: (() => void)[] = [];
function fixture(version: LegacyVersion = 12, auth = true) {
  const snapshot = legacyFixture(version, auth);
  cleanup.push(snapshot.cleanup);
  return snapshot;
}
afterEach(() => {
  for (const remove of cleanup.splice(0)) remove();
});

function change(file: string, sql: string) {
  const db = new Database(file);
  try { db.exec(sql); } finally { db.close(); }
}

function tree(dir: string) {
  return fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort().map(key => {
    const file = join(dir, key);
    const stat = fs.lstatSync(file);
    return [key, stat.mtimeMs, stat.isFile() && fs.readFileSync(file).toString('base64')];
  });
}

async function cli(...args: string[]) {
  let output = '';
  const status = await run(args, message => { output += message; });
  return { status, output };
}

describe('V20 offline inventory', () => {
  for (const v of supported) {
    it('replays the schema ' + v + ' fixtures with and without a shared login without changing either source', async () => {
      const first = fixture(v, true);
      const second = fixture(v, false);
      const before = tree(first.dir);
      for (const copy of [first, second]) {
        const config = loadConfig({ DATA_DIR: copy.dir, APP_PASSWORD: copy.appPassword });
        expect(config).not.toHaveProperty('appPassword');
        expect(startupBlock(config.dataDir)).toBe('migration-required');
      }
      const result = await cli('inspect', '--copy', first.dir);
      expect(result.status).toBe(0);
      expect(result.output).not.toMatch(/Fixture|EXAMPLE|Private note|key|76561198|\.png|passphrase|credentials/);
      const report = JSON.parse(result.output);
      expect(report).toEqual(inspectCopy(second.dir));
      expect(report).toMatchObject({ schema: v, ok: true, games: { owned: 1, wishlist: 1 },
        consoles: { owned: 1, wishlist: 1 }, media: { count: v === 7 ? 3 : 6, missing: 0, unreferenced: 0 } });
      expect(Object.keys(report.tables)).toHaveLength(v === 12 ? 8 : 2);
      expect(report.amounts).toEqual({ consoles: { paid: 12500, value: null },
        games: v === 7 ? null : { paid: 100, value: 240, minutes: 120 },
        virtual: v === 12 ? { minutes: 102 } : null });
      const manifest = join(first.root, 'manifest.json');
      fs.writeFileSync(manifest, result.output);
      expect((await cli('verify', '--copy', first.dir, '--against', manifest)).status).toBe(0);
      expect(tree(first.dir)).toEqual(before);
    });
  }

  for (const [label, sql] of [
    ['note', "UPDATE games SET notes='Edited' WHERE id=1"],
    ['transferred reading', 'UPDATE virtual_playtime_samples SET appId=8 WHERE observationId=\'reading-2\''],
    ['moved event', 'UPDATE virtual_library_changes SET at=42 WHERE at=25'],
    ['report', "UPDATE steam_history SET message='changed'"],
    ['sequence', "UPDATE sqlite_sequence SET seq=43 WHERE name='games'"],
  ]) {
    it('detects changed ' + label + ' at constant row counts', async () => {
      const copy = fixture();
      const manifest = join(copy.root, 'before.json');
      const before = inspectCopy(copy.dir);
      fs.writeFileSync(manifest, JSON.stringify(before));
      change(copy.file, sql);
      const counts = (report: typeof before) => Object.values(report.tables).map(t => t.rows);
      expect(counts(inspectCopy(copy.dir))).toEqual(counts(before));
      expect(await cli('verify', '--copy', copy.dir, '--against', manifest)).toEqual({ status: 1, output: '{"matches":false}' });
    });
  }

  it('detects a changed file of identical size, a missing photo and an orphan without deleting it', async () => {
    const { dir, covers, root } = fixture();
    const before = inspectCopy(dir);
    const manifest = join(root, 'report.json');
    fs.writeFileSync(manifest, JSON.stringify(before));
    const file = join(covers, 'back.png');
    const data = fs.readFileSync(file);
    data[0] ^= 1;
    fs.writeFileSync(file, data);
    expect(inspectCopy(dir).media.bytes).toBe(before.media.bytes);
    expect((await cli('verify', '--copy', dir, '--against', manifest)).status).toBe(1);
    fs.renameSync(file, join(covers, 'unused.png'));
    const result = await cli('inspect', '--copy', dir);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.output).media).toMatchObject({ missing: 1, unreferenced: 1 });
    expect(fs.existsSync(join(covers, 'unused.png'))).toBe(true);
  });

  it('checks saved service credentials without returning secrets or accepting a corrupt manifest', async () => {
    const { dir, root } = fixture();
    const manifest = join(root, 'report.json');
    const report = (await cli('inspect', '--copy', dir)).output;
    fs.writeFileSync(manifest, report);
    fs.writeFileSync(join(dir, 'rawg-key'), 'other-private-value');
    expect((await cli('verify', '--copy', dir, '--against', manifest)).status).toBe(1);
    fs.writeFileSync(manifest, 'malformed confidential document');
    const invalid = await cli('verify', '--copy', dir, '--against', manifest);
    expect(invalid.status).toBe(1);
    expect(invalid.output).not.toMatch(/confidential|private-value/);
  });

  it('rejects divergent structures, invalid foreign keys and nonlocal references', () => {
    const copy = fixture();
    change(copy.file, 'ALTER TABLE games ADD COLUMN unexpected TEXT');
    expect(() => inspectCopy(copy.dir)).toThrow('SCHEMA_MISMATCH');
    const broken = fixture();
    change(broken.file, 'PRAGMA foreign_keys=OFF; UPDATE virtual_playtime_samples SET appId=77');
    expect(() => inspectCopy(broken.dir)).toThrow('FOREIGN_KEY_ERROR');
    const invalid = fixture();
    change(invalid.file, "UPDATE games SET cover_url='/covers/../rawg-key'");
    expect(() => inspectCopy(invalid.dir)).toThrow('INVALID_MEDIA_REFERENCE');
  });

  it('reads committed WAL rows without writing a shared memory file at the source', () => {
    const source = fixture();
    const snapshot = fixture();
    const db = new Database(source.file);
    try {
      db.pragma('wal_autocheckpoint=0');
      db.exec("UPDATE games SET notes='Uncheckpointed'");
      for (const suffix of ['', '-wal']) fs.copyFileSync(source.file + suffix, snapshot.file + suffix);
      const before = tree(snapshot.dir);
      expect(startupBlock(snapshot.dir)).toBe('inspect-offline');
      const report = inspectCopy(snapshot.dir);
      expect(tree(snapshot.dir)).toEqual(before);
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.close();
      expect(report).toEqual(inspectCopy(source.dir));
    } finally {
      if (db.open) db.close();
    }
  });

  it('refuses symlinks in media and does not print filesystem details', async () => {
    const copy = fixture();
    fs.symlinkSync(join(copy.dir, 'rawg-key'), join(copy.covers, 'private.png'));
    expect(await cli('inspect', '--copy', copy.dir)).toEqual({
      status: 1, output: '{"ok":false,"error":"MISSING_OR_UNSAFE_FILE"}',
    });
  });
});

describe('V20 startup and CLI guard', () => {
  it('does not create directories or databases for an incorrect mount', async () => {
    const copy = fixture();
    const missing = join(copy.root, 'not-mounted');
    for (const path of [missing, copy.root]) {
      expect(startupBlock(path)).toBe('wrong-volume');
      expect((await cli('inspect', '--copy', path)).status).toBe(1);
      expect(() => openDatabase(join(path, 'games.db'))).toThrow();
    }
    expect(fs.readdirSync(copy.root)).toEqual(['snapshot']);
  });

  it('fails closed on empty, damaged, future and partial databases', async () => {
    const copy = fixture();
    change(copy.file, 'PRAGMA user_version=14');
    const before = tree(copy.dir);
    expect(startupBlock(copy.dir)).toBe('unknown-schema');
    expect((await cli('inspect', '--copy', copy.dir)).status).toBe(1);
    expect(tree(copy.dir)).toEqual(before);
    for (const data of ['', 'not a database']) {
      fs.writeFileSync(copy.file, data);
      expect(startupBlock(copy.dir)).toBe('unreadable');
      expect((await cli('inspect', '--copy', copy.dir)).status).toBe(1);
      expect(fs.readFileSync(copy.file, 'utf8')).toBe(data);
    }
  });

  it('does not implicitly migrate on open or accept a lower or unimplemented target', () => {
    const copy = fixture(7);
    expect(() => openDatabase(copy.file)).toThrow('Offline migration required');
    const db = new Database(copy.file, { readonly: true });
    try {
      for (const version of [6, 13, -1, 7.5]) expect(() => migrate(db, version)).toThrow('Unsupported');
      expect(db.pragma('user_version', { simple: true })).toBe(7);
    } finally { db.close(); }
  });

  it('rejects implicit paths, passwords on the command line and writes without a separate target', async () => {
    const copy = fixture();
    const initial = tree(copy.dir);
    expect((await cli('inspect')).status).toBe(64);
    expect((await cli('inspect', '--copy', copy.dir, '--password', 'SECRET')).output).not.toContain('SECRET');
    for (const op of ['activate', 'recover']) expect((await cli(op, '--copy', copy.dir)).status).toBe(78);
    for (const op of ['init', 'migrate']) expect((await cli(op, '--copy', copy.dir)).status).toBe(64);
    expect(tree(copy.dir)).toEqual(initial);
  });
});

it('uses salted Argon2id and bounds concurrent password jobs', async () => {
  const password = 'fictitious-🪐-phrase';
  const jobs = Promise.all([hashPassword(password), hashPassword(password)]);
  await expect(hashPassword(password)).rejects.toBeInstanceOf(PasswordBusy);
  const [a, b] = await jobs;
  expect(a).not.toEqual(b);
  expect(a).toContain('$argon2id$v=19$m=19456,t=2,p=1$');
  expect(a).not.toContain(password);
  expect(await verifyPassword(a, password)).toBe(true);
  expect(await verifyPassword(a, password + ' ')).toBe(false);
  expect(await verifyPassword('malformed', password)).toBe(false);
});
