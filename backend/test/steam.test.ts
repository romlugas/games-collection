import Database from 'better-sqlite3';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { testApp as buildApp } from './helpers.js';
import { migrate, openDatabase } from '../src/db.js';
import { afterEach, expect, it, vi } from 'vitest';
import { setup, PNG_1PX, createGame, type TestContext } from './helpers.js';
import { SteamClient } from '../src/steam.js';

let ctx: TestContext;
const steamId = '76561198000000000';
const settings = { steamId, free: false, hours: 0 };
const game = { appId: 1, title: 'Summit', minutes: 90 };
const library = () => ctx.app.inject('/api/steam/library').then((r) => r.json());
async function start(games: import('../src/steam.js').Candidate[] = [game], hours = 0) {
  const provider = { library: vi.fn(async () => ({ games, invalid: 0, duplicates: 0 })) };
  ctx = await setup({ steam: { provider } });
  const r = await ctx.app.inject({ method: 'PUT', url: '/api/steam/settings', payload: { ...settings, hours } });
  expect(r.statusCode).toBe(200);
  return provider;
}
const post = (name: string, payload: object) => ctx.app.inject({ method: 'POST', url: '/api/steam/' + name, payload });
async function preview(sync = false) {
  const r = await post('preview', { free: true, sync });
  expect(r.statusCode).toBe(200);
  return r.json();
}
afterEach(async () => {
  vi.useRealTimers();
  if (ctx?.db.open) await ctx.close();
});

const samples = () => ctx.db.prepare('SELECT * FROM virtual_playtime_samples ORDER BY appId, observedAt').all();

it('upgrades a v10 library without turning its last saved time into a measurement', () => {
  const db = new Database(':memory:');
  try {
    migrate(db, 10);
    db.exec("INSERT INTO virtual_games(provider,appId,title,minutes,imported,synced) VALUES('Steam',1,'Summit',40,1,2)");
    migrate(db);
    migrate(db);
    expect(db.prepare('SELECT minutes FROM virtual_games').pluck().get()).toBe(40);
    expect(db.prepare('SELECT * FROM virtual_playtime_samples').all()).toEqual([]);
    expect(() => db.exec("INSERT INTO virtual_playtime_samples VALUES('Other',1,'x',123,0)")).toThrow(/FOREIGN KEY/);
  } finally {
    db.close();
  }
});

it('records the actual read time, ignores missing times and rolls back a failed observation', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const provider = await start([game, { ...game, appId: 2, minutes: null }]);
  const { token } = await preview();
  const observedAt = Date.now();
  vi.setSystemTime(observedAt + 50000);
  const selection = { token, include: [1, 2], exclude: [] };
  expect(samples()).toEqual([]);
  expect((await post('import', selection)).statusCode).toBe(200);
  expect((await post('import', selection)).statusCode).toBe(409);
  expect(samples()).toEqual([{ collection_id: 'test', provider: 'Steam', appId: 1, minutes: 90, observedAt, observationId: expect.any(String) }]);
  provider.library.mockResolvedValueOnce({ games: [{ ...game, minutes: 190 }], invalid: 0, duplicates: 0 });
  ctx.db.exec("CREATE TRIGGER broken BEFORE INSERT ON virtual_playtime_samples BEGIN SELECT RAISE(ABORT,'fail'); END");
  const sync = { token: (await preview(true)).token, include: [], exclude: [] };
  expect((await post('import', sync)).statusCode).toBe(500);
  expect(samples()).toHaveLength(1);
  expect(ctx.db.prepare('SELECT minutes FROM virtual_games WHERE appId=1').pluck().get()).toBe(90);
});

it('normalizes Steam IDs, unknown times and duplicates without losing a zero', async () => {
  const games = [
    { appid: 2, name: ' A ', playtime_forever: 0 },
    { appid: 3, name: 'B' },
    { appid: 3, name: 'B' },
    null,
  ];
  const client = new SteamClient('secret', async (url) => {
    const params = new URL(String(url)).searchParams;
    expect(params.get('include_appinfo')).toBe('1');
    expect(params.get('steamid')).toBe(steamId);
    expect(params.get('include_played_free_games')).toBe('1');
    return Response.json({ response: { game_count: 4, games } });
  });
  expect(await client.library(steamId, true)).toEqual({
    games: [
      { appId: 2, title: 'A', minutes: 0 },
      { appId: 3, title: 'B', minutes: null },
    ],
    invalid: 1,
    duplicates: 1,
  });
  await expect(client.library('123', false)).rejects.toThrow('SteamID64');
});
it.each([401, 403, 429, 500, 200, 0])('sanitizes Steam responses and network errors (%i)', async (status) => {
  const client = new SteamClient('secret', async () => {
    if (!status) throw Error('secret');
    return Response.json({ response: { error: 'secret' } }, { status });
  });
  await expect(client.library(steamId, false)).rejects.toThrow(/^(?!.*secret).+$/);
});
it('distinguishes confirmed empty libraries from private profiles', async () => {
  const client = new SteamClient('secret', async () => Response.json({ response: { game_count: 0 } }));
  expect((await client.library(steamId, false)).games).toEqual([]);
});
it('gates Steam data behind the app login', async () => {
  ctx = await setup({ appPassword: 'password' });
  for (const url of ['/api/steam/settings', '/api/steam/library', '/api/virtual/library', '/api/virtual/stats'])
    expect((await ctx.app.inject(url)).statusCode).toBe(401);
});
it('isolates identical physical and Steam identifiers, photos, values and playtime', async () => {
  const provider = await start();
  const physical = await createGame(ctx.app, {
    title: game.title,
    status: 'owned',
    platform: 'Switch',
    rating: 7,
    notes: 'Physical',
  });
  await createGame(ctx.app, { title: game.title, status: 'wishlist', platform: 'PS5' });
  await ctx.app.inject({
    method: 'PATCH',
    url: '/api/games/' + physical.id,
    payload: { copyDetails: { value: 4500 }, playthrough: { minutes: 60 } },
  });
  const covers = join(ctx.dataDir, 'covers');
  mkdirSync(covers, { recursive: true });
  const photo = join(covers, 'box.png');
  writeFileSync(photo, PNG_1PX);
  ctx.db.prepare('UPDATE games SET photos=? WHERE id=?').run('{"front":"/covers/box.png"}', physical.id);
  const rows = () => ctx.db.prepare('SELECT * FROM games').all();
  const before = rows();
  const consoleResponse = await ctx.app.inject({
    method: 'POST',
    url: '/api/consoles',
    payload: { platform: 'Switch', status: 'owned' },
  });
  expect(consoleResponse.statusCode).toBe(201);
  const snapshot = async () => {
    expect(readFileSync(photo)).toEqual(PNG_1PX);
    return Promise.all(
      ['/api/games', '/api/games/1', '/api/games?status=wishlist', '/api/consoles', '/api/platforms'].map(
        async (url) => {
          const response = await ctx.app.inject(url);
          expect(response.statusCode).toBe(200);
          return response.json();
        },
      ),
    );
  };
  const original = await snapshot();
  const p = await preview();
  expect(p.games[0]).toMatchObject({ provider: 'Steam', platform: 'PC', format: 'Digital' });
  expect(p.games[0].owned).toBe(false);
  expect((await library()).games).toHaveLength(0);
  expect((await post('import', { token: p.token, include: [1, 999], exclude: [] })).statusCode).toBe(400);
  expect((await post('import', { token: p.token, include: [1], exclude: [] })).json().added).toBe(1);
  expect(await snapshot()).toEqual(original);
  const again = await preview();
  expect((await post('import', { token: again.token, include: [], exclude: [] })).json()).toMatchObject({
    added: 0,
    duplicates: 1,
  });
  expect(await snapshot()).toEqual(original);
  const url = '/api/steam/games/1';
  expect(
    (
      await ctx.app.inject({
        method: 'PATCH',
        url,
        payload: { rating: 9, notes: 'Steam', progress: 'playing', favorite: true },
      })
    ).statusCode,
  ).toBe(200);
  expect(await snapshot()).toEqual(original);
  for (const minutes of [90, 90, 0, 100, null]) {
    provider.library.mockResolvedValueOnce({ games: [{ ...game, minutes }], invalid: 0, duplicates: 0 });
    const next = await preview(true);
    expect((await post('import', { token: next.token, include: [], exclude: [] })).json().updated).toBe(1);
    expect((await library()).games[0].minutes).toBe(minutes ?? 100);
    expect(await snapshot()).toEqual(original);
  }
  expect((await library()).games).toMatchObject([
    { minutes: 100, notes: 'Steam', progress: 'playing', rating: 9, favorite: 1 },
  ]);
  expect(rows()).toEqual(before);
  expect(samples()).toHaveLength(5);
  expect(ctx.db.prepare('SELECT minutes FROM virtual_playtime_samples ORDER BY minutes').pluck().all()).toEqual([0, 90, 90, 90, 100]);
  expect((await ctx.app.inject({ method: 'DELETE', url })).statusCode).toBe(200);
  expect(samples()).toEqual([]);
  expect((await library()).games).toHaveLength(0);
  expect(await snapshot()).toEqual(original);
  expect((await preview()).games[0].excluded).toBe(true);
  expect(rows()).toEqual(before);
});
it('preserves independent statistics for identical IDs across syncs, physical edits and restart', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const provider = await start([game, { ...game, appId: 2, minutes: null }, { ...game, appId: 3, minutes: 0 }]);
  const first = Date.now();
  const physical = await createGame(ctx.app, {
    title: game.title, platform: 'PC', status: 'owned', rating: 10, progress: 'completed',
  });
  expect(physical.id).toBe(game.appId);
  const reference = (await ctx.app.inject('/api/games')).json();
  const url = '/api/virtual/stats?store=Steam&from=' + (first - 60000) + '&to=' + (first + 86400000);
  const stats = async (app = ctx.app, target = url) => {
    const res = await app.inject(target);
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  expect((await stats()).totals.owned).toBe(0);
  const token = (await preview()).token;
  expect((await post('import', { token, include: [1, 2, 3], exclude: [] })).json().added).toBe(3);
  expect((await stats()).byRating).toEqual([]);
  expect((await ctx.app.inject({
    method: 'PATCH', url: '/api/steam/games/1', payload: { progress: 'playing', rating: 6, notes: 'Steam' },
  })).statusCode).toBe(200);
  for (const step of [1, 2]) {
    vi.setSystemTime(first + step * 3600000);
    provider.library.mockResolvedValueOnce({ games: [{ ...game, minutes: 135 }], invalid: 0, duplicates: 0 });
    const sync = (await preview(true)).token;
    expect((await post('import', { token: sync, include: [], exclude: [] })).statusCode).toBe(200);
    expect((await ctx.app.inject('/api/games')).json()).toEqual(reference);
  }
  ctx.db.prepare("INSERT INTO virtual_games(collection_id,provider,appId,title,minutes,imported,synced) VALUES('test','Other',1,?,999,?,?)")
    .run(game.title, first, first);
  expect((await library()).games).toHaveLength(3);
  expect((await stats(ctx.app, '/api/virtual/library')).games).toHaveLength(4);
  const steam = await stats();
  expect(steam.totals).toMatchObject({ owned: 3, minutes: 135, known: 2, unplayed: 1, completed: 0 });
  expect(steam.byRating).toEqual([{ rating: 6, count: 1 }]);
  expect(steam.activity.ranking).toMatchObject([{ provider: 'Steam', appId: 1, minutes: 45 }]);
  expect(steam.activity.library.points.at(-1).size).toBe(3);
  const otherUrl = url.replace('store=Steam', 'store=Other');
  const other = await stats(ctx.app, otherUrl);
  expect(other.totals).toMatchObject({ owned: 1, minutes: 999 });
  expect(other.activity.intervals).toEqual([]);
  expect((await ctx.app.inject({
    method: 'PATCH', url: '/api/games/1',
    payload: { rating: 3, progress: 'backlog', playthrough: { minutes: 222 }, copyDetails: { value: 8900 } },
  })).statusCode).toBe(200);
  expect(await stats()).toEqual(steam);
  expect(await stats(ctx.app, otherUrl)).toEqual(other);

  const file = join(ctx.dataDir, 'restart.db');
  await ctx.db.backup(file);
  const db = new Database(file);
  const restarted = await buildApp({ db, dataDir: ctx.dataDir });
  try {
    expect(await stats(restarted)).toEqual(steam);
    expect(await stats(restarted, otherUrl)).toEqual(other);
  } finally {
    await restarted.close();
    db.close();
  }
});

it('rejects stale previews, persists exclusions and leaves missing games untouched', async () => {
  const provider = await start([game, { ...game, appId: 2 }]);
  const p = await preview();
  const fresh = await preview();
  expect((await post('import', { token: p.token, include: [1], exclude: [] })).statusCode).toBe(409);
  expect((await post('import', { token: fresh.token, include: [1], exclude: [2] })).json().added).toBe(1);
  provider.library.mockResolvedValueOnce({ games: [], invalid: 0, duplicates: 0 });
  await post('import', { token: (await preview(true)).token, include: [], exclude: [] });
  expect((await library()).games).toHaveLength(1);
  expect((await preview()).games[1].excluded).toBe(true);
  await ctx.app.inject({ method: 'DELETE', url: '/api/steam/exclusions/2' });
  expect((await preview()).games[1].excluded).toBe(false);
});
it('schedules only when enabled and honors pause and exclusions', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  const provider = await start([game, { ...game, appId: 2 }], 6);
  await post('import', { token: (await preview()).token, include: [], exclude: [2] });
  await vi.advanceTimersByTimeAsync(6 * 3600000);
  expect((await library()).games).toMatchObject([{ appId: 1 }]);
  expect((await library()).history[0].triggerType).toBe('Scheduled');
  expect(samples()).toMatchObject([{ appId: 1, minutes: 90 }]);
  await post('pause', {});
  provider.library.mockClear();
  await vi.advanceTimersByTimeAsync(7 * 3600000);
  expect(provider.library).not.toHaveBeenCalled();
});
it('scopes stats by provider and appId, including fresh imports, edits and syncs', async () => {
  const provider = await start([game, { ...game, appId: 2 }]);
  const physical = await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned', progress: 'completed' });
  await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'wishlist' });
  const stats = async (store = '') => {
    const response = await ctx.app.inject('/api/virtual/stats' + (store && '?store=' + encodeURIComponent(store)));
    expect(response.headers['cache-control']).toBe('no-store');
    return response.json();
  };
  const { token } = await preview();
  expect((await stats()).totals).toEqual({ owned: 0, known: 0, minutes: null, unplayed: 0, completed: 0 });
  await post('import', { token, include: [1], exclude: [2] });
  ctx.db.prepare(`INSERT INTO virtual_games(collection_id,provider, appId, title, minutes, imported, synced, metadata, progress)
    VALUES('test','Test Store',1,'Summit',0,1,1,?, 'replaying')`).run(JSON.stringify({ cover: '/test.png' }));
  expect(await stats()).toMatchObject({
    stores: ['Steam', 'Test Store'],
    totals: { owned: 2, known: 2, minutes: 90, unplayed: 1, completed: 1 },
    covers: [{ title: 'Summit', coverUrl: '/test.png' }],
  });
  expect(await stats('Steam')).toMatchObject({ totals: { owned: 1, minutes: 90, completed: 0 }, covers: [] });
  expect(await stats('Test Store')).toEqual({
    stores: ['Steam', 'Test Store'],
    totals: { owned: 1, minutes: 0, known: 1, unplayed: 1, completed: 1 },
    covers: [{ title: 'Summit', coverUrl: '/test.png' }],
    byStatus: [{ status: 'replaying', count: 1 }],
    byPlaytime: [{ bucket: 'zero', count: 1 }],
    mostPlayed: [],
    byGenre: [{ genre: null, count: 1, known: 1, minutes: 0 }],
    byRating: [],
    bestRated: null,
  });
  expect(await stats('Steam')).toMatchObject({
    byStatus: [{ status: 'unset', count: 1 }],
    byPlaytime: [{ bucket: 'from1', count: 1 }],
    mostPlayed: [{ provider: 'Steam', appId: 1, title: 'Summit', minutes: 90, coverUrl: null }],
  });
  expect((await stats('missing')).totals.owned).toBe(0);
  await ctx.app.inject({ method: 'PATCH', url: '/api/steam/games/1', payload: { rating: 7, notes: '', progress: 'completed-100' } });
  provider.library.mockResolvedValueOnce({ games: [{ ...game, minutes: 120 }], invalid: 0, duplicates: 0 });
  await post('import', { token: (await preview(true)).token, include: [], exclude: [] });
  expect((await stats('Steam')).totals).toMatchObject({ completed: 1, minutes: 120 });
  expect((await ctx.app.inject('/api/games/' + physical.id)).json()).toMatchObject({ progress: 'completed' });
  expect(samples()).toMatchObject([{ provider: 'Steam' }, { provider: 'Steam' }]);
});

it('keeps an unknown playtime distinct from zero across the full virtual library', async () => {
  await start([0, 30, 90, null].map((minutes, i) => ({ ...game, appId: i + 1, minutes })));
  await post('import', { token: (await preview()).token, include: [1, 2, 3, 4], exclude: [] });
  ctx.db.exec("UPDATE virtual_games SET progress='completed' WHERE appId IN (2,4)");
  const stats = async () => (await ctx.app.inject('/api/virtual/stats')).json().totals;
  expect(await stats()).toEqual({ owned: 4, minutes: 120, known: 3, completed: 2, unplayed: 1 });
  ctx.db.exec('UPDATE virtual_games SET minutes=NULL');
  expect(await stats()).toEqual({ owned: 4, minutes: null, known: 0, completed: 2, unplayed: 0 });
});

it('partitions every duration exactly once and never borrows a physical playthrough or status', async () => {
  const values = [0, 1, 59, 60, 599, 600, 2999, 3000, 6000, 6001, null];
  await start(values.map((minutes, i) => ({ ...game, appId: i + 1, minutes })));
  const copy = await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned', progress: 'completed' });
  const patch = await ctx.app.inject({
    method: 'PATCH', url: '/api/games/' + copy.id, payload: { playthrough: { minutes: 9000 } },
  });
  expect(patch.statusCode).toBe(200);
  await post('import', { token: (await preview()).token, include: values.map((_, i) => i + 1), exclude: [] });
  ctx.db.exec("UPDATE virtual_games SET progress='playing' WHERE appId=1");
  ctx.db.exec("UPDATE virtual_games SET progress='backlog' WHERE appId=2");
  const { totals, byStatus, byPlaytime, mostPlayed } = (await ctx.app.inject('/api/virtual/stats')).json();
  expect(totals.owned).toBe(values.length);
  expect(byStatus).toEqual([
    { status: 'backlog', count: 1 }, { status: 'playing', count: 1 }, { status: 'unset', count: 9 },
  ]);
  expect(Object.fromEntries(byPlaytime.map((r: { bucket: string; count: number }) => [r.bucket, r.count]))).toEqual({
    zero: 1, under1: 2, from1: 2, from10: 2, from50: 2, over100: 1, unknown: 1,
  });
  for (const rows of [byStatus, byPlaytime])
    expect(rows.reduce((sum: number, row: { count: number }) => sum + row.count, 0)).toBe(totals.owned);
  expect(mostPlayed.map((g: { minutes: number }) => g.minutes)).toEqual([6001, 6000, 3000, 2999, 600, 599, 60, 59, 1]);
  expect((await ctx.app.inject('/api/games/' + copy.id)).json()).toMatchObject({
    progress: 'completed', playthrough: { minutes: 9000 },
  });
});

it('limits the leaderboard to twenty positive times ordered by duration, title and ID', async () => {
  await start(Array.from({ length: 25 }, (_, i) => ({
    ...game, appId: 25 - i, title: i === 0 ? 'alpha' : 'Summit', minutes: i === 1 ? 120 : 90,
  })));
  await post('import', { token: (await preview()).token, include: Array.from({ length: 25 }, (_, i) => i + 1), exclude: [] });
  ctx.db.prepare('UPDATE virtual_games SET metadata=? WHERE appId=24').run(JSON.stringify({ cover: '/cover.jpg' }));
  const { mostPlayed } = (await ctx.app.inject('/api/virtual/stats?store=Steam')).json();
  expect(mostPlayed).toHaveLength(20);
  expect(mostPlayed[0]).toMatchObject({ provider: 'Steam', appId: 24, coverUrl: '/cover.jpg', minutes: 120 });
  expect(mostPlayed.map((g: { appId: number }) => g.appId)).toEqual([24, 25, ...Array.from({ length: 18 }, (_, i) => i + 1)]);
});

it('counts distinct genres per virtual license and distinguishes unknown time, zero and missing genres', async () => {
  await start([90, null, 0, null, 30].map((minutes, i) => ({ ...game, appId: i + 1, minutes })));
  await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned', genres: ['RPG', 'Physical'] });
  const stats = async () => (await ctx.app.inject('/api/virtual/stats?store=Steam')).json();
  await post('import', { token: (await preview()).token, include: [1], exclude: [] });
  const tag = ctx.db.prepare("UPDATE virtual_games SET metadata=? WHERE provider='Steam' AND appId=?");
  tag.run(JSON.stringify({ genres: ['RPG', 'Adventure', 'RPG', ' rpg ', ''] }), 1);
  expect(await stats()).toMatchObject({
    totals: { owned: 1, minutes: 90 },
    byGenre: [
      { genre: 'Adventure', count: 1, minutes: 90, known: 1 },
      { genre: 'RPG', count: 1, minutes: 90, known: 1 },
    ],
  });
  await post('import', { token: (await preview()).token, include: [2, 3, 4, 5], exclude: [] });
  tag.run(JSON.stringify({ genres: ['RPG', 'Puzzle'] }), 2);
  tag.run(JSON.stringify({ genres: ['Action'] }), 3);
  tag.run(JSON.stringify({ genres: [] }), 4);
  expect((await stats()).byGenre).toEqual([
    { genre: null, count: 2, minutes: 30, known: 1 },
    { genre: 'RPG', count: 2, minutes: 90, known: 1 },
    { genre: 'Action', count: 1, minutes: 0, known: 1 },
    { genre: 'Adventure', count: 1, minutes: 90, known: 1 },
    { genre: 'Puzzle', count: 1, minutes: null, known: 0 },
  ]);
});

it('matches shelf genre keys for accents, mixed case, whitespace and empty tags', async () => {
  await start([90, 0, null].map((minutes, i) => ({ ...game, appId: i + 1, minutes })));
  await post('import', { token: (await preview()).token, include: [1, 2, 3], exclude: [] });
  const tag = ctx.db.prepare("UPDATE virtual_games SET metadata=? WHERE provider='Steam' AND appId=?");
  tag.run(JSON.stringify({ genres: ['Épopée', ' épopée ', 'E\u0301pope\u0301e'] }), 1);
  tag.run(JSON.stringify({ genres: ['\tépopée\n'] }), 2);
  tag.run(JSON.stringify({ genres: ['\t', null, 3] }), 3);
  expect((await ctx.app.inject('/api/virtual/stats')).json().byGenre).toEqual([
    { genre: 'Épopée', count: 2, minutes: 90, known: 2 },
    { genre: null, count: 1, minutes: null, known: 0 },
  ]);
});

it('isolates personal ratings, record holders and genre totals by store after edits', async () => {
  await start([game, { ...game, appId: 2, title: 'Aurora' }, { ...game, appId: 3 }]);
  const physical = await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned', rating: 10 });
  await post('import', { token: (await preview()).token, include: [1, 2, 3], exclude: [] });
  ctx.db.prepare(`INSERT INTO virtual_games(collection_id,provider,appId,title,minutes,imported,synced,metadata,rating)
    VALUES ('test','Other',1,'Summit',8000,1,1,?,9)`).run(JSON.stringify({ genres: ['Other genre'] }));
  const steamStats = async () => (await ctx.app.inject('/api/virtual/stats?store=Steam')).json();
  const rate = async (id: number, rating: number) => {
    const reply = await ctx.app.inject({
      method: 'PATCH', url: '/api/steam/games/' + id, payload: { rating, progress: null, notes: '' },
    });
    expect(reply.statusCode).toBe(200);
  };
  expect(await steamStats()).toMatchObject({ byRating: [], bestRated: null });
  await rate(1, 6);
  await rate(2, 8);
  expect(await steamStats()).toMatchObject({
    totals: { owned: 3 },
    byGenre: [{ genre: null, count: 3, minutes: 270 }],
    byRating: [{ rating: 6, count: 1 }, { rating: 8, count: 1 }],
    bestRated: { title: 'Aurora', appId: 2, provider: 'Steam', rating: 8 },
  });
  const all = (await ctx.app.inject('/api/virtual/stats')).json();
  expect(all.bestRated).toMatchObject({ provider: 'Other', rating: 9 });
  expect(all.mostPlayed[0]).toMatchObject({ provider: 'Other', minutes: 8000 });
  await rate(1, 8);
  expect((await steamStats()).bestRated.appId).toBe(2);
  await rate(1, 9);
  await rate(3, 9);
  const updated = await steamStats();
  expect(updated.bestRated.appId).toBe(1);
  expect(updated.mostPlayed[0].minutes).toBe(90);
  expect((await ctx.app.inject('/api/games/' + physical.id)).json().rating).toBe(10);
  const edit = await ctx.app.inject({ method: 'PATCH', url: '/api/games/' + physical.id, payload: { rating: 2 } });
  expect(edit.statusCode).toBe(200);
  expect(await steamStats()).toEqual(updated);
});

it('initializes per-store ownership at migration without backdating or losing existing samples', () => {
  const db = new Database(':memory:');
  try {
    migrate(db, 11);
    db.exec(`INSERT INTO virtual_games(provider,appId,title,imported,synced) VALUES
      ('Steam',1,'A',1,1),('Steam',2,'B',1,1),('Other',1,'A',1,1);
      INSERT INTO virtual_playtime_samples VALUES ('Steam',1,'existing',1000,120)`);
    migrate(db);
    migrate(db);
    expect(db.prepare('SELECT provider,initial,added,removed FROM virtual_library_changes ORDER BY provider').all()).toEqual([
      { provider: 'Other', initial: 1, added: 0, removed: 0 }, { provider: 'Steam', initial: 2, added: 0, removed: 0 },
    ]);
    expect(db.prepare('SELECT MIN(at) FROM virtual_library_changes').pluck().get()).toBeGreaterThan(1000);
    expect(db.prepare('SELECT minutes FROM virtual_playtime_samples').pluck().get()).toBe(120);
  } finally {
    db.close();
  }
});

it('tracks only effective virtual additions and removals, including reimports and offline syncs', async () => {
  const provider = await start([game, { ...game, appId: 2 }]);
  const from = Date.now() - 86400000;
  const read = async () => {
    const report = (await ctx.app.inject('/api/virtual/stats?from=' + from + '&to=' + (from + 172800000))).json();
    const points = report.activity.library.points;
    expect(points.at(-1).size).toBe(report.totals.owned);
    return [points.at(-1).size, ...['added', 'removed'].map(key =>
      points.reduce((n: number, row: Record<string, number>) => n + row[key], 0))];
  };
  const save = async (include: number[], sync = false) => {
    const r = await post('import', { token: (await preview(sync)).token, include, exclude: [] });
    expect(r.statusCode).toBe(200);
  };
  expect(await read()).toEqual([0, 0, 0]);
  await save([1]);
  await save([]);
  await save([], true);
  expect(await read()).toEqual([1, 1, 0]);
  await save([2]);
  const physical = await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned' });
  await ctx.app.inject({ method: 'PATCH', url: '/api/steam/games/1', payload: { progress: 'playing', notes: '', rating: 7 } });
  provider.library.mockRejectedValueOnce(Error('offline'));
  expect((await post('preview', { free: true, sync: true })).statusCode).toBeGreaterThanOrEqual(400);
  expect(await read()).toEqual([2, 2, 0]);
  await ctx.app.inject({ method: 'DELETE', url: '/api/games/' + physical.id });
  expect(await read()).toEqual([2, 2, 0]);
  await ctx.app.inject({ method: 'DELETE', url: '/api/steam/games/1' });
  expect(await read()).toEqual([1, 2, 1]);
  await ctx.app.inject({ method: 'DELETE', url: '/api/steam/exclusions/1' });
  await save([1]);
  expect(await read()).toEqual([2, 3, 1]);
  expect(samples().filter(row => (row as { appId: number }).appId === 1)).toHaveLength(1);
});

it('attributes deltas to the ending reading, skips baselines and corrections and isolates provider IDs', async () => {
  await start();
  const day = 86400000;
  const jan = Date.UTC(2026, 0, 1);
  const read = async (a: number, b: number, store = 'Steam') => {
    const reply = await ctx.app.inject('/api/virtual/stats?from=' + a + '&to=' + b + (store ? '&store=' + store : ''));
    expect(reply.statusCode).toBe(200);
    return reply.json().activity;
  };
  const physical = await createGame(ctx.app, { title: game.title, platform: 'PC', status: 'owned' });
  const updated = await ctx.app.inject({
    method: 'PATCH', url: '/api/games/' + physical.id, payload: { playthrough: { minutes: 9000 } },
  });
  expect(updated.statusCode).toBe(200);
  ctx.db.exec(`INSERT INTO virtual_games(collection_id,provider,appId,title,imported,synced) VALUES
    ('test','Steam',1,'Summit',1,1),('test','Other',1,'Summit',1,1),('test','Steam',2,'Aurora',1,1)`);
  const add = ctx.db.prepare('INSERT OR IGNORE INTO virtual_playtime_samples VALUES (\'test\',?,?,?,?,?)');
  for (const [i, minutes] of [120,165,165,30,50].entries()) {
    const at = jan + (i === 0 ? -3 : i - 1) * day;
    for (let retry = 0; retry < 2; retry++) add.run('Steam', 1, 'read-' + i, at, minutes);
  }
  add.run('Steam', 2, 'baseline', jan - 100, 30);
  add.run('Steam', 2, 'next', jan + 3 * day, 90);
  add.run('Other', 1, 'baseline', jan - day, 0);
  add.run('Other', 1, 'read-1', jan, 300);
  expect((await read(jan - 3 * day, jan)).intervals).toEqual([
    { start: null, at: jan - 3 * day, minutes: null, corrections: 0 },
    { start: null, at: jan - 100, minutes: null, corrections: 0 },
  ]);
  const report = await read(jan, jan + 4 * day);
  expect(await read(jan, jan + 4 * day)).toEqual(report);
  expect(report.firstReading).toBe(jan - 3 * day);
  expect(report.intervals).toContainEqual({ start: jan - 3 * day, at: jan, minutes: 45, corrections: 0 });
  expect(report.intervals).toContainEqual({ start: jan + day, at: jan + 2 * day, minutes: null, corrections: 1 });
  expect(report.ranking).toMatchObject([{ appId: 1, minutes: 65 }, { appId: 2, minutes: 60 }]);
  add.run('Steam', 1, 'extra', jan + 3 * day + 1, 60);
  expect((await read(jan, jan + 4 * day)).ranking[0].minutes).toBe(75);
  expect((await read(jan + day, jan + 2 * day)).intervals).toMatchObject([{ minutes: 0 }]);
  expect((await read(jan + 5 * day, jan + 6 * day)).intervals).toEqual([]);
  expect((await read(jan, jan + day, '')).ranking).toMatchObject([
    { provider: 'Other', minutes: 300 }, { provider: 'Steam', minutes: 45 },
  ]);
  const today = Date.now();
  expect((await read(today - day, today + day)).library.points.at(-1).size).toBe(2);
  expect((await read(today - day, today + day, 'Other')).library.points.at(-1).size).toBe(1);
  for (const q of ['from=0', 'from=-1&to=10', 'from=1&to=1', 'from=0&to=999999999999', 'from=1&to=abc'])
    expect((await ctx.app.inject('/api/virtual/stats?' + q)).statusCode).toBe(400);
});

it('handles large selections and repeats without duplicating', async () => {
  await start(Array.from({ length: 5000 }, (_, i) => ({ ...game, appId: i + 1 })));
  const p = await preview();
  expect(
    (await post('import', { token: p.token, include: p.games.map((g: typeof game) => g.appId), exclude: [] })).json()
      .added,
  ).toBe(5000);
  const second = await preview();
  expect(second.games.every((g: { owned: boolean }) => g.owned)).toBe(true);
  expect((await ctx.app.inject('/api/virtual/stats')).json().totals.owned).toBe(5000);
  expect(samples()).toHaveLength(5000);
});

it('imports server-verified IGDB matches and can change a cover without touching personal notes', async () => {
  const results = [
    {
      first_release_date: 1577836800,
      id: 21,
      name: 'Summit',
      genres: [{ name: 'Adventure' }],
      cover: { image_id: 'co21' },
    },
  ];
  const fetchFn: typeof fetch = async (url) => {
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'test', expires_in: 3600 });
    if (String(url).endsWith('/external_games')) return Response.json([{ uid: '1', game: results[0] }]);
    return Response.json(results);
  };
  ctx = await setup({
    steam: { provider: { library: async () => ({ games: [game], invalid: 0, duplicates: 0 }) } },
    igdb: { envClientId: 'a'.repeat(30), envClientSecret: 'b'.repeat(30), client: { fetchFn } },
  });
  await ctx.app.inject({ method: 'PUT', url: '/api/steam/settings', payload: settings });
  const p = await preview();
  expect(p.games[0].matches[0].releaseDate).toBe('2020-01-01');
  expect(p.games[0].recommended).toBe(21);
  expect(p.games[0].matches[0].genres).toEqual(['Adventure']);
  const selection = { token: p.token, include: [1], exclude: [] };
  expect((await post('import', { ...selection, matches: { 1: 99 } })).statusCode).toBe(400);
  expect((await post('import', selection)).statusCode).toBe(200);
  expect((await library()).games[0].metadata.cover).toContain('/co21.jpg');
  await ctx.app.inject({
    method: 'PATCH',
    url: '/api/steam/games/1',
    payload: { notes: 'Personal', progress: null, rating: null },
  });
  results[0] = {
    first_release_date: 1577836800,
    id: 23,
    name: 'Summit II',
    genres: [{ name: 'RPG' }],
    cover: { image_id: 'co23' },
  };
  expect((await post('games/1/matches', { query: 'Summit II', igdbId: 23 })).statusCode).toBe(200);
  expect((await library()).games[0]).toMatchObject({ notes: 'Personal', metadata: { igdbId: 23, genres: ['RPG'] } });
});
it('keeps the previous success when Steam goes offline and never overlaps two reads', async () => {
  const provider = await start();
  await post('import', { token: (await preview()).token, include: [1], exclude: [] });
  const { lastSuccess } = await library();
  let end!: () => void;
  const pending = new Promise<void>((resolve) => {
    end = resolve;
  });
  provider.library.mockImplementationOnce(async () => {
    await pending;
    throw new Error('offline');
  });
  const first = post('preview', { free: true, sync: true }).then((r) => r.statusCode);
  await vi.waitFor(() => expect(provider.library).toHaveBeenCalledTimes(3));
  expect((await post('preview', { free: true, sync: true })).statusCode).toBe(409);
  end();
  expect(await first).toBe(500);
  expect((await library()).lastSuccess).toBe(lastSuccess);
  expect((await library()).history[0].errors).toBe(1);
  expect((await library()).games).toHaveLength(1);
});
it('allows cancellation and prevents applying a cancelled selection', async () => {
  await start();
  const p = await preview();
  await ctx.app.inject({ method: 'DELETE', url: '/api/steam/preview/' + p.token });
  expect((await post('import', { token: p.token, include: [1], exclude: [] })).statusCode).toBe(409);
  expect((await library()).games).toHaveLength(0);
});

it('migrates schema 8 twice without reclassifying previous copies or wishes', () => {
  const db = new Database(':memory:');
  try {
    migrate(db, 8);
    const insert = db.prepare(`INSERT INTO games(title,platform,status,created_at,updated_at,copy_details,photos)
      VALUES ('Aurora','Switch',?,'2026-01-01','2026-01-01',?,?)`);
    insert.run('owned', '{"format":"Digital","value":4500}', '{"front":"cover.jpg"}');
    insert.run('wishlist', null, null);
    const before = db.prepare('SELECT * FROM games').all();
    migrate(db);
    migrate(db);
    expect(db.prepare('SELECT * FROM games').all()).toEqual(before);
    expect(db.prepare('SELECT * FROM virtual_games').all()).toEqual([]);
  } finally {
    db.close();
  }
});
it('bounds timeouts and rejects malformed, truncated or ambiguous Steam responses', async () => {
  const timeout = vi.fn(async () => {
    throw new DOMException('secret', 'TimeoutError');
  });
  await expect(new SteamClient('secret', timeout).library(steamId, false)).rejects.toThrow('timed out');
  expect(timeout).toHaveBeenCalledTimes(1);
  for (const response of [
    new Response('<html>secret'),
    Response.json({ response: { game_count: 1, games: [] } }),
    Response.json({ response: { game_count: 0, games: null } }),
  ]) {
    await expect(new SteamClient('secret', async () => response).library(steamId, false)).rejects.toThrow(
      'Incomplete Steam response',
    );
  }
});
it('validates the entire selection then retries only the failed Steam writes once', async () => {
  const provider = await start([game, { ...game, appId: 2 }, { ...game, appId: 3 }]);
  const { token } = await preview();
  const selection = { token, include: [1, 2], exclude: [3] };
  for (const bogus of [
    { destination: 'physical' },
    { gameId: 1 },
    { provider: 'local' },
    { exclude: [2] },
    { matches: { 2: 11 } },
    { matches: { 5: 0 } },
    { matches: [] },
  ]) {
    expect((await post('import', { ...selection, ...bogus })).statusCode).toBe(400);
  }
  expect((await library()).games).toEqual([]);
  ctx.db.exec(
    "CREATE TRIGGER broken BEFORE INSERT ON virtual_games WHEN NEW.appId=2 BEGIN SELECT RAISE(ABORT,'secret'); END;",
  );
  const first = (await post('import', selection)).json();
  expect(first).toMatchObject({ added: 1, errors: 1, excluded: 1, failed: [{ appId: 2, title: 'Summit' }] });
  expect(JSON.stringify(first)).not.toContain('secret');
  expect((await library()).lastSuccess).toBeNull();
  expect((await post('import', selection)).statusCode).toBe(409);
  ctx.db.exec('DROP TRIGGER broken');
  const retry = { token: first.retryToken };
  expect((await post('retry', retry)).json()).toMatchObject({ added: 1, updated: 0, skipped: 0, errors: 0 });
  expect((await post('retry', retry)).statusCode).toBe(409);
  expect(provider.library).toHaveBeenCalledTimes(2);
  const result = await library();
  expect(result.games.map((g: { appId: number }) => g.appId).sort()).toEqual([1, 2]);
  expect(result.exclusions).toMatchObject([{ appId: 3 }]);
  expect(result.history[0].triggerType).toBe('Retry');
  expect(samples()).toMatchObject([{ appId: 1 }, { appId: 2 }]);
  expect(ctx.db.prepare('SELECT COUNT(DISTINCT observationId) FROM virtual_playtime_samples').pluck().get()).toBe(1);
});
it('keeps preferences, exclusions and copies across restart without a Steam key', async () => {
  await start([game, { ...game, appId: 2 }], 24);
  await post('import', { token: (await preview()).token, include: [1], exclude: [2] });
  const file = join(ctx.dataDir, 'restart.sqlite');
  await ctx.db.backup(file);
  await ctx.app.close();
  const db = new Database(file);
  try {
    db.exec('DELETE FROM steam_credentials');
    const app = await buildApp({ db, dataDir: ctx.dataDir });
    try {
      expect(db.prepare('SELECT * FROM virtual_playtime_samples').all()).toEqual(samples());
      expect((await app.inject('/api/steam/library')).json()).toMatchObject({
        configured: false,
        steamId,
        hours: 24,
        free: 1,
        nextRun: expect.any(Number),
        games: [{ appId: 1 }],
        exclusions: [{ appId: 2 }],
      });
      expect((await app.inject('/api/games')).statusCode).toBe(200);
      expect(
        (await app.inject({ method: 'POST', url: '/api/steam/preview', payload: { free: true, sync: true } }))
          .statusCode,
      ).toBe(400);
    } finally {
      await app.close();
    }
  } finally {
    db.close();
  }
});
it('keeps success and physical copies unchanged on a scheduled failure', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  const provider = await start([game], 6);
  await createGame(ctx.app, { platform: 'PC', title: game.title, status: 'owned' });
  const before = ctx.db.prepare('SELECT * FROM games').all();
  await post('import', { token: (await preview()).token, include: [1], exclude: [] });
  const original = await library();
  provider.library.mockRejectedValueOnce(Error('secret'));
  await vi.advanceTimersByTimeAsync(6 * 3600000);
  const next = await library();
  expect(next.lastSuccess).toBe(original.lastSuccess);
  expect(samples()).toHaveLength(1);
  expect(next.games).toEqual(original.games);
  expect(next.history[0]).toMatchObject({ triggerType: 'Scheduled', errors: 1 });
  expect(JSON.stringify(next)).not.toContain('secret');
  expect(ctx.db.prepare('SELECT * FROM games').all()).toEqual(before);
});
it.each([200, 429])('only suggests complete PC edition names and tolerates missing IGDB (%i)', async (status) => {
  const games = [{ ...game, title: 'Summit Deluxe' }];
  const queries: string[] = [];
  const fetchFn: typeof fetch = async (url, init) => {
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'test', expires_in: 3600 });
    if (String(url).endsWith('/external_games')) return Response.json([]);
    queries.push(String(init?.body));
    return Response.json(
      [
        { id: 1, name: 'Summit' },
        { id: 2, name: 'Summit Deluxe' },
        { id: 3, name: 'Summit Deluxe' },
      ],
      { status },
    );
  };
  ctx = await setup({
    steam: { provider: { library: async () => ({ games, invalid: 0, duplicates: 0 }) } },
    igdb: { envClientId: 'a'.repeat(30), envClientSecret: 'b'.repeat(30), client: { fetchFn } },
  });
  await ctx.app.inject({ method: 'PUT', url: '/api/steam/settings', payload: settings });
  const p = await preview();
  expect(queries[0]).toContain('platforms = (6)');
  expect(p.games[0].recommended).toBe(0);
  expect(p.games[0].matches.map((m: { igdbId: number }) => m.igdbId)).toEqual(status === 200 ? [2, 3] : []);
  const report = (await post('import', { token: p.token, include: [1], exclude: [] })).json();
  expect(report.message).toContain(status === 200 ? 'need review' : 'unavailable');
  expect((await library()).games[0]).toMatchObject({ title: 'Summit Deluxe', metadata: null });
});
it('does not save unusable settings or advance last success on invalid Steam rows', async () => {
  const provider = {
    library: vi
      .fn()
      .mockResolvedValueOnce({ games: [], invalid: 2, duplicates: 0 })
      .mockResolvedValue({ games: [game], invalid: 1, duplicates: 1 }),
  };
  ctx = await setup({ steam: { provider } });
  const save = () => ctx.app.inject({ method: 'PUT', url: '/api/steam/settings', payload: settings });
  expect((await save()).statusCode).toBe(422);
  expect((await library()).steamId).toBe(steamId);
  expect((await library()).lastSuccess).toBeNull();
  expect((await save()).statusCode).toBe(200);
  expect((await library()).games).toEqual([]);
  const p = await preview();
  const result = await post('import', { token: p.token, include: [1], exclude: [] });
  expect(result.json()).toMatchObject({ added: 1, errors: 1, duplicates: 1 });
  expect((await library()).lastSuccess).toBeNull();
});
it('expires a preview and rejects a forged edit of a physical-only identifier', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  await start();
  const physical = await createGame(ctx.app, { platform: 'Switch', title: game.title, status: 'owned' });
  const edit = await ctx.app.inject({
    method: 'PATCH',
    url: '/api/steam/games/' + physical.id,
    payload: { notes: 'wrong', progress: null, rating: null },
  });
  expect(edit.statusCode).toBe(404);
  const p = await preview();
  vi.setSystemTime(Date.now() + 31 * 60_000);
  expect((await post('import', { token: p.token, include: [1], exclude: [] })).statusCode).toBe(409);
  expect((await library()).games).toEqual([]);
  expect((await ctx.app.inject('/api/games/' + physical.id)).json()).toEqual(physical);
});
