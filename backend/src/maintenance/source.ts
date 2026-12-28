import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrate, type DB } from '../db.js';
import { schema13, triggers13, version13 } from './schema13.js';

export const supported = [7, 8, 12] as const;
export type LegacyVersion = typeof supported[number];
export type SourceVersion = LegacyVersion | typeof version13;

export class InspectionError extends Error {}

export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new InspectionError(reason);
}

function schema(db: DB): string {
  const entries = db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name')
    .raw().all() as (string | null)[][];
  // A checkout on Windows can have CRLF inside a CREATE statement.
  return JSON.stringify(entries.map(row => row.map(field => field?.replaceAll('\r\n', '\n') ?? null)));
}

export function checkedVersion(db: DB): SourceVersion {
  const value = db.pragma('user_version', { simple: true });
  const version = value === version13 ? version13 : supported.find(v => v === value);
  check(version, 'UNSUPPORTED_SCHEMA');
  const template = new Database(':memory:');
  try {
    if (version === version13) template.exec(schema13 + triggers13);
    else migrate(template, version);
    check(schema(template) === schema(db), 'SCHEMA_MISMATCH');
  } finally {
    template.close();
  }
  return version;
}

export function regularFile(file: string, optional = false) {
  const stats = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stats && optional) return;
  check(stats?.isFile(), 'MISSING_OR_UNSAFE_FILE');
  return stats;
}

// A read-only sqlite3_open can still create or alter -shm beside a WAL database.
// Work on an isolated scratch copy of the STOPPED snapshot only. No SQLite handle
// is ever opened on the supplied path. The transient WAL index is rebuilt in scratch.
export function readSnapshot<T>(directory: string, read: (db: DB, version: SourceVersion) => T): T {
  const root = path.resolve(directory);
  check(fs.lstatSync(root, { throwIfNoEntry: false })?.isDirectory(), 'WRONG_VOLUME');
  const dbPath = path.join(root, 'games.db');
  check(regularFile(dbPath)?.size, 'EMPTY_DATABASE');
  check(!regularFile(dbPath + '-journal', true)?.size, 'PENDING_ROLLBACK_JOURNAL');
  regularFile(dbPath + '-shm', true);
  const wal = regularFile(dbPath + '-wal', true);
  const scratchRoot = fs.realpathSync(tmpdir());
  const relative = path.relative(fs.realpathSync(root), scratchRoot);
  check(path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep), 'UNSAFE_TEMP_DIRECTORY');
  const scratch = fs.mkdtempSync(path.join(scratchRoot, 'atlas-inspect-'));
  try {
    const copy = path.join(scratch, 'games.db');
    const before = fs.statSync(dbPath);
    fs.copyFileSync(dbPath, copy);
    if (wal?.size) fs.copyFileSync(dbPath + '-wal', copy + '-wal');
    const after = fs.statSync(dbPath);
    const finalWal = regularFile(dbPath + '-wal', true);
    check(before.size === after.size && before.mtimeMs === after.mtimeMs
      && wal?.size === finalWal?.size && wal?.mtimeMs === finalWal?.mtimeMs, 'SOURCE_CHANGED');
    const db = new Database(copy, { readonly: true, fileMustExist: true });
    try {
      db.pragma('trusted_schema = OFF');
      db.pragma('query_only = ON');
      const version = checkedVersion(db);
      check(db.pragma('integrity_check', { simple: true }) === 'ok', 'INTEGRITY_ERROR');
      check((db.pragma('foreign_key_check') as unknown[]).length === 0, 'FOREIGN_KEY_ERROR');
      return read(db, version);
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
