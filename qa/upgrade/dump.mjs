// Runs in an app image on a data volume (stopped app). Prints the consoles and games tables (without
// the model and photo_url columns added in migrations 5 and 6), user_version, the column list and a hash of every stored file.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
const Database = createRequire('/app/backend/package.json')('better-sqlite3');
const db = new Database('/data/games.db', { readonly: true });
const drop = (rows) => rows.map(({ model, photo_url, ...rest }) => rest);
const files = {};
const walk = (dir) => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (!/^games\.db/.test(path.relative('/data', p))) files[path.relative('/data', p)] = createHash('sha256').update(readFileSync(p)).digest('hex'); } };
walk('/data');
// ROWS must be identical before and after migration 6; META describes the schema and the models.
console.log('ROWS ' + JSON.stringify({ consoles: drop(db.prepare('SELECT * FROM consoles ORDER BY id').all()), games: db.prepare('SELECT * FROM games ORDER BY id').all(), files }));
console.log('META ' + JSON.stringify({
  userVersion: db.pragma('user_version', { simple: true }),
  consoleColumns: db.prepare('PRAGMA table_info(consoles)').all().map((c) => c.name),
  models: safeModels(),
}));
function safeModels() {
  const cols = db.prepare('PRAGMA table_info(consoles)').all().map((c) => c.name);
  return cols.includes('model') ? db.prepare('SELECT model FROM consoles ORDER BY id').all().map((r) => r.model) : null;
}
