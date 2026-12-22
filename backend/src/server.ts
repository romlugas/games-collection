import path from 'node:path';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { CoverStore } from './covers.js';
import { openDatabase } from './db.js';

const config = loadConfig();
const db = openDatabase(path.join(config.dataDir, 'games.db'));

const app = await buildApp({
  db,
  dataDir: config.dataDir,
  staticDir: config.staticDir,
  steam: { key: config.steamApiKey },
  rawg: { envKey: config.rawgApiKey },
  igdb: { envClientId: config.igdbClientId, envClientSecret: config.igdbClientSecret },
  covers: new CoverStore(config.dataDir),
  ocr: { url: config.ocrUrl },
  trustProxy: config.trustProxy,
  appPassword: config.appPassword,
  updateCheck: { token: config.updateCheck ? config.updateCheckToken : undefined },
  logger: { level: config.logLevel },
});

app.log.info(
  { dataDir: config.dataDir, staticDir: config.staticDir, rawgEnvKey: !!config.rawgApiKey, igdbEnvCredentials: !!(config.igdbClientId && config.igdbClientSecret), authEnabled: !!config.appPassword, photoImport: !!config.ocrUrl, updateCheck: config.updateCheck && !!config.updateCheckToken },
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
