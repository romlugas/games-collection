import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { migrate, type DB } from '../db.js';
import { businessTables, columns, digest, inventory, verifyCandidate } from './inventory.js';
import { checkMediaIndex } from './media.js';
import { schema13, triggers13, version13 } from './schema13.js';
import { check, checkedVersion } from './source.js';

export interface PreparedOwner {
  login: string;
  displayName: string;
  passwordHash: string;
}

function rebuild(db: DB, owner: PreparedOwner) {
  // Renaming both ends of a foreign key preserves the old graph until the
  // new graph has been copied. Foreign keys stay on throughout the transaction.
  db.exec('DROP TRIGGER virtual_library_add; DROP TRIGGER virtual_library_remove;');
  for (const table of businessTables) db.exec('ALTER TABLE ' + table + ' RENAME TO old_' + table);
  db.exec(schema13);
  const user = randomUUID();
  const collection = randomUUID();
  const now = Date.now();
  db.prepare(`INSERT INTO users(id,login,display_name,password_hash,role,created_at,updated_at)
    VALUES (?,?,?,?,'admin',?,?)`).run(user, owner.login, owner.displayName, owner.passwordHash, now, now);
  db.prepare('INSERT INTO collections(id,owner_user_id,created_at) VALUES (?,?,?)').run(collection, user, now);

  for (const table of businessTables) {
    const fields = columns[table];
    db.prepare(`INSERT INTO ${table}(collection_id,${fields}) SELECT ?,${fields} FROM old_${table}`).run(collection);
  }
  // An empty table may have a high-water mark, or no sqlite_sequence row at all.
  db.exec(`
    DELETE FROM sqlite_sequence WHERE name IN ('games','consoles');
    INSERT INTO sqlite_sequence(name,seq) SELECT substr(name,5),seq FROM sqlite_sequence
      WHERE name IN ('old_games','old_consoles');
  `);
  // In reverse dependency order, samples before licenses.
  for (const table of [...businessTables].reverse()) db.exec('DROP TABLE old_' + table);
  checkMediaIndex(db, collection, 'populate');
  db.exec(triggers13);
  return collection;
}

/** Only for a newly staged private copy. No network or asynchronous calls under the lock.
 * Nested legacy migrations use savepoints, including when starting at version 7 or 8. */
export function convert(db: DB, directory: string, owner: PreparedOwner, expected: unknown) {
  check(!db.inTransaction, 'EXCLUSIVE_CONNECTION_REQUIRED');
  db.pragma('foreign_keys = ON');
  db.pragma('trusted_schema = OFF');
  db.pragma('legacy_alter_table = OFF');
  check(db.pragma('foreign_keys', { simple: true }) === 1, 'FOREIGN_KEYS_REQUIRED');
  return db.transaction(() => {
    const version = checkedVersion(db);
    check(version !== version13, 'ALREADY_CONVERTED');
    const before = inventory(db, directory, version);
    check(before.ok && isDeepStrictEqual(before, expected), 'SOURCE_MISMATCH');
    if (version !== 12) migrate(db, 12);
    const baseline = version === 12 ? before : inventory(db, directory, 12);
    check(baseline.ok && baseline.tables.steam_settings.rows === 1, 'INVALID_STEAM_SETTINGS');
    const collection = rebuild(db, owner);
    db.prepare(`INSERT INTO instance_state(id,instance_id,operation_id,state,owner_collection_id,
      source_schema,source_digest,baseline_digest,created_at) VALUES(1,?,?,'validation',?,?,?,?,?)`)
      .run(randomUUID(), randomUUID(), collection, version, digest(before), digest(baseline), Date.now());
    db.pragma('user_version = ' + version13);
    check(checkedVersion(db) === version13, 'SCHEMA_MISMATCH');
    check(db.pragma('integrity_check', { simple: true }) === 'ok', 'INTEGRITY_ERROR');
    check((db.pragma('foreign_key_check') as unknown[]).length === 0, 'FOREIGN_KEY_ERROR');
    // Reconstruct both projections, including the original version 7/8 layout.
    return verifyCandidate(db, directory).report;
  }).immediate();
}
