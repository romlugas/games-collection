import type { DB } from '../db.js';
import { check, type LegacyVersion } from './source.js';

type Target =
  | { game: bigint }
  | { console: bigint }
  | { provider: string; appId: bigint };

export function mediaReferences(db: DB, version: LegacyVersion) {
  const refs = new Map<string, { slot: string; target: Target }>();
  function add(url: unknown, slot: string, target: Target) {
    if (url == null) return;
    check(typeof url === 'string', 'INVALID_MEDIA_REFERENCE');
    if (/^https?:\/\//i.test(url)) return;
    check(/^\/covers\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(url), 'INVALID_MEDIA_REFERENCE');
    const name = url.slice('/covers/'.length);
    check(!refs.has(name), 'AMBIGUOUS_MEDIA_REFERENCE');
    refs.set(name, { slot, target });
  }
  const columns = version === 7 ? 'id,cover_url' : 'id,cover_url,photos,backdrop_url';
  type Game = { id: bigint; cover_url: string | null; photos?: string; backdrop_url?: string };
  for (const row of db.prepare('SELECT ' + columns + ' FROM games').safeIntegers().iterate() as Iterable<Game>) {
    const target = { game: row.id };
    add(row.cover_url, 'cover', target);
    add(row.backdrop_url, 'backdrop', target);
    if (row.photos != null) {
      const photos: unknown = JSON.parse(row.photos);
      check(photos && typeof photos === 'object' && !Array.isArray(photos), 'INVALID_PHOTOS');
      for (const [slot, value] of Object.entries(photos)) {
        check(['front', 'back', 'contents'].includes(slot), 'INVALID_PHOTO_SLOT');
        add(value, slot, target);
      }
    }
  }
  const units = db.prepare('SELECT id,image_url,photo_url FROM consoles').safeIntegers().raw();
  for (const [id, logo, photo] of units.iterate() as Iterable<[bigint, unknown, unknown]>) {
    add(logo, 'logo', { console: id });
    add(photo, 'photo', { console: id });
  }
  if (version === 12) {
    const games = db.prepare('SELECT provider,appId,metadata FROM virtual_games WHERE metadata IS NOT NULL').safeIntegers().raw();
    for (const [provider, appId, data] of games.iterate() as Iterable<[string, bigint, string]>) {
      add(JSON.parse(data)?.cover, 'cover', { provider, appId });
    }
  }
  return refs;
}

/** Rebuild or cross-check every reference, including its exact parent and photo slot. */
export function checkMediaIndex(db: DB, collection: string, mode: 'populate' | 'verify') {
  const refs = mediaReferences(db, 12);
  const statement = db.prepare(mode === 'populate'
    ? 'INSERT INTO media_refs(filename,collection_id,slot,game_id,console_id,provider,appId) VALUES (?,?,?,?,?,?,?)'
    : `SELECT 1 FROM media_refs WHERE filename=? AND collection_id=? AND slot=? AND game_id IS ?
       AND console_id IS ? AND provider IS ? AND appId IS ?`);
  for (const [filename, { slot, target }] of refs) {
    const values = [filename, collection, slot, 'game' in target ? target.game : null,
      'console' in target ? target.console : null, 'provider' in target ? target.provider : null,
      'appId' in target ? target.appId : null];
    if (mode === 'populate') statement.run(...values);
    else check(statement.get(...values), 'MEDIA_INDEX_MISMATCH');
  }
  check(db.prepare('SELECT count(*) FROM media_refs').pluck().get() === refs.size, 'MEDIA_INDEX_MISMATCH');
  return refs.size;
}
