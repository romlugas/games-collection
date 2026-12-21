import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, setup, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await setup();
});
afterEach(async () => {
  await ctx.close();
});

const patch = (id: number, payload: Record<string, unknown>) =>
  ctx.app.inject({ method: 'PATCH', url: `/api/games/${id}`, payload });

describe('status changes and rating (regression)', () => {
  it('moves a game through every status and keeps the other fields', async () => {
    const g = await createGame(ctx.app, { title: 'Flow', platform: 'PC', status: 'wishlist', notes: 'keep me' });
    expect((await patch(g.id, { progress: 'playing' })).statusCode).toBe(400);
    expect((await patch(g.id, { status: 'owned' })).json().progress).toBeNull();
    for (const progress of ['unplayed', 'backlog', 'playing', 'on-hold', 'completed', 'completed-100', 'dropped', 'replaying']) {
      const res = await patch(g.id, { progress });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ status: 'owned', progress, title: 'Flow', platform: 'PC', notes: 'keep me' });
    }
    expect((await patch(g.id, { progress: 'wishlist' })).statusCode).toBe(400);
    expect((await patch(g.id, { status: 'wishlist' })).json()).toMatchObject({ status: 'wishlist', progress: null });
    expect((await patch(g.id, { status: 'owned', progress: 'playing' })).json().progress).toBe('playing');
    expect((await patch(g.id, { progress: null })).json().progress).toBeNull();
  });

  it('rejects an unknown status on create and patch', async () => {
    const bad = await ctx.app.inject({ method: 'POST', url: '/api/games', payload: { title: 'X', platform: 'PC', status: 'abandoned' } });
    expect(bad.statusCode).toBe(400);
    const g = await createGame(ctx.app, { title: 'X', platform: 'PC', status: 'owned' });
    expect((await patch(g.id, { status: 'abandoned' })).statusCode).toBe(400);
  });

  it('sets, changes and clears the rating, and rejects out-of-range values', async () => {
    const g = await createGame(ctx.app, { title: 'R', platform: 'PC', status: 'owned', progress: 'completed' });
    expect(g.rating).toBeNull();
    expect((await patch(g.id, { rating: 7 })).json().rating).toBe(7);
    expect((await patch(g.id, { rating: 10 })).json().rating).toBe(10);
    expect((await patch(g.id, { rating: null })).json().rating).toBeNull();
    for (const rating of [0, 11, -1, 5.5, 'high']) {
      expect((await patch(g.id, { rating })).statusCode).toBe(400);
    }
  });
});

describe('platform values (regression, ROM-50)', () => {
  it('stores and filters a free-text platform that is not in the fixed list', async () => {
    const g = await createGame(ctx.app, { title: 'Old', platform: 'Atari 2600 (my copy)', status: 'owned' });
    expect(g.platform).toBe('Atari 2600 (my copy)');
    expect((await ctx.app.inject(`/api/games?platform=${encodeURIComponent('Atari 2600 (my copy)')}`)).json().total).toBe(1);
    expect((await ctx.app.inject('/api/platforms')).json()).toContain('Atari 2600 (my copy)');
  });

  it('keeps an existing free-text platform when another field is edited', async () => {
    const g = await createGame(ctx.app, { title: 'Old', platform: 'Amiga 500', status: 'owned' });
    const res = await patch(g.id, { title: 'Older', rating: 8 });
    expect(res.json()).toMatchObject({ platform: 'Amiga 500', title: 'Older', rating: 8 });
  });
});

describe('wishlist and now playing (regression)', () => {
  it('filters wishlist games only, and playing games only', async () => {
    await createGame(ctx.app, { title: 'W1', platform: 'PC', status: 'wishlist' });
    await createGame(ctx.app, { title: 'P1', platform: 'PC', status: 'owned', progress: 'playing' });
    await createGame(ctx.app, { title: 'O1', platform: 'PC', status: 'owned' });
    const titles = async (q: string) => (await ctx.app.inject(`/api/games?${q}`)).json().items.map((g: { title: string }) => g.title);
    expect(await titles('status=wishlist')).toEqual(['W1']);
    expect(await titles('progress=playing')).toEqual(['P1']);
  });

  it('moving a wishlist game to owned removes it from the wishlist filter', async () => {
    const g = await createGame(ctx.app, { title: 'Bought', platform: 'PC', status: 'wishlist' });
    await patch(g.id, { status: 'owned' });
    expect((await ctx.app.inject('/api/games?status=wishlist')).json().total).toBe(0);
  });
});

describe('delete (regression)', () => {
  it('removes the game from lists and answers 404 afterwards', async () => {
    const g = await createGame(ctx.app, { title: 'Gone', platform: 'PC', status: 'owned' });
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/games/${g.id}` })).statusCode).toBe(204);
    expect((await ctx.app.inject('/api/games')).json().total).toBe(0);
    expect((await ctx.app.inject(`/api/games/${g.id}`)).statusCode).toBe(404);
  });
});

describe('RAWG disabled (regression)', () => {
  it('reports metadataEnabled false and manual create/edit still work', async () => {
    expect((await ctx.app.inject('/api/health')).json().metadataEnabled).toBe(false);
    expect((await ctx.app.inject('/api/metadata/search?q=zelda')).statusCode).toBe(503);
    const g = await createGame(ctx.app, { title: 'Manual', platform: 'Switch', status: 'owned' });
    expect((await patch(g.id, { notes: 'ok' })).statusCode).toBe(200);
  });
});
