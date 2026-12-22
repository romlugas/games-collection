import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db.js';
import { createGame, setup, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await setup();
});
afterEach(async () => ctx.close());

const post = (payload: unknown) => ctx.app.inject({ method: 'POST', url: '/api/consoles', payload: payload as object });
const patch = (id: number, payload: unknown) =>
  ctx.app.inject({ method: 'PATCH', url: `/api/consoles/${id}`, payload: payload as object });

describe('migration 3', () => {
  it('upgrades a v2 database and keeps games', () => {
    const db = new Database(':memory:');
    migrate(db, 2);
    db.prepare(
      `INSERT INTO games (title, platform, status, genres, created_at, updated_at) VALUES ('Zelda','Switch','owned','[]','t','t')`,
    ).run();
    migrate(db);
    migrate(db); // idempotent
    expect(db.pragma('user_version', { simple: true })).toBe(11);
    expect((db.prepare('SELECT COUNT(*) AS n FROM games').get() as { n: number }).n).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM consoles').get() as { n: number }).n).toBe(0);
    db.close();
  });
});

describe('consoles CRUD', () => {
  it('uses a unique edition match for display only and respects explicit model selection', async () => {
    const old = (await post({ platform: 'PS3', edition: 'Slim 120GB', status: 'owned' })).json();
    expect(old).toMatchObject({ model: null, modelLabel: null, photoModel: 'ps3-slim', edition: 'Slim 120GB' });
    const selected = (await patch(old.id, { model: 'ps3-original' })).json();
    expect(selected).toMatchObject({ photoModel: 'ps3-original', edition: 'Slim 120GB' });
    const ambiguous = await post({ platform: 'Game Boy Advance', edition: 'SP', status: 'owned' });
    expect(ambiguous.json()).toMatchObject({ model: null, photoModel: null });
  });

  it('creates with defaults and returns the full shape', async () => {
    const res = await post({ platform: '  PS5 ', status: 'owned' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      id: 1,
      platform: 'PS5',
      edition: null,
      status: 'owned',
      condition: null,
      purchaseDate: null,
      purchasePrice: null,
      estimatedValue: null,
      serialNumber: null,
      notes: null,
      accessories: [],
      gameCount: 0,
    });
  });

  it('stores every field, reads it back, patches partially and clears with null', async () => {
    const body = {
      platform: 'PS5',
      edition: 'Slim',
      status: 'owned',
      condition: 'good',
      purchaseDate: '2024-02-29',
      purchasePrice: 44999,
      estimatedValue: 30000,
      serialNumber: 'SN-123',
      notes: 'note',
      accessories: [{ name: ' Controller ', quantity: 2 }],
    };
    const id = (await post(body)).json().id;
    const got = (await ctx.app.inject(`/api/consoles/${id}`)).json();
    expect(got).toMatchObject({ ...body, accessories: [{ name: 'Controller', quantity: 2 }] });

    const p = await patch(id, { notes: null, edition: null, condition: 'worn', accessories: [] });
    expect(p.statusCode).toBe(200);
    expect(p.json()).toMatchObject({
      platform: 'PS5',
      notes: null,
      edition: null,
      condition: 'worn',
      accessories: [],
      serialNumber: 'SN-123',
      purchasePrice: 44999,
    });
  });

  it('filters by status and platform, sorted by platform, edition, id', async () => {
    await post({ platform: 'Switch', status: 'wishlist' });
    await post({ platform: 'PS5', edition: 'Pro', status: 'owned' });
    await post({ platform: 'PS5', edition: 'Slim', status: 'wishlist' });
    const all = (await ctx.app.inject('/api/consoles')).json();
    expect(all.total).toBe(3);
    expect(all.items.map((c: { id: number }) => c.id)).toEqual([2, 3, 1]);
    const owned = (await ctx.app.inject('/api/consoles?status=owned')).json();
    expect(owned.items.map((c: { id: number }) => c.id)).toEqual([2]);
    const ps5 = (await ctx.app.inject('/api/consoles?platform=PS5')).json();
    expect(ps5.total).toBe(2);
    expect((await ctx.app.inject('/api/consoles?status=bogus')).statusCode).toBe(400);
  });

  it('returns 404 for an unknown id and 400 for a bad id', async () => {
    expect((await ctx.app.inject('/api/consoles/99')).statusCode).toBe(404);
    expect((await patch(99, { notes: 'x' })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'DELETE', url: '/api/consoles/99' })).statusCode).toBe(404);
    expect((await ctx.app.inject('/api/consoles/abc')).statusCode).toBe(400);
    expect((await ctx.app.inject('/api/consoles/99')).json()).toHaveProperty('error');
  });

  it('keeps all fields when the status switches owned -> wishlist', async () => {
    const id = (
      await post({ platform: 'PS5', status: 'owned', purchasePrice: 100, serialNumber: 'S', accessories: [{ name: 'a', quantity: 1 }] })
    ).json().id;
    const res = (await patch(id, { status: 'wishlist' })).json();
    expect(res).toMatchObject({ status: 'wishlist', purchasePrice: 100, serialNumber: 'S', accessories: [{ name: 'a', quantity: 1 }] });
  });
});

describe('validation', () => {
  const ok = { platform: 'PS5', status: 'owned' };
  const bad: [string, unknown][] = [
    ['missing platform', { status: 'owned' }],
    ['missing status', { platform: 'PS5' }],
    ['blank platform', { ...ok, platform: '   ' }],
    ['platform too long', { ...ok, platform: 'x'.repeat(61) }],
    ['blank edition', { ...ok, edition: ' ' }],
    ['edition too long', { ...ok, edition: 'x'.repeat(61) }],
    ['bad status', { ...ok, status: 'playing' }],
    ['bad condition', { ...ok, condition: 'mint' }],
    ['bad date format', { ...ok, purchaseDate: '2024/01/01' }],
    ['impossible date', { ...ok, purchaseDate: '2026-02-31' }],
    ['negative price', { ...ok, purchasePrice: -1 }],
    ['price too high', { ...ok, purchasePrice: 100_000_001 }],
    ['float price', { ...ok, estimatedValue: 10.5 }],
    ['serial too long', { ...ok, serialNumber: 'x'.repeat(61) }],
    ['notes too long', { ...ok, notes: 'x'.repeat(2001) }],
    ['too many accessories', { ...ok, accessories: Array.from({ length: 31 }, () => ({ name: 'a', quantity: 1 })) }],
    ['accessory quantity 0', { ...ok, accessories: [{ name: 'a', quantity: 0 }] }],
    ['accessory quantity 100', { ...ok, accessories: [{ name: 'a', quantity: 100 }] }],
    ['accessory name blank', { ...ok, accessories: [{ name: '', quantity: 1 }] }],
    ['accessory name too long', { ...ok, accessories: [{ name: 'x'.repeat(61), quantity: 1 }] }],
  ];
  for (const [name, payload] of bad) {
    it(`POST rejects ${name}`, async () => {
      const res = await post(payload);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toHaveProperty('error');
    });
  }

  it('PATCH applies the same rules', async () => {
    const id = (await post(ok)).json().id;
    for (const payload of [{ platform: null }, { status: null }, { purchaseDate: '2026-02-31' }, { condition: 'mint' }, { purchasePrice: -5 }, { accessories: null }]) {
      expect((await patch(id, payload)).statusCode).toBe(400);
    }
    expect((await patch(id, { purchaseDate: '2024-02-29' })).statusCode).toBe(200);
    expect((await patch(id, { purchaseDate: null })).json().purchaseDate).toBeNull();
  });

  it('gives a clean 400 message for a bad condition and still accepts null', async () => {
    const bad = await post({ ...ok, condition: 'mint' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('body/condition must be one of: new, like-new, good, worn, faulty');
    const id = (await post({ ...ok, condition: 'good' })).json().id;
    const bad2 = await patch(id, { condition: 'mint' });
    expect(bad2.json().error).toBe('body/condition must be one of: new, like-new, good, worn, faulty');
    expect((await patch(id, { condition: null })).json().condition).toBeNull();
    expect((await post({ ...ok, condition: null })).statusCode).toBe(201);
  });

  it('silently drops unknown and read-only fields, like the game routes', async () => {
    const res = await post({ ...ok, id: 99, gameCount: 7, createdAt: 'x', extra: 1, accessories: [{ name: 'a', quantity: 1, x: 1 }] });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ id: 1, gameCount: 0, accessories: [{ name: 'a', quantity: 1 }] });
    expect(res.json()).not.toHaveProperty('extra');
    expect((await patch(1, { gameCount: 5, id: 8 })).json()).toMatchObject({ id: 1, gameCount: 0 });
  });

  it('accepts boundary values', async () => {
    const res = await post({ ...ok, purchasePrice: 0, estimatedValue: 100_000_000, accessories: [{ name: 'a', quantity: 99 }] });
    expect(res.statusCode).toBe(201);
  });
});

describe('gameCount', () => {
  it('counts only exact platform matches in owned, playing and completed', async () => {
    const ps5 = (await post({ platform: 'PS5', status: 'owned' })).json().id;
    const wish = (await post({ platform: 'PS5', status: 'wishlist' })).json().id;
    const none = (await post({ platform: 'Switch 2', status: 'owned' })).json().id;
    for (const [title, platform, status, progress] of [
      ['A', 'PS5', 'owned'],
      ['B', 'PS5', 'owned', 'playing'],
      ['C', 'PS5', 'owned', 'completed'],
      ['D', 'PS5', 'wishlist'],
      ['E', 'PS4', 'owned'],
      ['F', 'ps5', 'owned'],
      ['G', 'Switch', 'owned'],
    ]) {
      await createGame(ctx.app, { title, platform, status, progress });
    }
    const get = async (id: number) => (await ctx.app.inject(`/api/consoles/${id}`)).json().gameCount;
    expect(await get(ps5)).toBe(3);
    expect(await get(wish)).toBe(3);
    expect(await get(none)).toBe(0);
    const list = (await ctx.app.inject('/api/consoles')).json();
    expect(Object.fromEntries(list.items.map((c: { id: number; gameCount: number }) => [c.id, c.gameCount]))).toEqual({
      [ps5]: 3,
      [wish]: 3,
      [none]: 0,
    });
  });
});

describe('independence from games', () => {
  it('deleting or editing a console leaves games untouched', async () => {
    const id = (await post({ platform: 'PS5', status: 'owned' })).json().id;
    const game = await createGame(ctx.app, { title: 'A', platform: 'PS5', status: 'owned' });
    await patch(id, { platform: 'PS4' });
    expect((await ctx.app.inject(`/api/games/${game.id}`)).json().platform).toBe('PS5');
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/consoles/${id}` })).statusCode).toBe(204);
    expect((await ctx.app.inject('/api/games')).json().total).toBe(1);
    expect((await ctx.app.inject(`/api/consoles/${id}`)).statusCode).toBe(404);
  });
});

describe('auth', () => {
  it('requires a session when APP_PASSWORD is set', async () => {
    const locked = await setup({ appPassword: 'pw-placeholder' });
    try {
      for (const [method, url] of [
        ['GET', '/api/consoles'],
        ['GET', '/api/consoles/1'],
        ['POST', '/api/consoles'],
        ['PATCH', '/api/consoles/1'],
        ['DELETE', '/api/consoles/1'],
      ] as const) {
        const res = await locked.app.inject({ method, url, payload: method === 'POST' || method === 'PATCH' ? { platform: 'PS5', status: 'owned' } : undefined });
        expect(res.statusCode, `${method} ${url}`).toBe(401);
      }
    } finally {
      await locked.close();
    }
  });
});
