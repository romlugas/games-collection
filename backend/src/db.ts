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
  // 3: consoles (ADR-16). No foreign key to games: the link is computed from platform.
  `
  CREATE TABLE consoles (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    platform        TEXT    NOT NULL CHECK (length(platform) BETWEEN 1 AND 60),
    edition         TEXT    CHECK (edition IS NULL OR length(edition) BETWEEN 1 AND 60),
    status          TEXT    NOT NULL CHECK (status IN ('owned', 'wishlist')),
    condition       TEXT    CHECK (condition IS NULL OR condition IN ('new', 'like-new', 'good', 'worn', 'faulty')),
    purchase_date   TEXT,
    purchase_price  INTEGER CHECK (purchase_price IS NULL OR purchase_price BETWEEN 0 AND 100000000),
    estimated_value INTEGER CHECK (estimated_value IS NULL OR estimated_value BETWEEN 0 AND 100000000),
    serial_number   TEXT    CHECK (serial_number IS NULL OR length(serial_number) <= 60),
    notes           TEXT    CHECK (notes IS NULL OR length(notes) <= 2000),
    accessories     TEXT    NOT NULL DEFAULT '[]',
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL
  );
  CREATE INDEX idx_consoles_platform ON consoles (platform);
  CREATE INDEX idx_consoles_status ON consoles (status);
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
