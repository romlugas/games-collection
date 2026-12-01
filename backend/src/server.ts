import path from 'node:path';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { CoverStore } from './covers.js';
import { openDatabase } from './db.js';
import { RawgClient } from './rawg.js';

const config = loadConfig();
const db = openDatabase(path.join(config.dataDir, 'games.db'));

const app = await buildApp({
  db,
  dataDir: config.dataDir,
  staticDir: config.staticDir,
  metadata: config.rawgApiKey ? new RawgClient(config.rawgApiKey) : undefined,
  covers: new CoverStore(config.dataDir),
  ocr: { url: config.ocrUrl },
  trustProxy: config.trustProxy,
  appPassword: config.appPassword,
  updateCheck: { token: config.updateCheck ? config.updateCheckToken : undefined },
  logger: { level: config.logLevel },
});

app.log.info(
  { dataDir: config.dataDir, staticDir: config.staticDir, metadataEnabled: !!config.rawgApiKey, authEnabled: !!config.appPassword, photoImport: !!config.ocrUrl, updateCheck: config.updateCheck && !!config.updateCheckToken },
  'starting games-collection backend',
);

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'shutting down');
  try {
    await app.close();
  } finally {
    db.close();
    process.exit(0);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  db.close();
  process.exit(1);
}
