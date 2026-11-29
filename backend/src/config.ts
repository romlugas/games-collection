import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  staticDir: string;
  rawgApiKey: string | undefined;
  logLevel: string;
  /** Fastify `trustProxy`: honour X-Forwarded-For so per-IP limits see the real client. */
  trustProxy: boolean;
  /** Enables the built-in login when set (ADR-5). Never log it. */
  appPassword: string | undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number.parseInt(env.PORT || '8080', 10);
  return {
    port: Number.isFinite(port) ? port : 8080,
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || '/data'),
    // src/ or dist/ -> backend/ -> repo root -> frontend/dist
    staticDir: path.resolve(env.STATIC_DIR || path.join(here, '..', '..', 'frontend', 'dist')),
    rawgApiKey: env.RAWG_API_KEY?.trim() || undefined,
    logLevel: env.LOG_LEVEL || 'info',
    appPassword: env.APP_PASSWORD || undefined,
    trustProxy: ['1', 'true'].includes((env.TRUST_PROXY || '').trim().toLowerCase()),
  };
}
