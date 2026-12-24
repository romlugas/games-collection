import fs from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, expect, it, vi } from 'vitest';
import { legacyFixture } from './legacyFixture.js';
import { makeCandidate } from '../src/maintenance/candidate.js';
import { convert } from '../src/maintenance/convert.js';
import { businessTables, inspectCopy, verifyCopy } from '../src/maintenance/inventory.js';
import { startupBlock } from '../src/maintenance/startup.js';
import { supported, type LegacyVersion } from '../src/maintenance/source.js';
import { hashPassword, verifyPassword } from '../src/password.js';

const cleanup: Array<() => void> = [];
afterEach(() => {
  for (const remove of cleanup.splice(0)) remove();
});
const credentials = { login: '  Éloïse  ', password: 'a fictional passphrase 🚀' };
function setup(version: LegacyVersion = 12) {
  const snapshot = legacyFixture(version);
  cleanup.push(snapshot.cleanup);
  const target = join(snapshot.root, 'candidate');
  const source = { directory: snapshot.dir, manifest: inspectCopy(snapshot.dir) };
  const ask = vi.fn(async () => credentials);
  return { ...snapshot, source, target, ask, run: () => makeCandidate(source, target, ask) };
}

function contents(directory: string) {
  return fs.readdirSync(directory, { recursive: true, encoding: 'utf8' }).sort().map(key => {
    const file = join(directory, key);
    return [key, fs.statSync(file).isFile() ? fs.readFileSync(file).toString('base64') : null];
  });
}

for (const version of supported) {
  it('converts schema ' + version + ' offline, verifies both projections and reopens without replay', async () => {
    const { run, ask, dir, target, source } = setup(version);
    const original = contents(dir);
    const { result, report } = await run();
    expect(result).toBe('created');
    expect(report).toMatchObject({ schema: 13, sourceSchema: version, ok: true, owners: 1,
      state: 'validation', mediaRefs: version === 7 ? 3 : 6 });
    expect(Object.keys(report.tables)).toHaveLength(8);
    if (version === 12) expect(report.tables).toEqual(source.manifest.tables);
    expect(report.sequences).toEqual(source.manifest.sequences);
    expect(report.media).toEqual(source.manifest.media);
    expect(verifyCopy(target, source.manifest)).toBe(true);
    expect(verifyCopy(target, report)).toBe(true);
    expect(startupBlock(target)).toBe('validation-required');
    const before = contents(target);
    expect(await run()).toEqual({ result: 'already-verified', report });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(contents(dir)).toEqual(original);
    expect(contents(target)).toEqual(before);
    const db = new Database(join(target, 'games.db'), { readonly: true });
    try {
      const account = db.prepare('SELECT * FROM users').get() as Record<string, string>;
      expect(account).toMatchObject({ login: 'éloïse', display_name: 'Éloïse', role: 'admin', status: 'active' });
      expect(await verifyPassword(account.password_hash, credentials.password)).toBe(true);
      expect(JSON.stringify(report)).not.toContain(account.password_hash);
      const owner = db.prepare('SELECT id FROM collections WHERE owner_user_id=?').pluck().get(account.id);
      for (const table of [...businessTables, 'media_refs']) {
        expect(db.prepare('SELECT count(*) FROM ' + table + ' WHERE collection_id IS NOT ?').pluck().get(owner)).toBe(0);
      }
      expect(db.pragma('foreign_key_check')).toEqual([]);
      expect(db.prepare('SELECT count(*) FROM virtual_library_changes').pluck().get()).toBe(version === 12 ? 2 : 1);
    } finally { db.close(); }
  });
}

function edit(directory: string, work: (db: Database.Database) => void) {
  const db = new Database(join(directory, 'games.db'), { fileMustExist: true });
  try {
    db.pragma('foreign_keys=ON');
    work(db);
  } finally { db.close(); }
}

it('keeps licenses, samples, exclusions and additions separate for two collections at the same timestamps', async () => {
  const { run, target } = setup();
  await run();
  edit(target, db => {
    const first = db.prepare('SELECT id FROM collections').pluck().get();
    const events = () => db.prepare('SELECT * FROM virtual_library_changes WHERE collection_id=? ORDER BY at').all(first);
    const original = events();
    db.exec(`
      INSERT INTO users SELECT 'user2','bob','Bob',password_hash,'member','active',1,1 FROM users;
      INSERT INTO collections VALUES ('second','user2',1);
      INSERT INTO steam_settings(collection_id) VALUES ('second');
      INSERT INTO steam_exclusions VALUES ('second',25,'Also excluded');
      INSERT INTO virtual_games(collection_id,provider,appId,title,imported,synced) VALUES ('second','Steam',7,'Copy',1,2);
      INSERT INTO virtual_playtime_samples VALUES ('second','Steam',7,'reading-1',100,25);
      INSERT INTO virtual_library_changes VALUES ('second','Steam',10,0,1,0);
    `);
    expect(db.prepare("SELECT steamId,hours FROM steam_settings WHERE collection_id='second'").get())
      .toEqual({ steamId: '', hours: 0 });
    expect(() => db.exec("INSERT INTO virtual_playtime_samples VALUES ('second','Steam',8,'orphan',100,1)")).toThrow(/FOREIGN KEY/);
    expect(() => db.exec("INSERT INTO media_refs(filename,slot,collection_id,game_id) VALUES ('foreign.png','cover','second',1)")).toThrow(/FOREIGN KEY/);
    expect(() => db.exec("INSERT INTO collections VALUES ('third','user2',1)")).toThrow(/UNIQUE/);
    expect(() => db.exec("DELETE FROM users WHERE id='user2'")).toThrow(/FOREIGN KEY/);
    db.exec("DELETE FROM virtual_games WHERE collection_id='second'");
    expect(db.prepare("SELECT COUNT(*) FROM virtual_playtime_samples WHERE collection_id='second'").pluck().get()).toBe(0);
    expect(db.prepare('SELECT COUNT(*) FROM virtual_playtime_samples WHERE collection_id=?').pluck().get(first)).toBe(2);
    expect(events()).toEqual(original);
    expect(db.prepare("SELECT SUM(added) AS a, SUM(removed) AS r FROM virtual_library_changes WHERE collection_id='second'").get())
      .toEqual({ a: 2, r: 1 });
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});

it('preserves deleted high IDs, 64-bit keys and an empty catalog', async () => {
  const { dir, target, source, run } = setup();
  edit(dir, db => db.exec(`
    DELETE FROM games;
    DELETE FROM consoles;
    UPDATE sqlite_sequence SET seq=98 WHERE name='consoles';
    DELETE FROM virtual_games;
    DELETE FROM steam_exclusions;
    UPDATE steam_history SET id=9007199254740993;
  `));
  source.manifest = inspectCopy(dir);
  const { report } = await run();
  expect(report.mediaRefs).toBe(0);
  expect(report.media.unreferenced).toBe(6);
  edit(target, db => {
    expect(db.prepare('SELECT id FROM steam_history').safeIntegers().pluck().get()).toBe(9007199254740993n);
    db.exec(`INSERT INTO games(collection_id,title,platform,status,created_at,updated_at)
      SELECT id,'After','PC','owned','a','b' FROM collections`);
    expect(db.prepare('SELECT id FROM games').pluck().get()).toBe(43);
    db.exec(`INSERT INTO consoles(collection_id,platform,status,created_at,updated_at)
      SELECT id,'PC','owned','a','b' FROM collections`);
    expect(db.prepare('SELECT id FROM consoles').pluck().get()).toBe(99);
  });
});

it('indexes local virtual covers, leaves external metadata untouched and rejects a swapped slot', async () => {
  const { dir, target, covers, source, run } = setup();
  fs.copyFileSync(join(covers, 'logo.png'), join(covers, 'virtual.png'));
  edit(dir, db => db.exec(`
    UPDATE virtual_games SET metadata='{"cover":"/covers/virtual.png"}' WHERE appId=7;
    UPDATE virtual_games SET metadata='{"cover":"https://example.invalid/foo.jpg"}' WHERE appId=8;
  `));
  source.manifest = inspectCopy(dir);
  expect((await run()).report.mediaRefs).toBe(7);
  edit(target, db => {
    expect(db.prepare("SELECT provider,appId FROM media_refs WHERE filename='virtual.png'").get())
      .toEqual({ provider: 'Steam', appId: 7 });
    db.exec("UPDATE media_refs SET slot='backdrop' WHERE slot='front'");
  });
  await expect(run()).rejects.toThrow('MEDIA_INDEX_MISMATCH');
});

it('rolls back legacy upgrades, DDL, ownership and trigger installation on a late failure', async () => {
  const { dir, file, source, run } = setup(7);
  const db = new Database(file);
  const passwordHash = await hashPassword(credentials.password);
  try {
    // Introduce a content error after copying. Constraints and counts still match.
    const realExec = db.exec.bind(db);
    const hook = vi.spyOn(db, 'exec').mockImplementation(sql => {
      const result = realExec(sql);
      if (sql.includes('CREATE TRIGGER virtual_library_add') && sql.includes('NEW.collection_id')) {
        realExec("UPDATE games SET notes='corrupted during copy' WHERE id=1");
      }
      return result;
    });
    try {
      expect(() => convert(db, dir, { login: 'test', displayName: 'Test', passwordHash }, source.manifest))
        .toThrow('CONSERVATION_FAILED');
    } finally { hook.mockRestore(); }
    expect(db.inTransaction).toBe(false);
    expect(db.pragma('user_version', { simple: true })).toBe(7);
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name IN ('users','virtual_games','old_games')").all()).toEqual([]);
  } finally { db.close(); }
  expect(inspectCopy(dir)).toEqual(source.manifest);
  expect((await run()).result).toBe('created');
});

it('refuses incorrect manifests, overlapping paths and any pre-existing unverified destination', async () => {
  const { dir, target, source, ask, run } = setup();
  for (const path of [dir, join(dir, 'child')]) {
    await expect(makeCandidate(source, path, ask)).rejects.toThrow('OVERLAPPING_PATHS');
  }
  await expect(makeCandidate({ ...source, manifest: {} }, target, ask)).rejects.toThrow('SOURCE_MISMATCH');
  fs.mkdirSync(target);
  fs.writeFileSync(join(target, 'preserve'), 'keep');
  await expect(run()).rejects.toThrow();
  expect(fs.readFileSync(join(target, 'preserve'), 'utf8')).toBe('keep');
  expect(ask).not.toHaveBeenCalled();
});

it('rejects a late change after account input and never publishes the candidate', async () => {
  const { dir, target, source } = setup();
  await expect(makeCandidate(source, target, async () => {
    edit(dir, db => db.exec("UPDATE games SET rating=2 WHERE id=1"));
    return credentials;
  })).rejects.toThrow('SOURCE_MISMATCH');
  expect(fs.existsSync(target)).toBe(false);
});

it('blocks missing or ambiguous files before requesting credentials', async () => {
  const { ask, dir, target, covers, run } = setup();
  fs.renameSync(join(covers, 'back.png'), join(covers, 'missing.png'));
  await expect(run()).rejects.toThrow('SOURCE_MISMATCH');
  edit(dir, db => db.exec("UPDATE consoles SET photo_url='/covers/logo.png' WHERE id=1"));
  await expect(run()).rejects.toThrow('AMBIGUOUS_MEDIA_REFERENCE');
  expect(ask).not.toHaveBeenCalled();
  expect(fs.existsSync(target)).toBe(false);
});

it('blocks replay on changed ownership, active installations or historical data drift', async () => {
  const { target, run } = setup();
  await run();
  edit(target, db => db.exec("UPDATE instance_state SET state='active'"));
  await expect(run()).rejects.toThrow('NOT_A_VALIDATION_COPY');
  edit(target, db => db.exec("UPDATE instance_state SET state='validation'; UPDATE users SET status='suspended'"));
  await expect(run()).rejects.toThrow('INVALID_INITIAL_OWNER');
  edit(target, db => db.exec("UPDATE users SET status='active'; UPDATE steam_history SET added=4"));
  await expect(run()).rejects.toThrow('CONSERVATION_FAILED');
});

it('creates an empty instance only on explicit initialization, with no legacy data inherited', async () => {
  const { ask, target } = setup();
  const result = await makeCandidate(null, target, ask);
  expect(result.report.tables.games.rows).toBe(0);
  expect(result.report.tables.virtual_games.rows).toBe(0);
  expect(result.report.tables.steam_settings.rows).toBe(1);
  expect(result.report.media.count).toBe(0);
  expect(result.report.owners).toBe(1);
  await expect(makeCandidate(null, target, ask)).rejects.toThrow('TARGET_EXISTS');
  expect(ask).toHaveBeenCalledTimes(1);
});

it('carries committed WAL changes into the candidate without checkpointing the snapshot', async () => {
  const snapshot = setup();
  const writer = setup();
  const db = new Database(writer.file);
  try {
    db.pragma('wal_autocheckpoint=0');
    db.exec("UPDATE games SET notes='Committed in WAL' WHERE id=1");
    for (const suffix of ['', '-wal']) fs.copyFileSync(writer.file + suffix, snapshot.file + suffix);
  } finally { db.close(); }
  snapshot.source.manifest = inspectCopy(snapshot.dir);
  const original = contents(snapshot.dir);
  await snapshot.run();
  expect(contents(snapshot.dir)).toEqual(original);
  edit(snapshot.target, target => {
    expect(target.prepare('SELECT notes FROM games WHERE id=1').pluck().get()).toBe('Committed in WAL');
  });
});

it('refuses symlinks outside the inventoried media tree without leaving a partial destination', async () => {
  const { dir, root, target, run } = setup();
  fs.symlinkSync(root, join(dir, 'unrelated'));
  await expect(run()).rejects.toThrow('UNSAFE_VOLUME_ENTRY');
  expect(fs.existsSync(target)).toBe(false);
  expect(fs.readdirSync(root)).toEqual(['snapshot']);
});

it('rejects a changed local image and wrong owner after reopening a completed conversion', async () => {
  const { run, target, source } = setup();
  await run();
  const image = join(target, 'covers', 'front.png');
  const bytes = fs.readFileSync(image);
  fs.writeFileSync(image, Buffer.alloc(bytes.length));
  expect(() => verifyCopy(target, source.manifest)).toThrow('CONSERVATION_FAILED');
  fs.writeFileSync(image, bytes);
  edit(target, db => {
    db.pragma('foreign_keys=OFF');
    db.exec("UPDATE steam_history SET collection_id='different-owner'");
  });
  await expect(run()).rejects.toThrow('FOREIGN_KEY_ERROR');
});
