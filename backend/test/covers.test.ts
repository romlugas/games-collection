import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db.js';
import { createGame, FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 1)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(16)]);

function multipart(parts: { name: string; filename?: string; type?: string; data: Buffer | string }[]) {
  const boundary = '----testboundary123';
  const chunks: Buffer[] = [];
  for (const p of parts) {
    let head = `--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"`;
    if (p.filename) head += `; filename="${p.filename}"`;
    head += '\r\n';
    if (p.type) head += `Content-Type: ${p.type}\r\n`;
    chunks.push(Buffer.from(head + '\r\n'), Buffer.from(p.data), Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

describe('cover upload and delete', () => {
  let ctx: TestContext;
  let gameId: number;
  const coversDir = () => path.join(ctx.dataDir, 'covers');
  const files = () => fs.readdirSync(coversDir()).filter((f) => !f.startsWith('.'));
  const upload = (id: number | string, data: Buffer | string, filename = 'cover.png', type = 'image/png', name = 'file') =>
    ctx.app.inject({
      method: 'POST',
      url: `/api/games/${id}/cover`,
      ...multipart([{ name, filename, type, data }]),
    });

  beforeEach(async () => {
    ctx = await setup();
    gameId = (await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned' })).id;
  });
  afterEach(async () => ctx.close());

  it('keeps copy photos separate from the cover and cleans up on replacement, removal and game deletion', async () => {
    const url = `/api/games/${gameId}`;
    const photo = (slot: string, data = PNG_1PX) => ctx.app.inject({
      method: 'POST', url: url + '/photos/' + slot, ...multipart([{ name: 'file', filename: 'copy.png', data }]),
    });
    const { coverUrl } = (await upload(gameId, JPEG)).json();
    const first = (await photo('front')).json().photos.front;
    expect((await photo('front', Buffer.from('broken'))).statusCode).toBe(415);
    expect((await photo('back')).json().photos.front).toBe(first);
    const next = (await photo('front')).json();
    expect(next.photos.front).not.toBe(first);
    expect((await ctx.app.inject(first)).statusCode).toBe(404);
    expect((await photo('contents')).json().coverUrl).toBe(coverUrl);
    expect(files()).toHaveLength(4);
    const removed = await ctx.app.inject({ method: 'DELETE', url: url + '/photos/back' });
    expect(removed.json().photos.back).toBeUndefined();
    expect(files()).toHaveLength(3);
    await ctx.app.inject({ method: 'DELETE', url });
    expect(files()).toEqual([]);
  });

  it('stores photos per console, preserves logos and removes replaced or deleted files', async () => {
    const url = '/api/consoles';
    const create = (copyImageFrom?: number) => ctx.app.inject({
      method: 'POST', url, payload: { platform: 'Switch', model: 'switch-lite', status: 'owned', copyImageFrom },
    });
    const { id } = (await create()).json();
    ctx.db.prepare("UPDATE consoles SET image_url = '/covers/logo.png', image_source = 'igdb' WHERE id = ?").run(id);
    const photo = `${url}/${id}/photo`;
    const send = (data: Buffer | string) => ctx.app.inject({
      method: 'POST', url: photo, ...multipart([{ name: 'file', filename: 'unit.png', data }]),
    });
    const first = (await send(PNG_1PX)).json();
    expect(first.photoUrl).toMatch(/^\/media\/test-context\/photo-\d+-[\w-]+\.png$/);
    expect((await send('invalid')).statusCode).toBe(415);
    expect((await ctx.app.inject(first.photoUrl)).statusCode).toBe(200);
    expect((await create(id)).json().photoUrl).toBeNull();
    const second = (await send(WEBP)).json();
    expect((await ctx.app.inject(first.photoUrl)).statusCode).toBe(404);
    const removed = await ctx.app.inject({ method: 'DELETE', url: photo });
    expect(removed.json()).toMatchObject({ photoUrl: null, imageUrl: '/media/test-context/logo.png', model: 'switch-lite' });
    expect((await ctx.app.inject(second.photoUrl)).statusCode).toBe(404);
    const last = (await send(JPEG)).json();
    await ctx.app.inject({ method: 'DELETE', url: `${url}/${id}` });
    expect((await ctx.app.inject(last.photoUrl)).statusCode).toBe(404);
    expect((await send(PNG_1PX)).statusCode).toBe(404);
  });

  it('uploads PNG, JPEG and WebP and serves them via private media', async () => {
    for (const [data, ext] of [[PNG_1PX, '.png'], [JPEG, '.jpg'], [WEBP, '.webp']] as const) {
      const res = await upload(gameId, data, 'whatever.bin', 'application/octet-stream');
      expect(res.statusCode).toBe(200);
      const game = res.json();
      expect(game.coverSource).toBe('upload');
      expect(game.coverUrl).toMatch(new RegExp(`^/media/test-context/${gameId}-[\\w-]+\\${ext}$`));
      const served = await ctx.app.inject(game.coverUrl);
      expect(served.statusCode).toBe(200);
      expect(served.rawPayload.equals(data)).toBe(true);
    }
  });

  it('replaces the file with a new name and removes the old one', async () => {
    const first = (await upload(gameId, PNG_1PX)).json();
    const second = (await upload(gameId, JPEG, 'b.jpg', 'image/jpeg')).json();
    expect(second.coverUrl).not.toBe(first.coverUrl);
    expect(files()).toEqual([path.basename(second.coverUrl)]);
    expect((await ctx.app.inject(`/api/games/${gameId}`)).json().coverUrl).toBe(second.coverUrl);
  });

  it('rejects content that is not JPG/PNG/WebP with 415, whatever the name or MIME type', async () => {
    const res = await upload(gameId, '<html><script>alert(1)</script></html>', 'cover.png', 'image/png');
    expect(res.statusCode).toBe(415);
    expect(await upload(gameId, Buffer.from('GIF89a....'), 'a.jpg', 'image/jpeg')).toMatchObject({ statusCode: 415 });
    expect(await upload(gameId, 'RIFFxxxxWAVE....', 'a.webp', 'image/webp')).toMatchObject({ statusCode: 415 });
    expect(files()).toEqual([]);
    expect((await ctx.app.inject(`/api/games/${gameId}`)).json()).toMatchObject({ coverUrl: null, coverSource: null });
  });

  it('answers 413 above 5 MiB and accepts exactly 5 MiB', async () => {
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(5 * 1024 * 1024)]);
    expect((await upload(gameId, big)).statusCode).toBe(413);
    expect(files()).toEqual([]);
    const exact = Buffer.concat([PNG_1PX, Buffer.alloc(5 * 1024 * 1024 - PNG_1PX.length)]);
    expect((await upload(gameId, exact)).statusCode).toBe(200);
  });

  it('answers 400 for a missing file, wrong field name, empty file or non-multipart request', async () => {
    const noParts = await ctx.app.inject({ method: 'POST', url: `/api/games/${gameId}/cover`, ...multipart([]) });
    expect(noParts.statusCode).toBe(400);
    expect((await upload(gameId, PNG_1PX, 'a.png', 'image/png', 'image')).statusCode).toBe(400);
    expect((await upload(gameId, Buffer.alloc(0))).statusCode).toBe(400);
    const json = await ctx.app.inject({ method: 'POST', url: `/api/games/${gameId}/cover`, payload: { a: 1 } });
    expect(json.statusCode).toBe(400);
    expect(json.json()).toHaveProperty('error');
  });

  it('answers 404 for an unknown game and 400 for a bad id', async () => {
    expect((await upload(9999, PNG_1PX)).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'DELETE', url: '/api/games/9999/cover' })).statusCode).toBe(404);
    expect((await upload('abc', PNG_1PX)).statusCode).toBe(400);
    expect(files()).toEqual([]);
  });

  it('never uses the client file name for the stored file', async () => {
    const res = await upload(gameId, PNG_1PX, '../../../etc/evil.png');
    expect(res.statusCode).toBe(200);
    expect(files()).toHaveLength(1);
    expect(files()[0]).toMatch(new RegExp(`^${gameId}-[\\w-]+\\.png$`));
    expect(fs.existsSync(path.join(ctx.dataDir, '..', 'etc'))).toBe(false);
  });

  it('DELETE removes the file and clears coverUrl and coverSource', async () => {
    await upload(gameId, PNG_1PX);
    expect(files()).toHaveLength(1);
    const res = await ctx.app.inject({ method: 'DELETE', url: `/api/games/${gameId}/cover` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: gameId, coverUrl: null, coverSource: null });
    expect(files()).toEqual([]);
    // Idempotent when there is no cover.
    const again = await ctx.app.inject({ method: 'DELETE', url: `/api/games/${gameId}/cover` });
    expect(again.statusCode).toBe(200);
  });

  it('deleting a game deletes its uploaded cover', async () => {
    await upload(gameId, PNG_1PX);
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/games/${gameId}` })).statusCode).toBe(204);
    expect(files()).toEqual([]);
  });

  it('does not accept multipart on other routes', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/games',
      ...multipart([{ name: 'title', data: 'x' }]),
    });
    expect(res.statusCode).toBe(415);
  });
});

describe('coverSource with RAWG', () => {
  let ctx: TestContext;
  let meta: FakeMetadata;
  beforeEach(async () => {
    meta = new FakeMetadata();
    meta.games.set(1, {
      rawgId: 1,
      title: 'G',
      releaseDate: '2020-01-01',
      genres: ['RPG'],
      description: 'd',
      imageUrl: 'https://media.rawg.io/media/games/1/g.jpg',
    });
    ctx = await setup({ metadata: meta });
  });
  afterEach(async () => ctx.close());

  it('creating a game with rawgId sets coverSource rawg', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 1 });
    expect(g).toMatchObject({ coverSource: 'rawg' });
    expect(g.coverUrl).toMatch(/^\/media\/test-context\//);
  });

  it('refresh-metadata keeps an uploaded cover but still updates other fields', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 1 });
    const up = await ctx.app.inject({
      method: 'POST',
      url: `/api/games/${g.id}/cover`,
      ...multipart([{ name: 'file', filename: 'a.png', type: 'image/png', data: PNG_1PX }]),
    });
    const uploaded = up.json();
    meta.games.get(1)!.genres = ['Action'];
    const res = await ctx.app.inject({ method: 'POST', url: `/api/games/${g.id}/refresh-metadata` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ coverUrl: uploaded.coverUrl, coverSource: 'upload', genres: ['Action'] });
    const files = fs.readdirSync(path.join(ctx.dataDir, 'covers'));
    expect(files).toEqual([path.basename(uploaded.coverUrl)]);
  });

  it('refresh-metadata replaces a RAWG cover and a deleted cover can be re-fetched', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 1 });
    await ctx.app.inject({ method: 'DELETE', url: `/api/games/${g.id}/cover` });
    const res = await ctx.app.inject({ method: 'POST', url: `/api/games/${g.id}/refresh-metadata` });
    expect(res.json()).toMatchObject({ coverSource: 'rawg' });
    expect(res.json().coverUrl).toMatch(/^\/media\/test-context\//);
  });
});

describe('migration 2 (cover_source) on an existing database', () => {
  it('backfills rawg where a cover exists and leaves the rest null', () => {
    const db = new Database(':memory:');
    // Simulate a database created by migration 1 only.
    db.exec(`
      CREATE TABLE games (
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, platform TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('owned','wishlist','playing','completed')),
        rating INTEGER, notes TEXT, cover_url TEXT, rawg_id INTEGER, release_date TEXT,
        genres TEXT NOT NULL DEFAULT '[]', description TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_games_platform ON games (platform);
      CREATE INDEX idx_games_status ON games (status);
      INSERT INTO games (title, platform, status, cover_url, created_at, updated_at)
        VALUES ('With', 'PC', 'owned', '/covers/1-1.jpg', 't', 't'), ('Without', 'PC', 'owned', NULL, 't', 't');
      PRAGMA user_version = 1;
    `);
    migrate(db);
    const rows = db.prepare('SELECT title, cover_source FROM games ORDER BY id').all();
    expect(rows).toEqual([
      { title: 'With', cover_source: 'rawg' },
      { title: 'Without', cover_source: null },
    ]);
    expect(db.pragma('user_version', { simple: true })).toBe(12);
    expect(() => db.prepare("UPDATE games SET cover_source = 'bogus'").run()).toThrow();
    migrate(db); // idempotent
    db.close();
  });
});
