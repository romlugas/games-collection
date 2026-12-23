import Database from 'better-sqlite3';
import { migrate } from '../src/db.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, setup, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await setup();
});
afterEach(async () => {
  await ctx.close();
});

describe('health', () => {
  it('reports metadata disabled without a provider', async () => {
    const res = await ctx.app.inject('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, metadataEnabled: false, igdbEnabled: false });
  });
});

describe('CRUD', () => {
  it('saves personal sections independently and preserves them across collection changes', async () => {
    const game = await createGame(ctx.app, { title: 'Summit', platform: 'Switch', status: 'owned' });
    const url = `/api/games/${game.id}`;
    const patch = (payload: object) => ctx.app.inject({ method: 'PATCH', url, payload });
    const copyDetails = { format: 'Physical', acquired: '2024-02-29', paid: 0, value: 5000, location: 'Shelf 2' };
    const playthrough = { minutes: 425, percent: 0, completions: 1, started: '2024-02-29', lastPlayed: '2025-01-05' };
    await patch({ copyDetails, photos: { front: '/covers/other.jpg' }, backdropUrl: 'https://example.com' });
    await patch({ playthrough, favorite: true });
    await patch({ status: 'wishlist' });
    await patch({ status: 'owned' });
    expect((await ctx.app.inject(url)).json()).toMatchObject({ copyDetails, playthrough, favorite: true, backdropUrl: null });
    expect((await ctx.app.inject(url)).json().photos).toEqual({});
    expect((await patch({ copyDetails: {} })).json().copyDetails).toEqual({});
    expect((await ctx.app.inject(url)).json().playthrough).toEqual(playthrough);
  });

  it('rejects invalid personal data before changing the game', async () => {
    const game = await createGame(ctx.app, { title: 'Summit', platform: 'Switch', status: 'owned' });
    const url = `/api/games/${game.id}`;
    for (const payload of [
      { copyDetails: { paid: -1 } }, { copyDetails: { value: 1.99 } }, { copyDetails: { shop: 'javascript:1' } },
      { copyDetails: { acquired: '2026-02-30' } }, { playthrough: { minutes: -1 } }, { playthrough: { percent: 101 } },
      { playthrough: { started: '2026-11-02', finished: '2026-11-01' } }, { playthrough: { lastPlayed: 'wrong' } },
    ]) {
      expect((await ctx.app.inject({ method: 'PATCH', url, payload })).statusCode).toBe(400);
    }
    expect((await ctx.app.inject(url)).json()).toEqual(game);
  });

  it('creates, reads, updates and deletes a game', async () => {
    const created = await createGame(ctx.app, {
      title: '  Hades ',
      platform: 'PC',
      status: 'owned', progress: 'playing',
      rating: 9,
      notes: 'Run 12',
    });
    expect(created).toMatchObject({
      id: expect.any(Number),
      title: 'Hades',
      platform: 'PC',
      status: 'owned', progress: 'playing',
      rating: 9,
      notes: 'Run 12',
      coverUrl: null,
      rawgId: null,
      releaseDate: null,
      genres: [],
      description: null,
    });
    expect(new Date(created.createdAt).toISOString()).toBe(created.createdAt);
    expect(created.updatedAt).toBe(created.createdAt);

    const got = await ctx.app.inject(`/api/games/${created.id}`);
    expect(got.statusCode).toBe(200);
    expect(got.json()).toEqual(created);

    await new Promise((r) => setTimeout(r, 5));
    const patched = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/games/${created.id}`,
      payload: { status: 'owned', progress: 'completed', rating: null, notes: 'Done' },
    });
    expect(patched.statusCode).toBe(200);
    const updated = patched.json();
    expect(updated).toMatchObject({ title: 'Hades', status: 'owned', progress: 'completed', rating: null, notes: 'Done' });
    expect(updated.updatedAt > created.updatedAt).toBe(true);
    expect(updated.createdAt).toBe(created.createdAt);

    const del = await ctx.app.inject({ method: 'DELETE', url: `/api/games/${created.id}` });
    expect(del.statusCode).toBe(204);
    expect(del.body).toBe('');

    const gone = await ctx.app.inject(`/api/games/${created.id}`);
    expect(gone.statusCode).toBe(404);
    expect(gone.json()).toEqual({ error: 'Game not found' });
  });

  it('returns 404 for unknown ids on every verb', async () => {
    for (const [method, url] of [
      ['GET', '/api/games/999'],
      ['PATCH', '/api/games/999'],
      ['DELETE', '/api/games/999'],
    ] as const) {
      const res = await ctx.app.inject({ method, url, payload: method === 'PATCH' ? {} : undefined });
      expect(res.statusCode, `${method} ${url}`).toBe(404);
      expect(res.json()).toHaveProperty('error');
    }
  });

  it('allows manual metadata fields on create and patch', async () => {
    const g = await createGame(ctx.app, {
      title: 'Celeste',
      platform: 'Switch',
      status: 'owned',
      releaseDate: '2018-01-25',
      genres: ['Platformer'],
      description: 'Climb',
    });
    expect(g).toMatchObject({ releaseDate: '2018-01-25', genres: ['Platformer'], description: 'Climb' });
  });

  it('ignores attempts to set read-only fields', async () => {
    const g = await createGame(ctx.app, {
      title: 'X',
      platform: 'PC',
      status: 'owned',
      id: 42,
      coverUrl: '/covers/evil.png',
      createdAt: '2000-01-01T00:00:00.000Z',
    });
    expect(g.coverUrl).toBeNull();
    expect(g.createdAt).not.toBe('2000-01-01T00:00:00.000Z');
  });
});

describe('validation', () => {
  const base = { title: 'Game', platform: 'PC', status: 'owned' };

  it.each([
    [{ ...base, status: 'borrowed' }, 'status'],
    [{ ...base, status: 'playing' }, 'status'],
    [{ ...base, progress: 'owned' }, 'progress'],
    [{ ...base, status: 'wishlist', progress: 'backlog' }, 'progress'],
    [{ ...base, rating: 0 }, 'rating'],
    [{ ...base, rating: 11 }, 'rating'],
    [{ ...base, rating: 5.5 }, 'rating'],
    [{ platform: 'PC', status: 'owned' }, 'title'],
    [{ ...base, title: '   ' }, 'title'],
    [{ title: 'Game', status: 'owned' }, 'platform'],
    [{ ...base, releaseDate: 'yesterday' }, 'releaseDate'],
  ])('rejects invalid create body %j', async (payload, field) => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/games', payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain(field);
  });

  it('rejects invalid patch values', async () => {
    const g = await createGame(ctx.app, base);
    for (const payload of [{ status: 'nope' }, { rating: 42 }, { title: '' }]) {
      const res = await ctx.app.inject({ method: 'PATCH', url: `/api/games/${g.id}`, payload });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toHaveProperty('error');
    }
  });

  it('rejects malformed JSON and non-numeric ids', async () => {
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/api/games',
      headers: { 'content-type': 'application/json' },
      payload: '{nope',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'Invalid JSON body' });

    const id = await ctx.app.inject('/api/games/abc');
    expect(id.statusCode).toBe(400);
  });

  it('rejects invalid query parameters', async () => {
    for (const qs of ['sort=price', 'order=up', 'minRating=0', 'minRating=11', 'status=owned,lost']) {
      const res = await ctx.app.inject(`/api/games?${qs}`);
      expect(res.statusCode, qs).toBe(400);
      expect(res.json()).toHaveProperty('error');
    }
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await ctx.app.inject('/api/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'Not found' });
  });
});

describe('listing, filtering and sorting', () => {
  beforeEach(async () => {
    const seed = [
      { title: 'Zelda: Breath of the Wild', platform: 'Switch', status: 'owned', progress: 'completed', rating: 10, releaseDate: '2017-03-03' },
      { title: 'elden ring', platform: 'PS5', status: 'owned', progress: 'playing', rating: 9, releaseDate: '2022-02-25' },
      { title: 'Astro Bot', platform: 'PS5', status: 'wishlist', notes: 'Gift idea for ZELDA fan' },
      { title: 'Hollow Knight', platform: 'Switch', status: 'owned', rating: 7, releaseDate: '2017-02-24' },
      { title: '100% Orange Juice', platform: 'PC', status: 'owned', rating: 4 },
    ];
    for (const g of seed) {
      await createGame(ctx.app, g);
      await new Promise((r) => setTimeout(r, 2));
    }
  });

  const titles = async (qs = '') => {
    const res = await ctx.app.inject(`/api/games${qs ? `?${qs}` : ''}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(body.items.length);
    return body.items.map((g: { title: string }) => g.title);
  };

  it('lists all games sorted by title (case-insensitive) by default', async () => {
    expect(await titles()).toEqual([
      '100% Orange Juice',
      'Astro Bot',
      'elden ring',
      'Hollow Knight',
      'Zelda: Breath of the Wild',
    ]);
  });

  it('searches title and notes case-insensitively', async () => {
    expect(await titles('q=zelda')).toEqual(['Astro Bot', 'Zelda: Breath of the Wild']);
    expect(await titles('q=ELDEN')).toEqual(['elden ring']);
    expect(await titles('q=nothing-matches')).toEqual([]);
  });

  it('treats LIKE wildcards in q literally', async () => {
    expect(await titles('q=' + encodeURIComponent('100%'))).toEqual(['100% Orange Juice']);
    expect(await titles('q=' + encodeURIComponent('%'))).toEqual(['100% Orange Juice']);
    expect(await titles('q=_')).toEqual([]);
  });

  it('filters by exact platform', async () => {
    expect(await titles('platform=PS5')).toEqual(['Astro Bot', 'elden ring']);
    expect(await titles('platform=PS')).toEqual([]);
  });

  it('filters by one or more statuses', async () => {
    expect(await titles('status=owned')).toHaveLength(4);
    expect(await titles('progress=unset')).toEqual(['100% Orange Juice', 'Hollow Knight']);
    expect(await titles('progress=playing,completed')).toEqual(['elden ring', 'Zelda: Breath of the Wild']);
  });

  it('filters by minimum rating (unrated games excluded)', async () => {
    expect(await titles('minRating=9')).toEqual(['elden ring', 'Zelda: Breath of the Wild']);
    expect(await titles('minRating=1')).toHaveLength(4);
  });

  it('combines filters', async () => {
    expect(await titles('platform=Switch&status=owned&progress=unset,completed&minRating=8&q=breath')).toEqual([
      'Zelda: Breath of the Wild',
    ]);
  });

  it('sorts by rating with nulls last in both directions', async () => {
    expect(await titles('sort=rating&order=desc')).toEqual([
      'Zelda: Breath of the Wild',
      'elden ring',
      'Hollow Knight',
      '100% Orange Juice',
      'Astro Bot',
    ]);
    expect((await titles('sort=rating&order=asc')).at(-1)).toBe('Astro Bot');
  });

  it('sorts by releaseDate, platform, status, createdAt and updatedAt', async () => {
    expect(await titles('sort=releaseDate')).toEqual([
      'Hollow Knight',
      'Zelda: Breath of the Wild',
      'elden ring',
      '100% Orange Juice',
      'Astro Bot',
    ]);
    expect((await titles('sort=platform'))[0]).toBe('100% Orange Juice');
    expect((await titles('sort=progress'))[0]).toBe('Zelda: Breath of the Wild');
    expect(await titles('sort=createdAt&order=desc')).toEqual([
      '100% Orange Juice',
      'Hollow Knight',
      'Astro Bot',
      'elden ring',
      'Zelda: Breath of the Wild',
    ]);

    const list = (await ctx.app.inject('/api/games?q=astro')).json();
    await ctx.app.inject({ method: 'PATCH', url: `/api/games/${list.items[0].id}`, payload: { rating: 8 } });
    expect((await titles('sort=updatedAt&order=desc'))[0]).toBe('Astro Bot');
  });

  it('lists distinct platforms', async () => {
    const res = await ctx.app.inject('/api/platforms');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(['PC', 'PS5', 'Switch']);
  });
});

describe('genre filter', () => {
  async function seed() {
    await createGame(ctx.app, { title: 'A', platform: 'PC', status: 'owned', genres: ['Action', 'Adventure'] });
    await createGame(ctx.app, { title: 'B', platform: 'PC', status: 'wishlist', genres: ['RPG'] });
    await createGame(ctx.app, { title: 'C', platform: 'PC', status: 'owned', genres: ['Puzzle'] });
    await createGame(ctx.app, { title: 'D', platform: 'PC', status: 'owned' });
  }
  const titles = async (qs: string) =>
    (await ctx.app.inject(`/api/games?${qs}`)).json().items.map((g: { title: string }) => g.title);

  it('matches any of several genres, case-insensitively', async () => {
    await seed();
    expect(await titles('genre=action')).toEqual(['A']);
    expect(await titles('genre=ACTION,rpg')).toEqual(['A', 'B']);
    expect(await titles('genre=Action, RPG ,Puzzle')).toEqual(['A', 'B', 'C']);
  });

  it('does not match substrings or JSON syntax', async () => {
    await seed();
    expect(await titles('genre=Act')).toEqual([]);
    expect(await titles('genre=%22')).toEqual([]);
    expect(await titles('genre=Nothing')).toEqual([]);
  });

  it('treats empty genre as no filter and combines with other filters', async () => {
    await seed();
    expect(await titles('genre=')).toEqual(['A', 'B', 'C', 'D']);
    expect(await titles('genre=Action,RPG&status=wishlist')).toEqual(['B']);
    expect(await titles('genre=Action,Puzzle&status=owned&sort=title&order=desc')).toEqual(['C', 'A']);
  });
});

describe('releaseDate validation', () => {
  const base = { title: 'X', platform: 'PC', status: 'owned' };
  it('rejects impossible dates on POST and PATCH', async () => {
    for (const d of ['2026-02-31', '2026-13-01', '2026-00-10', '2025-02-29', '2026-04-31']) {
      const res = await ctx.app.inject({ method: 'POST', url: '/api/games', payload: { ...base, releaseDate: d } });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toHaveProperty('error');
    }
    const g = await createGame(ctx.app, base);
    const res = await ctx.app.inject({ method: 'PATCH', url: `/api/games/${g.id}`, payload: { releaseDate: '2026-02-31' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toHaveProperty('error');
  });

  it('accepts real dates (incl. leap day) and null clears', async () => {
    const g = await createGame(ctx.app, { ...base, releaseDate: '2024-02-29' });
    expect(g.releaseDate).toBe('2024-02-29');
    const res = await ctx.app.inject({ method: 'PATCH', url: `/api/games/${g.id}`, payload: { releaseDate: null } });
    expect(res.statusCode).toBe(200);
    expect(res.json().releaseDate).toBeNull();
  });
});

it('migrates the four legacy statuses and preserves ids, metadata and the high-water mark', () => {
  const db = new Database(':memory:');
  migrate(db, 6);
  for (const status of ['owned', 'playing', 'completed', 'wishlist', 'owned']) {
    db.prepare(`INSERT INTO games (title, platform, status, cover_url, cover_source, created_at, updated_at)
      VALUES ('Title', 'PC', ?, '/covers/a.jpg', 'igdb', 'c', 'u')`).run(status);
  }
  db.exec('DELETE FROM games WHERE id = 5');
  const before = db.prepare('SELECT * FROM games ORDER BY id').all() as { status: string }[];
  migrate(db);
  migrate(db);
  expect(db.prepare('SELECT * FROM games ORDER BY id').all()).toEqual(before.map(row => ({
    ...row,
    copy_details: null, playthrough: null, favorite: 0, photos: null, backdrop_url: null,
    status: row.status === 'wishlist' ? 'wishlist' : 'owned',
    progress: ['playing', 'completed'].includes(row.status) ? row.status : null,
  })));
  expect(db.prepare("SELECT seq FROM sqlite_sequence WHERE name='games'").get()).toEqual({ seq: 5 });
  expect(() => db.exec("UPDATE games SET progress='playing' WHERE status='wishlist'")).toThrow();
  expect(() => db.exec("UPDATE games SET status='completed'")).toThrow();
  expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
  db.close();
});
