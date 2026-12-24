import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { constants, closeSync, fstatSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DB } from './db.js';
import { HttpError } from './errors.js';

// Only ciphertext goes into SQLite. Back up the independent file with the
// protected volume. A database export alone cannot unlock personal API keys.
export class SteamCredentials {
  constructor(
    private db: DB,
    private directory: string,
  ) {}

  private master(create = false) {
    const file = join(this.directory, 'steam-vault.key');
    const read = () => {
      const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const stat = fstatSync(fd);
        if (!stat.isFile() || stat.size !== 32 || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0))
          throw new Error('Vault file permissions');
        return readFileSync(fd);
      } finally {
        closeSync(fd);
      }
    };
    try {
      return read();
    } catch (e) {
      if (
        !create ||
        (e as NodeJS.ErrnoException).code !== 'ENOENT' ||
        this.db.prepare('SELECT 1 FROM steam_credentials LIMIT 1').get()
      )
        throw this.unavailable();
      try {
        writeFileSync(file, randomBytes(32), { mode: 0o600, flag: 'wx', flush: true });
        return read();
      } catch {
        throw this.unavailable();
      }
    }
  }

  private unavailable() {
    return new HttpError(503, 'Steam key storage unavailable. Check the protected volume.');
  }

  has(collection: string) {
    return !!this.db.prepare('SELECT 1 FROM steam_credentials WHERE collection_id=?').get(collection);
  }

  read(collection: string, id: string) {
    const data = this.db
      .prepare('SELECT secret FROM steam_credentials WHERE collection_id=?')
      .pluck()
      .get(collection) as Buffer | undefined;
    if (!data) throw new HttpError(400, 'Enter your personal Steam Web API key in Settings.');
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.master(), data.subarray(0, 12));
      decipher.setAuthTag(data.subarray(12, 28));
      decipher.setAAD(Buffer.from(JSON.stringify([collection, id])));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
    } catch {
      throw this.unavailable();
    }
  }

  save(collection: string, id: string, key: string) {
    const master = this.master(true);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', master, iv);
    cipher.setAAD(Buffer.from(JSON.stringify([collection, id])));
    const encrypted = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
    const fingerprint = createHmac('sha256', master)
      .update('steam-api-key:' + key.toUpperCase())
      .digest();
    if (
      this.db
        .prepare('SELECT 1 FROM steam_credentials WHERE fingerprint=? AND collection_id<>?')
        .get(fingerprint, collection)
    )
      throw new HttpError(409, 'Use your own personal Steam API key.');
    this.db
      .prepare(
        `INSERT INTO steam_credentials(collection_id,secret,fingerprint) VALUES(?,?,?)
      ON CONFLICT(collection_id) DO UPDATE SET secret=excluded.secret,fingerprint=excluded.fingerprint`,
      )
      .run(collection, Buffer.concat([iv, cipher.getAuthTag(), encrypted]), fingerprint);
  }
}
