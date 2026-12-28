import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import { migrate } from '../db.js';
import { hashPassword } from '../password.js';
import { convert, type PreparedOwner } from './convert.js';
import { inspectCopy, inventory, verifyCandidate } from './inventory.js';
import { version13 } from './schema13.js';
import { check, readSnapshot, regularFile } from './source.js';

export interface Source { directory: string; manifest: unknown }
export type Credentials = () => Promise<{ login: string; password: string }>;

async function prepareOwner(ask: Credentials): Promise<PreparedOwner> {
  const { login, password } = await ask();
  const displayName = login.normalize('NFKC').trim();
  const normalized = displayName.toLowerCase();
  check(/^[\p{L}\p{N}._-]{1,64}$/u.test(normalized), 'INVALID_LOGIN');
  check(password.trim().length > 0 && password.length <= 1024, 'INVALID_PASSWORD');
  return { login: normalized, displayName, passwordHash: await hashPassword(password) };
}

function copyVolume(source: string, target: string, top = true) {
  for (const name of fs.readdirSync(source)) {
    check(!top || name !== 'steam-vault.key','UNEXPECTED_VAULT');
    if (top && name === 'games.db-shm') continue; // SQLite rebuilds the WAL index.
    const from = path.join(source, name);
    const to = path.join(target, name);
    const entry = fs.lstatSync(from);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { mode: 0o700 });
      copyVolume(from, to, false);
    } else {
      check(entry.isFile(), 'UNSAFE_VOLUME_ENTRY');
      fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(to, 0o600);
    }
  }
}

function validated(target: string, expected: unknown) {
  return readSnapshot(target, (db, version) => {
    check(version === version13, 'TARGET_EXISTS');
    const { source, report } = verifyCandidate(db, target);
    check(isDeepStrictEqual(source, expected), 'TARGET_SOURCE_MISMATCH');
    return report;
  });
}

/** Only an unpublished, private sibling directory is writable. Never open
 * SQLite on the source or replace a pre-existing candidate. */
export async function makeCandidate(input: Source | null, destination: string, ask: Credentials) {
  const requested = path.resolve(destination);
  const parent = fs.realpathSync(path.dirname(requested));
  const target = path.join(parent, path.basename(requested));
  if (input) {
    const source = fs.realpathSync(input.directory);
    const relative = path.relative(source, target);
    check(path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep), 'OVERLAPPING_PATHS');
    const before = inspectCopy(input.directory);
    check(before.ok && before.schema !== version13 && isDeepStrictEqual(before, input.manifest), 'SOURCE_MISMATCH');
  }
  if (fs.lstatSync(target, { throwIfNoEntry: false })) {
    check(input, 'TARGET_EXISTS');
    return { result: 'already-verified', report: validated(target, input.manifest) };
  }

  const owner = await prepareOwner(ask);
  const scratch = fs.mkdtempSync(path.join(parent, '.atlas-v20-'));
  let published = false;
  try {
    if (input) copyVolume(input.directory, scratch);
    else fs.mkdirSync(path.join(scratch, 'covers'), { mode: 0o700 });
    const file = path.join(scratch, 'games.db');
    if (input) regularFile(file);
    const db = new Database(file, { fileMustExist: !!input, timeout: 0 });
    let expected: unknown;
    try {
      if (!input) {
        db.pragma('journal_mode = WAL');
        migrate(db, 12);
      }
      expected = input ? input.manifest : inventory(db, scratch, 12);
      convert(db, scratch, owner, expected);
    } finally { db.close(); }
    const report = validated(scratch, expected);
    if (input) check(isDeepStrictEqual(inspectCopy(input.directory), expected), 'SOURCE_CHANGED');
    check(!fs.lstatSync(target, { throwIfNoEntry: false }), 'TARGET_EXISTS');
    // Same filesystem. A second completed migration has a non-empty target and
    // cannot be replaced by this rename. A crash before publication leaves only scratch.
    fs.renameSync(scratch, target);
    published = true;
    return { result: 'created', report };
  } finally {
    if (!published) fs.rmSync(scratch, { recursive: true, force: true });
  }
}
