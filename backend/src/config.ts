import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  staticDir: string;
  steamApiKey: string | undefined;
  rawgApiKey: string | undefined;
  /** Twitch application for IGDB images (ADR-19); used only when both are set. Never log the secret. */
  igdbClientId: string | undefined;
  igdbClientSecret: string | undefined;
  logLevel: string;
  /** Fastify `trustProxy`: honour X-Forwarded-For so per-IP limits see the real client. */
  trustProxy: boolean;
  /** Enables the built-in login when set (ADR-5). Never log it. */
  appPassword: string | undefined;
  /** ADR-15: base URL of the `ocr` service (e.g. http://ocr:8000). Unset or empty = photo import off. */
  ocrUrl: string | undefined;
  /** ADR-14: GitHub release check on unless UPDATE_CHECK is `false`/`0`. Also needs the token. */
  updateCheck: boolean;
  /** Read-only GitHub token for the release check. Never log it. */
  updateCheckToken: string | undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number.parseInt(env.PORT || '8080', 10);
  return {
    port: Number.isFinite(port) ? port : 8080,
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || '/data'),
    // src/ or dist/ -> backend/ -> repo root -> frontend/dist
    staticDir: path.resolve(env.STATIC_DIR || path.join(here, '..', '..', 'frontend', 'dist')),
    steamApiKey: env.STEAM_API_KEY?.trim() || undefined,
    rawgApiKey: env.RAWG_API_KEY?.trim() || undefined,
    igdbClientId: env.IGDB_CLIENT_ID?.trim() || undefined,
    igdbClientSecret: env.IGDB_CLIENT_SECRET?.trim() || undefined,
    logLevel: env.LOG_LEVEL || 'info',
    appPassword: env.APP_PASSWORD || undefined,
    ocrUrl: env.OCR_URL?.trim() || undefined,
    updateCheck: !['false', '0'].includes((env.UPDATE_CHECK || '').trim().toLowerCase()),
    updateCheckToken: env.UPDATE_CHECK_TOKEN?.trim() || undefined,
    trustProxy: ['1', 'true'].includes((env.TRUST_PROXY || '').trim().toLowerCase()),
  };
}
