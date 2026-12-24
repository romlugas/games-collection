import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RawgClient, rawgResized } from '../src/rawg.js';
import { createGame, FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';

describe('without RAWG key', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await setup();
  });
  afterEach(async () => ctx.close());

  it('returns 503 for metadata endpoints', async () => {
    expect((await ctx.app.inject('/api/metadata/anything')).statusCode).toBe(404);
    for (const url of ['/api/metadata/search?q=zelda']) {
      const res = await ctx.app.inject(url);
      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({ error: 'Metadata lookup disabled' });
    }
    const g = await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned' });
    const refresh = await ctx.app.inject({ method: 'POST', url: `/api/games/${g.id}/refresh-metadata` });
    expect(refresh.statusCode).toBe(503);
  });

  it('still creates games with a rawgId (no fill)', async () => {
    const g = await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned', rawgId: 5 });
    expect(g).toMatchObject({ rawgId: 5, coverUrl: null, genres: [] });
  });
});

describe('with RAWG (mocked)', () => {
  let ctx: TestContext;
  let meta: FakeMetadata;

  beforeEach(async () => {
    meta = new FakeMetadata();
    meta.games.set(3498, {
      rawgId: 3498,
      title: 'Grand Theft Auto V',
      releaseDate: '2013-09-17',
      genres: ['Action', 'Adventure'],
      description: 'Los Santos.',
      imageUrl: 'https://media.rawg.io/media/games/456/gta.jpg',
    });
    ctx = await setup({ metadata: meta });
  });
  afterEach(async () => ctx.close());

  it('reports metadata enabled', async () => {
    expect((await ctx.app.inject('/api/health')).json()).toEqual({ ok: true, metadataEnabled: true, igdbEnabled: false });
  });

  it('searches metadata', async () => {
    const res = await ctx.app.inject('/api/metadata/search?q=grand');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      results: [
        {
          rawgId: 3498,
          title: 'Grand Theft Auto V',
          releaseDate: '2013-09-17',
          coverUrl: 'https://media.rawg.io/media/games/456/gta.jpg',
          platforms: ['PC'],
        },
      ],
    });
    expect((await ctx.app.inject('/api/metadata/search')).statusCode).toBe(400);
    expect((await ctx.app.inject('/api/metadata/search?q=%20')).statusCode).toBe(400);
  });

  it('fills metadata and caches the cover on create; serves and deletes it', async () => {
    const g = await createGame(ctx.app, { title: 'GTA V', platform: 'PS5', status: 'owned', rawgId: 3498 });
    expect(g).toMatchObject({
      title: 'GTA V',
      rawgId: 3498,
      releaseDate: '2013-09-17',
      genres: ['Action', 'Adventure'],
      description: 'Los Santos.',
    });
    expect(g.coverUrl).toMatch(/^\/media\/test-context\/\d+-\d+-[a-f0-9]+\.png$/);
    const file = path.join(ctx.dataDir, 'covers', path.basename(g.coverUrl));
    expect(fs.readFileSync(file)).toEqual(PNG_1PX);

    const img = await ctx.app.inject(g.coverUrl);
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.rawPayload).toEqual(PNG_1PX);

    expect((await ctx.app.inject('/covers/missing.png')).statusCode).toBe(404);

    await ctx.app.inject({ method: 'DELETE', url: `/api/games/${g.id}` });
    expect(fs.existsSync(file)).toBe(false);
  });

  it('keeps the game when the RAWG id is unknown', async () => {
    const g = await createGame(ctx.app, { title: 'Ghost', platform: 'PC', status: 'owned', rawgId: 1 });
    expect(g).toMatchObject({ rawgId: 1, coverUrl: null, genres: [] });
  });

  it('refreshes metadata and replaces the cached cover', async () => {
    const g = await createGame(ctx.app, { title: 'GTA V', platform: 'PC', status: 'owned', rawgId: 3498 });
    meta.games.get(3498)!.genres = ['Action'];
    await new Promise((r) => setTimeout(r, 5));

    const res = await ctx.app.inject({ method: 'POST', url: `/api/games/${g.id}/refresh-metadata` });
    expect(res.statusCode).toBe(200);
    const refreshed = res.json();
    expect(refreshed.genres).toEqual(['Action']);
    expect(refreshed.coverUrl).not.toBe(g.coverUrl);
    expect(fs.existsSync(path.join(ctx.dataDir, 'covers', path.basename(g.coverUrl)))).toBe(false);
    expect(fs.existsSync(path.join(ctx.dataDir, 'covers', path.basename(refreshed.coverUrl)))).toBe(true);
  });

  it('refresh-metadata errors: not linked, unknown game, unknown RAWG id', async () => {
    const manual = await createGame(ctx.app, { title: 'M', platform: 'PC', status: 'owned' });
    expect((await ctx.app.inject({ method: 'POST', url: `/api/games/${manual.id}/refresh-metadata` })).statusCode).toBe(400);
    expect((await ctx.app.inject({ method: 'POST', url: '/api/games/999/refresh-metadata' })).statusCode).toBe(404);
    await ctx.app.inject({ method: 'PATCH', url: `/api/games/${manual.id}`, payload: { rawgId: 777 } });
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/api/games/${manual.id}/refresh-metadata`,
      headers: { 'content-type': 'application/json' },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toContain('RAWG');
  });
});

describe('RawgClient', () => {
  const KEY = 'secret-key-123';

  it('maps search results and sends the key only to RAWG', async () => {
    const calls: string[] = [];
    const client = new RawgClient(KEY, async (url) => {
      calls.push(String(url));
      return Response.json({
        results: [
          {
            id: 1,
            name: 'Portal',
            released: '2007-10-09',
            background_image: 'https://media.rawg.io/media/games/1/p.jpg',
            platforms: [{ platform: { name: 'PC' } }, { platform: { name: 'Xbox 360' } }],
          },
        ],
      });
    });
    expect(await client.search('portal')).toEqual([
      {
        rawgId: 1,
        title: 'Portal',
        releaseDate: '2007-10-09',
        coverUrl: 'https://media.rawg.io/media/resize/420/-/games/1/p.jpg',
        platforms: ['PC', 'Xbox 360'],
      },
    ]);
    const url = new URL(calls[0]);
    expect(url.origin).toBe('https://api.rawg.io');
    expect(url.searchParams.get('search')).toBe('portal');
    expect(url.searchParams.get('key')).toBe(KEY);
  });

  it('maps details, handles 404 and hides the key in errors', async () => {
    const client = new RawgClient(KEY, async (url) => {
      const u = String(url);
      if (u.includes('/games/404')) return new Response('nope', { status: 404 });
      if (u.includes('/games/500')) return new Response('boom', { status: 500 });
      if (u.includes('/games/0')) throw new Error(`fetch failed for ${u}`);
      return Response.json({ id: 2, name: 'Portal 2', released: null, genres: [{ name: 'Puzzle' }], description_raw: ' Fun ' });
    });
    expect(await client.getGame(2)).toEqual({
      rawgId: 2,
      title: 'Portal 2',
      releaseDate: null,
      genres: ['Puzzle'],
      description: 'Fun',
      imageUrl: null,
    });
    expect(await client.getGame(404)).toBeUndefined();
    await expect(client.getGame(500)).rejects.toThrow('HTTP 500');
    const err = await client.getGame(0).catch((e: Error) => e);
    expect(String((err as Error).message)).not.toContain(KEY);
  });

  it('rewrites only RAWG media URLs for resizing', () => {
    expect(rawgResized('https://media.rawg.io/media/games/a/b.jpg', 640)).toBe(
      'https://media.rawg.io/media/resize/640/-/games/a/b.jpg',
    );
    expect(rawgResized('https://media.rawg.io/media/resize/640/-/games/a/b.jpg', 640)).toBe(
      'https://media.rawg.io/media/resize/640/-/games/a/b.jpg',
    );
    expect(rawgResized('https://example.com/x.jpg', 640)).toBe('https://example.com/x.jpg');
    expect(rawgResized(null, 640)).toBeNull();
  });
});
