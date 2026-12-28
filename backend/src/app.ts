import { bindCollection } from './context.js';
import { registerAccounts } from './accounts.js';
import { registerMedia } from './media.js';
import { PasswordBusy } from './password.js';
import { registerVirtualStats } from './routes/virtualStats.js';
import { scopeFor } from './routePolicy.js';
import { registerSteam } from './routes/steam.js';
import type { LibraryProvider } from './steam.js';
import fs from 'node:fs';
import path from 'node:path';
import Fastify, { LogController, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { DB } from './db.js';
import { CoverStore } from './covers.js';
import { ConsoleRepository } from './consoles.js';
import { registerAuth } from './auth.js';
import { HttpError } from './errors.js';
import { registerCoverRoutes } from './routes/covers.js';
import { registerConsoleRoutes } from './routes/consoles.js';
import { registerGameRoutes } from './routes/games.js';
import { registerImportRoutes } from './routes/import.js';
import { registerMetadataRoutes } from './routes/metadata.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { RawgSettings } from './rawgSettings.js';
import { IgdbError, type IgdbClientOptions } from './igdb.js';
import { IgdbSettings } from './igdbSettings.js';
import { registerIgdbRoutes } from './routes/igdb.js';
import { OcrClient, type OcrOptions } from './ocr.js';
import { GameRepository } from './games.js';
import { JSON_BODY_LIMIT, registerSecurity } from './security.js';
import { UpdateChecker, readAppVersion, type UpdateCheckerOptions } from './updateCheck.js';
import { MetadataError, type MetadataProvider } from './rawg.js';

export interface AppOptions {
  db: DB;
  steam?: { libraryFetch?: typeof fetch; provider?: LibraryProvider; origin?: string; fetchFn?: typeof fetch };
  dataDir: string;
  /** Built SPA directory. Skipped (API-only) when missing. */
  staticDir?: string;
  /** Replaces the client built from `rawg.envKey` (tests). */
  metadata?: MetadataProvider;
  /** RAWG_API_KEY and a fetch test hook. A key saved in Settings wins over both this and `metadata`. */
  rawg?: { envKey?: string; fetchFn?: typeof fetch };
  covers?: CoverStore;
  /** IGDB_CLIENT_ID / IGDB_CLIENT_SECRET (ADR-19) and client test hooks. Saved credentials win. */
  igdb?: { envClientId?: string; envClientSecret?: string; client?: IgdbClientOptions };
  /** ADR-15 photo import. Off unless `url` (OCR_URL) is set. Other fields are test hooks. */
  ocr?: Partial<OcrOptions> & { rawgBudgetMs?: number };
  logger?: FastifyServerOptions['logger'];
  trustProxy?: boolean;
  validation?: boolean;
  /** Running version; defaults to backend/package.json (ADR-14). */
  version?: string;
  /** GitHub release check (ADR-14). Off unless `token` is set. */
  updateCheck?: Pick<UpdateCheckerOptions, 'token' | 'fetchFn' | 'now'>;
}

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logController: new LogController({disableRequestLogging:true}),
    logger: opts.logger ?? false,
    bodyLimit: JSON_BODY_LIMIT,
    trustProxy: opts.trustProxy ?? false,
    ajv: { customOptions: { coerceTypes: 'array', removeAdditional: true, allErrors: false } },
    schemaErrorFormatter: (errors, dataVar) => {
      const e = errors[0];
      const field = `${dataVar}${e.instancePath}`;
      const allowed = (e.params as { allowedValues?: unknown[] }).allowedValues;
      const message = allowed ? `must be one of: ${allowed.filter((v) => v !== null).join(', ')}` : e.message;
      return new Error(`${field} ${message}`);
    },
  });

  // Check real registrations, including encapsulated uploads and Fastify's HEAD aliases.
  app.addHook('onRoute', ({ method, url }) => {
    for (const verb of Array.isArray(method) ? method : [method]) scopeFor(verb, url);
  });

  bindCollection(opts.db);
  const repo = new GameRepository(opts.db);
  const covers = opts.covers ?? new CoverStore(opts.dataDir);
  if (!opts.validation) await covers.init();

  // Accept an empty body on JSON requests (e.g. bodyless POST with a JSON content-type).
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      done(new HttpError(400, 'Invalid JSON body'), undefined);
    }
  });

  app.setErrorHandler((err: Error & { statusCode?: number; validation?: unknown }, req, reply) => {
    if (err instanceof PasswordBusy) return reply.header('Retry-After', 3).status(429).send({error:'Please try again shortly.'});
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ status }, 'request failed');
    const message = status >= 500 && !(err instanceof HttpError) && !(err instanceof MetadataError)
      ? 'Internal server error'
      : err.message;
    if (err instanceof IgdbError && err.retryAfter) reply.header('Retry-After', err.retryAfter);
    reply.status(status).send({ error: message });
  });

  await registerSecurity(app);
  await registerAuth(app, opts.db, !!opts.validation);
  registerAccounts(app, opts.db);
  registerMedia(app, opts.db, covers.dir);

  const rawg = new RawgSettings({
    ...opts.rawg,
    dataDir: opts.dataDir,
    fallback: opts.metadata,
    onReadError: (code) => app.log.warn({ code }, 'saved RAWG key cannot be read; ignoring it'),
  });
  const metadata = rawg.provider;

  const igdb = new IgdbSettings({
    ...opts.igdb,
    dataDir: opts.dataDir,
    onReadError: (code) => app.log.warn({ code }, 'saved IGDB credentials cannot be read; ignoring them'),
  });

  app.get('/api/health', async () => ({ ok: true, ...(opts.validation?{ready:false,validation:true}:{}), metadataEnabled: !!metadata(), igdbEnabled: !!igdb.client() }));

  const updates = new UpdateChecker({ ...opts.updateCheck, version: opts.version ?? readAppVersion(), log: app.log });
  app.get('/api/version', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return updates.info();
  });

  registerSteam(app, opts.db, opts.dataDir, igdb.client, opts.validation ? { validation: true } : opts.steam);
  registerVirtualStats(app, opts.db);
  registerGameRoutes(app, { repo, covers, metadata, igdb: igdb.client });
  const consoles = new ConsoleRepository(opts.db);
  registerCoverRoutes(app, { repo, consoles, covers });
  registerConsoleRoutes(app, { repo: consoles, covers });
  registerIgdbRoutes(app, { games: repo, consoles, covers, igdb: igdb.client });
  registerMetadataRoutes(app, { metadata });
  registerSettingsRoutes(app, { rawg, igdb });
  const ocrUrl = opts.ocr?.url?.trim();
  registerImportRoutes(app, {
    ocr: ocrUrl ? new OcrClient({ ...opts.ocr, url: ocrUrl }) : undefined,
    metadata,
    rawgBudgetMs: opts.ocr?.rawgBudgetMs,
  });


  const staticDir = opts.staticDir;
  const indexHtml = staticDir ? path.join(staticDir, 'index.html') : undefined;
  const hasSpa = !!indexHtml && fs.existsSync(indexHtml);
  if (staticDir && hasSpa) {
    await app.register(fastifyStatic, {
      root: staticDir,
      prefix: '/',
      wildcard: true,
      index: ['index.html'],
    });
  } else {
    app.log.warn({ staticDir }, 'SPA build not found; serving API only');
  }

  app.setNotFoundHandler((req, reply) => {
    const url = req.url.split('?')[0];
    const isApi = url === '/api' || url.startsWith('/api/');
    const isCover = url.startsWith('/covers/');
    if (hasSpa && !isApi && !isCover && (req.method === 'GET' || req.method === 'HEAD')) {
      return reply.type('text/html').header('Cache-Control', 'no-cache').sendFile('index.html', staticDir!);
    }
    return reply.status(404).send({ error: 'Not found' });
  });

  return app;
}
