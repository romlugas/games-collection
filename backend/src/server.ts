import { openInstance } from './maintenance/instance.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { CoverStore } from './covers.js';
import { startupBlock } from './maintenance/startup.js';

const config = loadConfig();
const blocked = startupBlock(config.dataDir);
if (blocked !== 'validation-required') {
  console.error('Atlas maintenance: %s. Server disabled. Inspect an offline copy.', blocked);
  process.exit(78);
}
const validation = process.env.ATLAS_VALIDATION === '1';
const db = (() => {
  try { return openInstance(config.dataDir,validation); }
  catch {
    console.error('Atlas maintenance: validation-required or invalid instance. Server disabled.');
    process.exit(78);
  }
})();

const app = await buildApp({
  db, validation,
  dataDir: config.dataDir,
  staticDir: config.staticDir,
  steam: { origin: process.env.ATLAS_PUBLIC_ORIGIN },
  rawg: { envKey: config.rawgApiKey },
  igdb: { envClientId: config.igdbClientId, envClientSecret: config.igdbClientSecret },
  covers: new CoverStore(config.dataDir),
  ocr: { url: config.ocrUrl },
  trustProxy: config.trustProxy,
  updateCheck: { token: !validation && config.updateCheck ? config.updateCheckToken : undefined },
  logger: { level: config.logLevel },
});

app.log.info(
  { dataDir: config.dataDir, staticDir: config.staticDir, rawgEnvKey: !!config.rawgApiKey, igdbEnvCredentials: !!(config.igdbClientId && config.igdbClientSecret), authEnabled: true, photoImport: !!config.ocrUrl, updateCheck: config.updateCheck && !!config.updateCheckToken },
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
