import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type DB = Database.Database;

/** Ordered list of migrations. Never edit an existing entry; append new ones. */
const migrations: string[] = [
  // 1: initial schema
  `
  CREATE TABLE games (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT    NOT NULL,
    platform     TEXT    NOT NULL,
    status       TEXT    NOT NULL CHECK (status IN ('owned', 'wishlist', 'playing', 'completed')),
    rating       INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 10)),
    notes        TEXT,
    cover_url    TEXT,
    rawg_id      INTEGER,
    release_date TEXT,
    genres       TEXT    NOT NULL DEFAULT '[]',
    description  TEXT,
    created_at   TEXT    NOT NULL,
    updated_at   TEXT    NOT NULL
  );
  CREATE INDEX idx_games_platform ON games (platform);
  CREATE INDEX idx_games_status ON games (status);
  `,
  // 2: where the cover came from (ADR-3); existing covers are all RAWG downloads
  `
  ALTER TABLE games ADD COLUMN cover_source TEXT CHECK (cover_source IS NULL OR cover_source IN ('rawg', 'upload'));
  UPDATE games SET cover_source = 'rawg' WHERE cover_url IS NOT NULL;
  `,
];

export function migrate(db: DB): number {
  const current = db.pragma('user_version', { simple: true }) as number;
  for (let v = current; v < migrations.length; v++) {
    db.transaction(() => {
      db.exec(migrations[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
  return migrations.length;
}

/** Opens (creating if needed) the database. Pass ':memory:' for tests. */
export function openDatabase(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  if (file !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}
