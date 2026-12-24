import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from '../db.js';
import { IGDB_CREDENTIALS_FILE } from '../igdbSettings.js';
import { RAWG_KEY_FILE } from '../rawgSettings.js';
import { checkMediaIndex, mediaReferences } from './media.js';
import { isDeepStrictEqual } from 'node:util';
import { version13 } from './schema13.js';
import { check, readSnapshot, regularFile, type LegacyVersion } from './source.js';

// Static, exhaustive historical projections. Never build an identifier from a manifest.
const physical = { games: 'id', consoles: 'id' };
const digital = {
  virtual_games: 'provider, appId', steam_settings: 'id', steam_exclusions: 'appId',
  steam_history: 'id', virtual_playtime_samples: 'provider, appId, observationId',
  virtual_library_changes: 'provider, at',
};

const game7 = 'id,title,platform,status,progress,rating,notes,cover_url,rawg_id,release_date,genres,description,created_at,updated_at,cover_source';
export const columns = {
  games: game7 + ',copy_details,playthrough,favorite,photos,backdrop_url',
  consoles: 'id,platform,edition,status,condition,purchase_date,purchase_price,estimated_value,serial_number,notes,accessories,created_at,updated_at,image_url,image_source,model,photo_url',
  virtual_games: 'provider,appId,title,platform,format,minutes,imported,synced,metadata,progress,rating,notes,favorite',
  steam_settings: 'steamId,free,hours,lastSuccess,nextRun',
  steam_exclusions: 'appId,title',
  steam_history: 'id,at,triggerType,added,updated,skipped,errors,message',
  virtual_playtime_samples: 'provider,appId,observationId,observedAt,minutes',
  virtual_library_changes: 'provider,at,initial,added,removed',
} as const;
export const businessTables = Object.keys(columns) as (keyof typeof columns)[];

function digestRows(db: DB, table: string, order: string, projection = '*') {
  const query = db.prepare('SELECT ' + projection + ' FROM ' + table + ' ORDER BY ' + order).raw().safeIntegers();
  const hash = createHash('sha256');
  hash.update(JSON.stringify(query.columns().map(c => c.name)) + '\n');
  let rows = 0;
  for (const row of query.iterate() as Iterable<unknown[]>) {
    // Distinguish NULL, text, integer (including 64-bit), real and binary.
    const fields = row.map(v => {
      if (typeof v === 'bigint') return ['integer', v.toString()];
      if (typeof v === 'number') return ['real', v.toString()];
      if (Buffer.isBuffer(v)) return ['blob', v.toString('base64')];
      return v;
    });
    hash.update(JSON.stringify(fields) + '\n');
    rows++;
  }
  return { rows, sha256: hash.digest('hex') };
}

function fingerprint(file: string) {
  const stats = regularFile(file)!;
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    let count: number;
    while ((count = fs.readSync(fd, buffer))) hash.update(buffer.subarray(0, count));
    const after = fs.fstatSync(fd);
    check(stats.mtimeMs === after.mtimeMs && stats.size === after.size, 'SOURCE_CHANGED');
  } finally {
    fs.closeSync(fd);
  }
  return { size: stats.size, sha256: hash.digest('hex') };
}

function files(root: string, expected: Set<string>) {
  const covers = path.join(root, 'covers');
  const hash = createHash('sha256');
  let count = 0, bytes = 0, unreferenced = 0;
  const visit = (dir: string, prefix: string) => {
    check(fs.lstatSync(dir).isDirectory(), 'UNSAFE_MEDIA_DIRECTORY');
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      const key = prefix + name;
      if (fs.lstatSync(file).isDirectory()) {
        visit(file, key + '/');
        continue;
      }
      const result = fingerprint(file);
      hash.update(JSON.stringify([key, result.size, result.sha256]) + '\n');
      count++;
      bytes += result.size;
      if (!expected.delete(key)) unreferenced++;
    }
  };
  if (fs.lstatSync(covers, { throwIfNoEntry: false })) visit(covers, '');
  const settings = createHash('sha256');
  for (const key of [RAWG_KEY_FILE, IGDB_CREDENTIALS_FILE]) {
    const file = path.join(root, key);
    settings.update(JSON.stringify([key, regularFile(file, true) ? fingerprint(file) : null]));
  }
  return { count, bytes, unreferenced, missing: expected.size, sha256: hash.digest('hex'),
    settingsSha256: settings.digest('hex') };
}

/** Keep this report private. It omits paths, titles, notes, identifiers and individual file hashes. */
export function inventory(db: DB, directory: string, version: LegacyVersion, scoped = false) {
  const tables = Object.entries(version === 12 ? { ...physical, ...digital } : physical)
    .map(([name, keys]) => {
      let projection: string = columns[name as keyof typeof columns];
      if (name === 'games' && version === 7) projection = game7;
      if (name === 'steam_settings') projection = (scoped ? '1 AS id,' : 'id,') + projection;
      return [name, digestRows(db, name, keys, projection)] as const;
    });
  const counters = (table: 'games' | 'consoles') => db.prepare(
    'SELECT COUNT(*) FILTER (WHERE status=\'owned\') AS owned, COUNT(*) FILTER (WHERE status=\'wishlist\') AS wishlist FROM ' + table,
  ).get() as { owned: number; wishlist: number };
  const media = files(directory, new Set(mediaReferences(db, version).keys()));
  const totals = (sql: string) => db.prepare(sql).get() as Record<string, number | null>;
  const amounts = {
    consoles: totals(`SELECT SUM(purchase_price) AS paid, SUM(estimated_value) AS value
                      FROM consoles WHERE status='owned'`),
    games: version === 7 ? null : totals(`SELECT SUM(json_extract(copy_details, '$.paid')) AS paid,
      SUM(json_extract(copy_details, '$.value')) AS value, SUM(json_extract(playthrough, '$.minutes')) AS minutes
      FROM games WHERE status='owned'`),
    virtual: version === 12 ? totals('SELECT SUM(minutes) AS minutes FROM virtual_games') : null,
  };
  return { format: 1, schema: version, tables: Object.fromEntries(tables),
    sequences: digestRows(db, 'sqlite_sequence', 'name'), games: counters('games'), consoles: counters('consoles'),
    amounts, media, ok: media.missing === 0 };
}

export type Inventory = ReturnType<typeof inventory>;
export const digest = (report: Inventory) => createHash('sha256').update(JSON.stringify(report)).digest('hex');

export function verifyCandidate(db: DB, directory: string) {
  const state = db.prepare(`SELECT source_schema,source_digest,baseline_digest,owner_collection_id,state
    FROM instance_state WHERE id=1`).get() as {
      source_schema: LegacyVersion; source_digest: string; baseline_digest: string;
      owner_collection_id: string; state: string;
    } | undefined;
  check(state?.state === 'validation', 'NOT_A_VALIDATION_COPY');
  const owner = state.owner_collection_id;
  const count = (table: string) => db.prepare('SELECT COUNT(*) FROM ' + table).pluck().get();
  check(count('users') === 1 && count('collections') === 1 && count('steam_settings') === 1
    && count('steam_credentials') === 0 && count('sessions') === 0 && count('account_tokens') === 0
    && db.prepare(`SELECT 1 FROM collections c JOIN users u ON u.id=c.owner_user_id
      WHERE c.id=? AND u.role='admin' AND u.status='active'`).get(owner), 'INVALID_INITIAL_OWNER');
  for (const table of businessTables) {
    check(!db.prepare('SELECT 1 FROM ' + table + ' WHERE collection_id IS NOT ? LIMIT 1').get(owner),
      'OWNERSHIP_MISMATCH');
  }
  const mediaRefs = checkMediaIndex(db, owner, 'verify');
  const baseline = inventory(db, directory, 12, true);
  const source = state.source_schema === 12 ? baseline : inventory(db, directory, state.source_schema, true);
  check(baseline.ok && source.ok && digest(source) === state.source_digest
    && digest(baseline) === state.baseline_digest, 'CONSERVATION_FAILED');
  return { source, report: { ...baseline, schema: version13, state: state.state,
    sourceSchema: state.source_schema, mediaRefs, owners: 1 } };
}

export function inspectCopy(directory: string) {
  return readSnapshot(directory, (db, version) => version === version13
    ? verifyCandidate(db, directory).report : inventory(db, directory, version));
}

export function verifyCopy(directory: string, expected: unknown) {
  return readSnapshot(directory, (db, version) => {
    if (version === version13) {
      const { source, report } = verifyCandidate(db, directory);
      return isDeepStrictEqual(source, expected) || isDeepStrictEqual(report, expected);
    }
    const source = inventory(db, directory, version);
    return source.ok && isDeepStrictEqual(source, expected);
  });
}
