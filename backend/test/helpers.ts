import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp, type AppOptions } from '../src/app.js';
import { CoverStore } from '../src/covers.js';
import { openDatabase, type DB } from '../src/db.js';
import type { MetadataDetails, MetadataProvider, MetadataSearchResult } from '../src/rawg.js';

export interface TestContext {
  app: FastifyInstance;
  db: DB;
  dataDir: string;
  close(): Promise<void>;
}

export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Fetch stub that serves a tiny PNG for any URL. */
export const imageFetch: typeof fetch = async () =>
  new Response(PNG_1PX, { status: 200, headers: { 'content-type': 'image/png' } });

export class FakeMetadata implements MetadataProvider {
  games = new Map<number, MetadataDetails>();
  searches: string[] = [];
  async search(query: string): Promise<MetadataSearchResult[]> {
    this.searches.push(query);
    return [...this.games.values()]
      .filter((g) => g.title.toLowerCase().includes(query.toLowerCase()))
      .map((g) => ({
        rawgId: g.rawgId,
        title: g.title,
        releaseDate: g.releaseDate,
        coverUrl: g.imageUrl,
        platforms: ['PC'],
      }));
  }
  async getGame(rawgId: number): Promise<MetadataDetails | undefined> {
    return this.games.get(rawgId);
  }
}

export async function setup(
  opts: { steam?: AppOptions['steam']; metadata?: MetadataProvider; staticDir?: string; fetchFn?: typeof fetch; appPassword?: string; trustProxy?: boolean; version?: string; updateCheck?: AppOptions['updateCheck']; logger?: AppOptions['logger']; ocr?: AppOptions['ocr']; igdb?: AppOptions['igdb'] } = {},
): Promise<TestContext> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'games-test-'));
  const db = openDatabase(':memory:');
  const app = await buildApp({
    db,
    dataDir,
    staticDir: opts.staticDir,
    steam: opts.steam,
    metadata: opts.metadata,
    appPassword: opts.appPassword,
    trustProxy: opts.trustProxy,
    logger: opts.logger,
    ocr: opts.ocr,
    igdb: opts.igdb,
    version: opts.version ?? '0.2.0',
    updateCheck: opts.updateCheck,
    covers: new CoverStore(dataDir, opts.fetchFn ?? imageFetch),
  });
  return {
    app,
    db,
    dataDir,
    async close() {
      await app.close();
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export async function createGame(app: FastifyInstance, body: Record<string, unknown>) {
  const res = await app.inject({ method: 'POST', url: '/api/games', payload: body });
  if (res.statusCode !== 201) throw new Error(`create failed: ${res.statusCode} ${res.body}`);
  return res.json();
}
