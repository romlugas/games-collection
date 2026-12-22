import Database from 'better-sqlite3';
import { migrate } from '../src/db.js';
import { afterEach, expect, it, vi } from 'vitest';
import { setup, createGame, type TestContext } from './helpers.js';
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

it('normalizes Steam IDs, unknown times and duplicates without losing a zero', async () => {
  const games = [
    { appid: 2, name: ' A ', playtime_forever: 0 },
    { appid: 3, name: 'B' },
    { appid: 3, name: 'B' },
    null,
  ];
  const client = new SteamClient('secret', async (url) => {
    const params = new URL(String(url)).searchParams;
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
  ctx = await setup({ appPassword: 'password', steam: { key: 'secret' } });
  for (const url of ['/api/steam/settings', '/api/steam/library'])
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
  ctx.db.prepare('UPDATE games SET photos=? WHERE id=?').run('{"front":"box.jpg"}', physical.id);
  const rows = () => ctx.db.prepare('SELECT * FROM games').all();
  const before = rows();
  const p = await preview();
  expect(p.games[0].owned).toBe(false);
  expect((await library()).games).toHaveLength(0);
  expect((await post('import', { token: p.token, include: [1, 999], exclude: [] })).statusCode).toBe(400);
  expect((await post('import', { token: p.token, include: [1], exclude: [] })).json().added).toBe(1);
  const url = '/api/steam/games/1';
  expect(
    (await ctx.app.inject({ method: 'PATCH', url, payload: { rating: 9, notes: 'Steam', progress: 'playing', favorite: true } }))
      .statusCode,
  ).toBe(200);
  for (const minutes of [90, 100, null]) {
    provider.library.mockResolvedValueOnce({ games: [{ ...game, minutes }], invalid: 0, duplicates: 0 });
    const next = await preview(true);
    expect((await post('import', { token: next.token, include: [], exclude: [] })).json().updated).toBe(1);
  }
  expect((await library()).games).toMatchObject([{ minutes: 100, notes: 'Steam', progress: 'playing', rating: 9, favorite: 1 }]);
  expect(rows()).toEqual(before);
  expect((await ctx.app.inject({ method: 'DELETE', url })).statusCode).toBe(200);
  expect((await library()).games).toHaveLength(0);
  expect((await preview()).games[0].excluded).toBe(true);
  expect(rows()).toEqual(before);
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
  await post('pause', {});
  provider.library.mockClear();
  await vi.advanceTimersByTimeAsync(7 * 3600000);
  expect(provider.library).not.toHaveBeenCalled();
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
});

it('imports server-verified IGDB matches and can change a cover without touching personal notes', async () => {
  const results = [{ id: 21, name: 'Summit', genres: [{ name: 'Adventure' }], cover: { image_id: 'co21' } }];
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
  results[0] = { id: 23, name: 'Summit II', genres: [{ name: 'RPG' }], cover: { image_id: 'co23' } };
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
