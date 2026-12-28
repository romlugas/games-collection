/** Offline-only. Migration 13 requires an explicit owner and a verified source.
 * Never append this SQL to the unattended legacy migrator in db.ts.
 */
export const version13 = 13;

export const schema13 = `
  CREATE TABLE users (
    id TEXT NOT NULL PRIMARY KEY, login TEXT NOT NULL UNIQUE CHECK(length(login) BETWEEN 1 AND 64),
    display_name TEXT NOT NULL, password_hash TEXT NOT NULL CHECK(password_hash GLOB '$argon2id$*'),
    role TEXT NOT NULL CHECK(role IN ('admin','member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE collections (
    id TEXT NOT NULL PRIMARY KEY, owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    token_hash BLOB NOT NULL PRIMARY KEY CHECK(length(token_hash)=32),
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    context_id TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL, revoked_at INTEGER, CHECK(expires_at > created_at)
  );
  CREATE INDEX sessions_by_user ON sessions(user_id);
  CREATE INDEX sessions_by_expiry ON sessions(expires_at);
  CREATE TABLE account_tokens (
    token_hash BLOB NOT NULL PRIMARY KEY CHECK(length(token_hash)=32),
    purpose TEXT NOT NULL CHECK(purpose IN ('invite','recovery','backup')),
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE, issued_by TEXT REFERENCES users(id),
    created_at INTEGER NOT NULL, expires_at INTEGER, consumed_at INTEGER, revoked_at INTEGER,
    CHECK((purpose='invite') = (user_id IS NULL)),
    CHECK(purpose='backup' OR expires_at IS NOT NULL),
    CHECK(expires_at IS NULL OR expires_at > created_at)
  );
  CREATE INDEX account_tokens_by_user ON account_tokens(user_id, purpose);
  CREATE TABLE instance_state (
    id INTEGER PRIMARY KEY CHECK(id=1), instance_id TEXT NOT NULL UNIQUE, operation_id TEXT NOT NULL UNIQUE,
    state TEXT NOT NULL CHECK(state IN ('validation','active')),
    owner_collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE RESTRICT,
    source_schema INTEGER NOT NULL CHECK(source_schema IN (7,8,12)),
    source_digest TEXT NOT NULL, baseline_digest TEXT NOT NULL, created_at INTEGER NOT NULL
  );

  CREATE TABLE games (
    id INTEGER PRIMARY KEY AUTOINCREMENT, collection_id TEXT NOT NULL REFERENCES collections(id),
    title TEXT NOT NULL, platform TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('owned','wishlist')),
    progress TEXT CHECK(progress IS NULL OR (status='owned' AND progress IN (
      'unplayed','backlog','playing','on-hold','completed','completed-100','dropped','replaying'))),
    rating INTEGER CHECK(rating IS NULL OR rating BETWEEN 1 AND 10),
    notes TEXT, cover_url TEXT, rawg_id INTEGER, release_date TEXT, genres TEXT NOT NULL DEFAULT '[]',
    description TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    cover_source TEXT CHECK(cover_source IS NULL OR cover_source IN ('rawg','upload','igdb')),
    copy_details TEXT, playthrough TEXT, favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
    photos TEXT, backdrop_url TEXT, UNIQUE(collection_id,id)
  );
  CREATE INDEX games_by_platform ON games(collection_id,platform);
  CREATE INDEX games_by_status ON games(collection_id,status);
  CREATE TABLE consoles (
    id INTEGER PRIMARY KEY AUTOINCREMENT, collection_id TEXT NOT NULL REFERENCES collections(id),
    platform TEXT NOT NULL CHECK(length(platform) BETWEEN 1 AND 60),
    edition TEXT CHECK(edition IS NULL OR length(edition) BETWEEN 1 AND 60),
    status TEXT NOT NULL CHECK(status IN ('owned','wishlist')),
    condition TEXT CHECK(condition IS NULL OR condition IN ('new','like-new','good','worn','faulty')),
    purchase_date TEXT, purchase_price INTEGER CHECK(purchase_price IS NULL OR purchase_price BETWEEN 0 AND 100000000),
    estimated_value INTEGER CHECK(estimated_value IS NULL OR estimated_value BETWEEN 0 AND 100000000),
    serial_number TEXT CHECK(serial_number IS NULL OR length(serial_number)<=60),
    notes TEXT CHECK(notes IS NULL OR length(notes)<=2000), accessories TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    image_url TEXT, image_source TEXT CHECK(image_source IS NULL OR image_source='igdb'),
    model TEXT, photo_url TEXT, UNIQUE(collection_id,id)
  );
  CREATE INDEX consoles_by_platform ON consoles(collection_id,platform);
  CREATE INDEX consoles_by_status ON consoles(collection_id,status);

  CREATE TABLE virtual_games (
    collection_id TEXT NOT NULL REFERENCES collections(id), provider TEXT NOT NULL, appId INTEGER NOT NULL,
    title TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'PC', format TEXT NOT NULL DEFAULT 'Digital',
    minutes INTEGER, imported INTEGER NOT NULL, synced INTEGER NOT NULL,
    metadata TEXT, progress TEXT, rating INTEGER, notes TEXT NOT NULL DEFAULT '',
    favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
    PRIMARY KEY(collection_id,provider,appId)
  );
  CREATE TABLE steam_settings (
    collection_id TEXT NOT NULL PRIMARY KEY REFERENCES collections(id),
    steamId TEXT NOT NULL DEFAULT '', free INTEGER NOT NULL DEFAULT 0, hours INTEGER NOT NULL DEFAULT 0,
    lastSuccess INTEGER, nextRun INTEGER
  );
  CREATE TABLE steam_credentials (
    collection_id TEXT NOT NULL PRIMARY KEY REFERENCES collections(id) ON DELETE CASCADE,
    secret BLOB NOT NULL CHECK(length(secret)>28), fingerprint BLOB NOT NULL UNIQUE CHECK(length(fingerprint)=32)
  );
  CREATE TABLE steam_exclusions (
    collection_id TEXT NOT NULL REFERENCES collections(id), appId INTEGER NOT NULL, title TEXT NOT NULL,
    PRIMARY KEY(collection_id,appId)
  );
  CREATE TABLE steam_history (
    id INTEGER PRIMARY KEY, collection_id TEXT NOT NULL REFERENCES collections(id),
    at INTEGER NOT NULL, triggerType TEXT NOT NULL, added INTEGER NOT NULL, updated INTEGER NOT NULL,
    skipped INTEGER NOT NULL, errors INTEGER NOT NULL, message TEXT NOT NULL
  );
  CREATE INDEX steam_history_by_date ON steam_history(collection_id,at,id);
  CREATE TABLE virtual_playtime_samples (
    collection_id TEXT NOT NULL, provider TEXT NOT NULL, appId INTEGER NOT NULL, observationId TEXT NOT NULL,
    observedAt INTEGER NOT NULL, minutes INTEGER NOT NULL CHECK(minutes>=0),
    PRIMARY KEY(collection_id,provider,appId,observationId),
    FOREIGN KEY(collection_id,provider,appId) REFERENCES virtual_games(collection_id,provider,appId) ON DELETE CASCADE
  ) WITHOUT ROWID;
  CREATE INDEX samples_by_date ON virtual_playtime_samples(collection_id,provider,appId,observedAt);
  CREATE TABLE virtual_library_changes (
    collection_id TEXT NOT NULL REFERENCES collections(id), provider TEXT NOT NULL, at INTEGER NOT NULL,
    initial INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, removed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(collection_id,provider,at)
  ) WITHOUT ROWID;

  CREATE TABLE media_refs (
    filename TEXT NOT NULL PRIMARY KEY CHECK(filename GLOB '[A-Za-z0-9_-]*' AND filename NOT GLOB '*[^A-Za-z0-9_.-]*'),
    collection_id TEXT NOT NULL REFERENCES collections(id), slot TEXT NOT NULL,
    game_id INTEGER, console_id INTEGER, provider TEXT, appId INTEGER,
    CHECK((game_id IS NOT NULL)+(console_id IS NOT NULL)+(appId IS NOT NULL)=1),
    CHECK((provider IS NULL)=(appId IS NULL)),
    CHECK((game_id IS NOT NULL AND slot IN ('cover','front','back','contents','backdrop'))
       OR (console_id IS NOT NULL AND slot IN ('logo','photo'))
       OR (appId IS NOT NULL AND slot='cover')),
    FOREIGN KEY(collection_id,game_id) REFERENCES games(collection_id,id) ON DELETE CASCADE,
    FOREIGN KEY(collection_id,console_id) REFERENCES consoles(collection_id,id) ON DELETE CASCADE,
    FOREIGN KEY(collection_id,provider,appId) REFERENCES virtual_games(collection_id,provider,appId) ON DELETE CASCADE,
    UNIQUE(collection_id,game_id,slot), UNIQUE(collection_id,console_id,slot),
    UNIQUE(collection_id,provider,appId,slot)
  );
  CREATE INDEX media_by_collection ON media_refs(collection_id,filename);
`;

// Install only after copying all existing licenses and their historical events.
export const triggers13 = `
  CREATE TRIGGER virtual_library_add AFTER INSERT ON virtual_games BEGIN
    INSERT INTO virtual_library_changes(collection_id,provider,at,added)
      VALUES (NEW.collection_id,NEW.provider,round(unixepoch('subsec')*1000),1)
      ON CONFLICT(collection_id,provider,at) DO UPDATE SET added=added+1;
  END;
  CREATE TRIGGER virtual_library_remove AFTER DELETE ON virtual_games BEGIN
    INSERT INTO virtual_library_changes(collection_id,provider,at,removed)
      VALUES (OLD.collection_id,OLD.provider,round(unixepoch('subsec')*1000),1)
      ON CONFLICT(collection_id,provider,at) DO UPDATE SET removed=removed+1;
  END;
`;
