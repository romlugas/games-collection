import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import type { DB } from '../db.js';
import { revokeAll } from '../accounts.js';
import { normalLogin } from '../auth.js';
import { hashPassword } from '../password.js';
import type { Credentials } from './candidate.js';
import { verifyCandidate } from './inventory.js';
import { check, checkedVersion, regularFile } from './source.js';
import { startupBlock } from './startup.js';

function validate(db: DB, validation: boolean) {
  db.pragma('trusted_schema=OFF');
  db.pragma('foreign_keys=ON');
  check(checkedVersion(db) === 13, 'UNSUPPORTED_SCHEMA');
  check(
    db.pragma('quick_check', { simple: true }) === 'ok' && !db.pragma('foreign_key_check', { simple: true }),
    'INTEGRITY_ERROR',
  );
  check(
    db
      .prepare(
        `SELECT 1 FROM instance_state i JOIN collections c ON c.id=i.owner_collection_id
    JOIN users u ON u.id=c.owner_user_id WHERE i.id=1 AND i.state=? AND u.status='active' AND u.role='admin'`,
      )
      .get(validation ? 'validation' : 'active'),
    'WRONG_INSTANCE_STATE',
  );
  check(
    !db
      .prepare(
        `SELECT 1 FROM users u LEFT JOIN collections c ON c.owner_user_id=u.id
    LEFT JOIN steam_settings s ON s.collection_id=c.id WHERE s.collection_id IS NULL LIMIT 1`,
      )
      .get(),
    'INCOMPLETE_INSTANCE',
  );
}

function open(directory: string, validation: boolean, write: boolean): DB {
  check(startupBlock(directory) === 'validation-required', 'UNSAFE_VOLUME');
  const file = path.join(directory, 'games.db');
  regularFile(file + '-shm', true);
  const covers = fs.lstatSync(path.join(directory, 'covers'), { throwIfNoEntry: false });
  check(!covers || covers.isDirectory(), 'UNSAFE_MEDIA');
  const db = new Database(file, { readonly: !write, fileMustExist: true });
  try {
    validate(db, validation);
    if (!covers) check(!db.prepare('SELECT 1 FROM media_refs LIMIT 1').get(), 'MISSING_MEDIA');
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

export function openInstance(directory: string, validation = false) {
  const db = open(directory, validation, false);
  if (validation) {
    try {
      verifyCandidate(db, directory);
      // The validation login is local to this process. No session reaches the candidate.
      db.exec('CREATE TEMP TABLE sessions AS SELECT * FROM main.sessions WHERE 0');
      return db;
    } catch (e) {
      db.close();
      throw e;
    }
  }
  db.close();
  return open(directory, false, true);
}

export function activate(directory: string, reference: unknown) {
  const db = open(directory, true, true);
  try {
    db.transaction(() => {
      validate(db, true);
      const { report } = verifyCandidate(db, directory);
      check(isDeepStrictEqual(report, reference), 'CANDIDATE_MISMATCH');
      check(
        db.prepare("UPDATE instance_state SET state='active' WHERE id=1 AND state='validation'").run()
          .changes === 1,
        'ACTIVATION_FAILED',
      );
    }).exclusive();
  } finally {
    db.close();
  }
}

export async function recover(directory: string, ask: Credentials) {
  const probe = open(directory, false, false);
  probe.close();
  const { login, password } = await ask();
  check(password.trim().length > 0, 'INVALID_PASSWORD');
  const encoded = await hashPassword(password);
  const db = open(directory, false, true);
  try {
    db.transaction(() => {
      validate(db, false);
      const id = db
        .prepare("SELECT id FROM users WHERE login=? AND role='admin' AND status='active'")
        .pluck()
        .get(normalLogin(login)) as string | undefined;
      check(id, 'ADMIN_REQUIRED');
      revokeAll(db, id);
      db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(encoded, Date.now(), id);
    }).exclusive();
  } finally {
    db.close();
  }
}
