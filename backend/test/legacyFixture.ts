import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrate } from '../src/db.js';
import type { LegacyVersion } from '../src/maintenance/source.js';
import { PNG_1PX } from './helpers.js';

/** Disposable databases built from the unmodified historical migrations.
 * APP_PASSWORD was an environment setting, never an attribute of a row. */
export function legacyFixture(version: LegacyVersion, protectedLogin = false) {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'atlas-legacy-'));
  const cleanup = () => fs.rmSync(root, { recursive: true, force: true });
  const dir = path.join(root, 'snapshot');
  const covers = path.join(dir, 'covers');
  fs.mkdirSync(covers, { recursive: true });
  const file = path.join(dir, 'games.db');
  const appPassword = protectedLogin ? 'fictional-shared-passphrase' : undefined;
  const db = new Database(file);
  try {
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    migrate(db, version);
    const images = ['cover.png', 'logo.png', 'unit.png'];
    db.exec(`
      INSERT INTO games(id,title,platform,status,progress,rating,notes,cover_url,cover_source,created_at,updated_at)
      VALUES (1,'Fixture Alpha','PC','owned','playing',8,'Private note','/covers/cover.png','upload','2025','2026'),
        (2,'Fixture Beta','PC','wishlist',NULL,NULL,'',NULL,NULL,'2025','2026');
      INSERT INTO consoles(id,platform,status,serial_number,purchase_price,image_url,photo_url,created_at,updated_at)
      VALUES (1,'PC','owned','EXAMPLE-001',12500,'/covers/logo.png','/covers/unit.png','2025','2026'),
        (2,'PS5','wishlist',NULL,NULL,NULL,NULL,'2025','2026');
      UPDATE sqlite_sequence SET seq=42 WHERE name='games';
    `);
    if (version >= 8) {
      images.push('front.png', 'back.png', 'contents.png');
      db.exec(`
        UPDATE games SET photos='{"front":"/covers/front.png","back":"/covers/back.png","contents":"/covers/contents.png"}',
          favorite=1, copy_details='{"paid":100,"value":240}', playthrough='{"minutes":120}' WHERE id=1;
      `);
    }
    if (version === 12) {
      db.exec(`
        UPDATE steam_settings SET steamId='76561198000000000',hours=24,lastSuccess=1000,nextRun=2000;
        INSERT INTO steam_exclusions VALUES (25,'Skipped');
        INSERT INTO virtual_games(provider,appId,title,minutes,imported,synced,favorite)
          VALUES ('Steam',7,'Fixture Alpha',90,1,2,1), ('Steam',8,'Other',12,3,4,0);
        INSERT INTO virtual_playtime_samples VALUES ('Steam',7,'reading-1',100,70),('Steam',7,'reading-2',120,90);
        INSERT INTO steam_history VALUES (1,1000,'manual',2,0,0,0,'Fixture report');
        -- Replace clock-generated migration and trigger events with fixed observations.
        DELETE FROM virtual_library_changes;
        INSERT INTO virtual_library_changes VALUES ('Steam',10,0,2,0),('Steam',25,0,1,1);
      `);
    }
    for (const name of images) fs.writeFileSync(path.join(covers, name), PNG_1PX);
    fs.writeFileSync(path.join(dir, 'rawg-key'), 'not-a-real-rawg-key');
    fs.writeFileSync(path.join(dir, 'igdb-credentials'), 'not-real-igdb-credentials');
  } finally {
    db.close();
  }
  return { root, dir, file, covers, appPassword, cleanup };
}
