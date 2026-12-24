import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MetadataError, type MetadataDetails } from '../src/rawg.js';
import { createGame, FakeMetadata, imageFetch, PNG_1PX, setup, type TestContext } from './helpers.js';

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

const gta: MetadataDetails = {
  rawgId: 3498,
  title: 'Grand Theft Auto V',
  releaseDate: '2013-09-17',
  genres: ['Action'],
  description: 'Los Santos.',
  imageUrl: 'https://media.rawg.io/media/games/456/gta.jpg',
};

describe('without RAWG key', () => {
  it('returns 503 for preview and link', async () => {
    const ctx = await setup();
    const g = await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned' });
    expect((await ctx.app.inject('/api/metadata/games/1')).statusCode).toBe(503);
    const r = await ctx.app.inject({ method: 'POST', url: `/api/games/${g.id}/rawg-link`, payload: { rawgId: 1 } });
    expect(r.statusCode).toBe(503);
    await ctx.close();
  });
});

describe('RAWG preview and link', () => {
  let ctx: TestContext;
  let meta: FakeMetadata;
  let failImages = false;
  const link = (id: number | string, payload: unknown) =>
    ctx.app.inject({ method: 'POST', url: `/api/games/${id}/rawg-link`, payload: payload as object });

  beforeEach(async () => {
    meta = new FakeMetadata();
    meta.games.set(3498, { ...gta });
    meta.games.set(1, { ...gta, rawgId: 1, title: 'Other', imageUrl: null });
    failImages = false;
    ctx = await setup({
      metadata: meta,
      fetchFn: (async (...a: Parameters<typeof fetch>) => {
        if (failImages) throw new Error('network down');
        return imageFetch(...a);
      }) as typeof fetch,
    });
  });
  afterEach(async () => ctx.close());

  it('previews a game with a resized remote cover', async () => {
    const res = await ctx.app.inject('/api/metadata/games/3498');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      rawgId: 3498,
      title: 'Grand Theft Auto V',
      releaseDate: '2013-09-17',
      genres: ['Action'],
      description: 'Los Santos.',
      coverUrl: 'https://media.rawg.io/media/resize/420/-/games/456/gta.jpg',
    });
  });

  it('preview: 404, 400 and 502', async () => {
    expect((await ctx.app.inject('/api/metadata/games/999')).json()).toEqual({ error: 'RAWG game 999 not found' });
    expect((await ctx.app.inject('/api/metadata/games/0')).statusCode).toBe(400);
    expect((await ctx.app.inject('/api/metadata/games/abc')).statusCode).toBe(400);
    meta.getGame = async () => {
      throw new MetadataError('RAWG is unreachable');
    };
    expect((await ctx.app.inject('/api/metadata/games/3498')).statusCode).toBe(502);
  });

  it('links an unlinked game, replacing the title, and touches no user field', async () => {
    const g = await createGame(ctx.app, {
      title: 'gta 5', platform: 'PS5', status: 'owned', progress: 'playing', rating: 9, notes: 'mine',
    });
    const res = await link(g.id, { rawgId: 3498 });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      title: 'Grand Theft Auto V', rawgId: 3498, releaseDate: '2013-09-17', genres: ['Action'],
      description: 'Los Santos.', coverSource: 'rawg', platform: 'PS5', status: 'owned', progress: 'playing', rating: 9,
      notes: 'mine', createdAt: g.createdAt,
    });
    expect(res.json().coverUrl).toMatch(/^\/media\/test-context\//);
  });

  it('keepTitle true keeps the title, false replaces it', async () => {
    const g = await createGame(ctx.app, { title: 'Mine', platform: 'PC', status: 'owned' });
    expect((await link(g.id, { rawgId: 3498, keepTitle: true })).json().title).toBe('Mine');
    expect((await link(g.id, { rawgId: 3498, keepTitle: false })).json().title).toBe('Grand Theft Auto V');
  });

  it('relink with a failed cover download removes the old RAWG cover, link still saved', async () => {
    meta.games.set(2, { ...gta, rawgId: 2, title: 'Second' });
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 3498 });
    expect(g.coverUrl).toMatch(/^\/media\/test-context\//);
    failImages = true;
    const res = await link(g.id, { rawgId: 2 });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ rawgId: 2, title: 'Second', coverUrl: null, coverSource: null });
  });

  it('relink to a game without image removes the old RAWG cover', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 3498 });
    const res = await link(g.id, { rawgId: 1 });
    expect(res.json()).toMatchObject({ rawgId: 1, title: 'Other', coverUrl: null, coverSource: null });
  });

  it('same rawgId with a failed cover download keeps the old cover', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', rawgId: 3498 });
    failImages = true;
    const res = await link(g.id, { rawgId: 3498 });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ coverUrl: g.coverUrl, coverSource: 'rawg' });
  });

  it('keeps an uploaded cover', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned' });
    const up = await ctx.app.inject({
      method: 'POST',
      url: `/api/games/${g.id}/cover`,
      ...multipart([{ name: 'file', filename: 'a.png', type: 'image/png', data: PNG_1PX }]),
    });
    const res = await link(g.id, { rawgId: 3498 });
    expect(res.json()).toMatchObject({ coverUrl: up.json().coverUrl, coverSource: 'upload', rawgId: 3498 });
  });

  it('RAWG failure or unknown id leaves the game unchanged', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned', notes: 'n' });
    const before = (await ctx.app.inject(`/api/games/${g.id}`)).body;
    expect((await link(g.id, { rawgId: 999 })).statusCode).toBe(404);
    meta.getGame = async () => {
      throw new MetadataError('RAWG is unreachable', 504);
    };
    expect((await link(g.id, { rawgId: 3498 })).statusCode).toBe(504);
    expect((await ctx.app.inject(`/api/games/${g.id}`)).body).toBe(before);
  });

  it('validates the body and the game', async () => {
    const g = await createGame(ctx.app, { title: 'G', platform: 'PC', status: 'owned' });
    for (const bad of [{}, { rawgId: 0 }, { rawgId: 1.5 }, { rawgId: 1, keepTitle: 'x' }]) {
      expect((await link(g.id, bad)).statusCode).toBe(400);
    }
    expect((await link(999, { rawgId: 3498 })).json()).toEqual({ error: 'Game not found' });
  });
});
