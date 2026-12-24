import { SteamCredentials } from '../src/steamCredentials.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp, type AppOptions } from '../src/app.js';
import { CoverStore } from '../src/covers.js';
import Database from 'better-sqlite3';
import { digestToken,csrfFor,randomToken } from '../src/auth.js';
import { hashPassword } from '../src/password.js';
import { schema13,triggers13 } from '../src/maintenance/schema13.js';
import { type DB } from '../src/db.js';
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
  const db = new Database(':memory:');
  const app = await testApp({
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

export const testHeaders = new WeakMap<FastifyInstance,Record<string,string>>();
export async function testApp(options:AppOptions & {appPassword?:string}) {
  const {db, appPassword} = options;
  if (!db.pragma('user_version',{simple:true})) {
    db.exec(schema13+triggers13+'; PRAGMA user_version=13');
    const password=appPassword ? await hashPassword(appPassword) : '$argon2id$test';
    db.prepare("INSERT INTO users VALUES('owner','owner','Owner',?,'admin','active',1,1)").run(password);
    db.exec("INSERT INTO collections VALUES('test','owner',1)");
    db.prepare("INSERT INTO steam_settings(collection_id,steamId) VALUES ('test',?)")
      .run(options.steam?.provider ? '76561198000000000' : '');
    if (options.steam?.provider)
      new SteamCredentials(db,options.dataDir).save('test','76561198000000000','A'.repeat(32));
  }
  db.exec("INSERT OR IGNORE INTO virtual_library_changes(collection_id,provider,at) VALUES ('test','Steam',1)");
  const app = await buildApp(options);
  const raw=randomToken();
  const now=Date.now();
  if (!appPassword) db.prepare("INSERT OR REPLACE INTO sessions VALUES (?,'owner','test-context',?,?,?,NULL)")
    .run(digestToken(raw),now,now,now+30*86400000);
  testHeaders.set(app,{'x-atlas-protocol':'20',cookie:'atlas_session='+raw,'x-atlas-context':'test-context','x-atlas-csrf':csrfFor(raw)});
  const inject=app.inject.bind(app);
  app.inject=((input:string|{headers?:Record<string,string>})=>{
    const args=typeof input==='string'? {url:input,headers:{}}:input;
    return inject({...args,headers:{ 'x-atlas-protocol':'20',origin:'http://localhost',
      ...(!appPassword?{cookie:'atlas_session='+raw,'x-atlas-context':'test-context','x-atlas-csrf':csrfFor(raw)}:{}),
      ...args.headers }});
  }) as typeof app.inject;
  return app;
}
