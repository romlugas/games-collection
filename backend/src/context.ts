import { AsyncLocalStorage } from 'node:async_hooks';
import type { DB } from './db.js';
import { HttpError } from './errors.js';

export interface Actor {
  readonly userId: string;
  readonly collectionId: string;
  readonly role: 'member' | 'admin';
  readonly contextId: string;
  readonly valid: () => boolean;
}

export const actors = new AsyncLocalStorage<Actor>();
export function actor(): Actor {
  const identity = actors.getStore();
  if (!identity) throw new HttpError(401, 'Sign in required.');
  return identity;
}

export function stillActive() {
  const identity = actor();
  if (!identity.valid()) throw new HttpError(401, 'Sign in again.');
  return identity;
}

// Identity is scoped to the current request or scheduled job, never the connection.
// SQLite evaluates the function at execution, including for reused statements.
export function bindCollection(db: DB) {
  db.function('atlas_collection', () => actor().collectionId);
  for (const table of [
    'games',
    'consoles',
    'virtual_games',
    'steam_settings',
    'steam_history',
    'steam_exclusions',
    'virtual_playtime_samples',
    'virtual_library_changes',
  ]) {
    db.exec(`CREATE TEMP VIEW IF NOT EXISTS my_${table} AS
      SELECT * FROM main.${table} WHERE collection_id=atlas_collection()`);
  }
}
