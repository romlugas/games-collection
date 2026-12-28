import fs from 'node:fs';
import path from 'node:path';
import { supported } from './source.js';
import { version13 } from './schema13.js';

export type BlockedState = 'wrong-volume' | 'unreadable' | 'unknown-schema' | 'migration-required' | 'inspect-offline' | 'validation-required';

/** No opening SQLite, starting Fastify, writing logs to the data volume or
 * constructing network clients until the instance is known to be ready.
 * Header values are diagnostic only. Never authorize access from this probe.
 */
export function startupBlock(directory: string): BlockedState | undefined {
  try {
    const file = path.join(directory, 'games.db');
    if (!fs.lstatSync(directory, { throwIfNoEntry: false })?.isDirectory() ||
        !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return 'wrong-volume';
    // The main header can be stale in WAL mode. Never checkpoint a source.
    for (const suffix of ['-wal', '-journal']) {
      const fileInfo = fs.lstatSync(file + suffix, { throwIfNoEntry: false });
      if (fileInfo && (!fileInfo.isFile() || fileInfo.size > 0)) return 'inspect-offline';
    }
    const header = Buffer.alloc(100);
    const fd = fs.openSync(file, 'r');
    try {
      if (fs.readSync(fd, header) !== header.length || header.toString('latin1', 0, 16) !== 'SQLite format 3\0') {
        return 'unreadable';
      }
    } finally {
      fs.closeSync(fd);
    }
    const version = header.readUInt32BE(60);
    if (supported.some(v => v === version)) return 'migration-required';
    // The header never authorizes access, even if a candidate claims to be active.
    if (version === version13) return 'validation-required';
    return 'unknown-schema';
  } catch {
    return 'unreadable';
  }
}
