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
  // 4: IGDB images (ADR-19). SQLite cannot alter a CHECK, so `games` is rebuilt with every row and id.
  // The AUTOINCREMENT counter moves to the new table so ids of deleted games are never reused.
  `
  CREATE TABLE games_new (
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
    updated_at   TEXT    NOT NULL,
    cover_source TEXT    CHECK (cover_source IS NULL OR cover_source IN ('rawg', 'upload', 'igdb'))
  );
  INSERT INTO games_new (id, title, platform, status, rating, notes, cover_url, rawg_id, release_date, genres, description, created_at, updated_at, cover_source)
    SELECT id, title, platform, status, rating, notes, cover_url, rawg_id, release_date, genres, description, created_at, updated_at, cover_source FROM games;
  DELETE FROM sqlite_sequence WHERE name = 'games_new';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'games_new', seq FROM sqlite_sequence WHERE name = 'games';
  DROP TABLE games;
  ALTER TABLE games_new RENAME TO games;
  CREATE INDEX idx_games_platform ON games (platform);
  CREATE INDEX idx_games_status ON games (status);

  ALTER TABLE consoles ADD COLUMN image_url TEXT;
  ALTER TABLE consoles ADD COLUMN image_source TEXT CHECK (image_source IS NULL OR image_source = 'igdb');
  `,
  // 5: console models (ADR-20). A key into the catalogue in consoleModels.ts, checked by the API, never by SQL.
  `
  ALTER TABLE consoles ADD COLUMN model TEXT;
  `,
  // 6: a personal photo belongs to one unit, independently of its IGDB logo.
  `ALTER TABLE consoles ADD COLUMN photo_url TEXT;`,
  // 7: status records ownership only. Legacy owned games have unknown progress.
  `
  CREATE TABLE games_new (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT    NOT NULL,
    platform     TEXT    NOT NULL,
    status       TEXT    NOT NULL CHECK (status IN ('owned', 'wishlist')),
    progress     TEXT CHECK (progress IS NULL OR (status = 'owned' AND progress IN (
                   'unplayed', 'backlog', 'playing', 'on-hold', 'completed', 'completed-100', 'dropped', 'replaying'
                 ))),
    rating       INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 10)),
    notes        TEXT,
    cover_url    TEXT,
    rawg_id      INTEGER,
    release_date TEXT,
    genres       TEXT    NOT NULL DEFAULT '[]',
    description  TEXT,
    created_at   TEXT    NOT NULL,
    updated_at   TEXT    NOT NULL,
    cover_source TEXT    CHECK (cover_source IS NULL OR cover_source IN ('rawg', 'upload', 'igdb'))
  );
  INSERT INTO games_new (id, title, platform, status, progress, rating, notes, cover_url, rawg_id, release_date, genres, description, created_at, updated_at, cover_source)
    SELECT id, title, platform,
           CASE WHEN status = 'wishlist' THEN 'wishlist' ELSE 'owned' END,
           CASE WHEN status IN ('playing', 'completed') THEN status END,
           rating, notes, cover_url, rawg_id, release_date, genres, description, created_at, updated_at, cover_source FROM games;
  DELETE FROM sqlite_sequence WHERE name = 'games_new';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'games_new', seq FROM sqlite_sequence WHERE name = 'games';
  DROP TABLE games;
  ALTER TABLE games_new RENAME TO games;
  CREATE INDEX idx_games_platform ON games (platform);
  CREATE INDEX idx_games_status ON games (status);
  `,
  // 8: optional personal records, separate from metadata and the game's main cover.
  `
  ALTER TABLE games ADD COLUMN copy_details TEXT;
  ALTER TABLE games ADD COLUMN playthrough TEXT;
  ALTER TABLE games ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0, 1));
  ALTER TABLE games ADD COLUMN photos TEXT;
  ALTER TABLE games ADD COLUMN backdrop_url TEXT;
  `,
  // 9: Steam ownership is deliberately independent of games, including wishlist entries.
  `
  CREATE TABLE virtual_games (
    provider TEXT NOT NULL, appId INTEGER NOT NULL, title TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'PC', format TEXT NOT NULL DEFAULT 'Digital',
    minutes INTEGER, imported INTEGER NOT NULL, synced INTEGER NOT NULL,
    metadata TEXT, progress TEXT, rating INTEGER, notes TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(provider, appId)
  );
  CREATE TABLE steam_settings (
    id INTEGER PRIMARY KEY CHECK(id=1), steamId TEXT NOT NULL DEFAULT '',
    free INTEGER NOT NULL DEFAULT 0, hours INTEGER NOT NULL DEFAULT 0,
    lastSuccess INTEGER, nextRun INTEGER
  );
  INSERT INTO steam_settings(id) VALUES(1);
  CREATE TABLE steam_exclusions (appId INTEGER PRIMARY KEY, title TEXT NOT NULL);
  CREATE TABLE steam_history (
    id INTEGER PRIMARY KEY, at INTEGER NOT NULL, triggerType TEXT NOT NULL,
    added INTEGER NOT NULL, updated INTEGER NOT NULL, skipped INTEGER NOT NULL,
    errors INTEGER NOT NULL, message TEXT NOT NULL
  );
  `,
  // 10: favorites belong to the virtual copy, independently of physical games.
  `ALTER TABLE virtual_games ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1));`,
  // 11: snapshots are independent of the last 50 Steam reports. No historical backfill.
  `CREATE TABLE virtual_playtime_samples (
    provider TEXT NOT NULL, appId INTEGER NOT NULL, observationId TEXT NOT NULL,
    observedAt INTEGER NOT NULL, minutes INTEGER NOT NULL CHECK(minutes >= 0),
    PRIMARY KEY(provider, appId, observationId),
    FOREIGN KEY(provider, appId) REFERENCES virtual_games(provider, appId) ON DELETE CASCADE
  ) WITHOUT ROWID;
  CREATE INDEX virtual_playtime_by_date ON virtual_playtime_samples(provider, appId, observedAt);`,
  // 12: keep aggregate ownership changes even after a virtual copy is removed.
  `CREATE TABLE virtual_library_changes (
    provider TEXT NOT NULL, at INTEGER NOT NULL,
    initial INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, removed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(provider, at)
  ) WITHOUT ROWID;
  INSERT INTO virtual_library_changes(provider, at, initial)
    SELECT provider, round(unixepoch('subsec') * 1000), COUNT(*) FROM virtual_games GROUP BY provider;
  INSERT INTO virtual_library_changes(provider, at)
    SELECT 'Steam', round(unixepoch('subsec') * 1000)
    WHERE NOT EXISTS (SELECT 1 FROM virtual_library_changes WHERE provider='Steam');

  CREATE TRIGGER virtual_library_add AFTER INSERT ON virtual_games BEGIN
    INSERT INTO virtual_library_changes(provider, at, added)
      VALUES (NEW.provider, round(unixepoch('subsec') * 1000), 1)
      ON CONFLICT(provider, at) DO UPDATE SET added=added+1;
  END;
  CREATE TRIGGER virtual_library_remove AFTER DELETE ON virtual_games BEGIN
    INSERT INTO virtual_library_changes(provider, at, removed)
      VALUES (OLD.provider, round(unixepoch('subsec') * 1000), 1)
      ON CONFLICT(provider, at) DO UPDATE SET removed=removed+1;
  END;`,
];

/** Applies the pending migrations. `target` stops earlier (tests build old databases with it). */
export function migrate(db: DB, target = migrations.length): number {
  const current = db.pragma('user_version', { simple: true }) as number;
  if (!Number.isInteger(target) || current < 0 || current > target || target > migrations.length) {
    throw new Error('Unsupported schema transition');
  }
  for (let v = current; v < target; v++) {
    db.transaction(() => {
      db.exec(migrations[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
  return target;
}

/** Only in-memory test databases may be created here. On disk, require a
 * prepared database. Startup and offline inspection have their own gates. */
export function openDatabase(file: string): DB {
  const memory = file === ':memory:';
  const db = new Database(file, { fileMustExist: !memory });
  try {
    db.pragma('foreign_keys = ON');
    if (memory) migrate(db);
    else if (db.pragma('user_version', { simple: true }) !== migrations.length) {
      throw new Error('Offline migration required');
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
