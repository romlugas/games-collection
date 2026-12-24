import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db.js';
import { IgdbQueue } from '../src/igdb.js';
import { IGDB_PLATFORM_IDS, igdbPlatformId } from '../src/igdbPlatforms.js';
import { createGame, FakeMetadata, PNG_1PX, setup, type TestContext } from './helpers.js';
import { ENV_ID, ENV_SECRET, FakeIgdb, fakeImages, openQueue, rawGame } from './igdbHelpers.js';

const IMAGES = 'https://images.igdb.com/igdb/image/upload';

let ctx: TestContext;
let fake: FakeIgdb;
let images: ReturnType<typeof fakeImages>;
let metadata: FakeMetadata;

async function start(queue = openQueue(), configured = true) {
  ctx = await setup({
    metadata,
    fetchFn: images.fetchFn,
    igdb: {
      ...(configured ? { envClientId: ENV_ID, envClientSecret: ENV_SECRET } : {}),
      client: { fetchFn: fake.fetch, queue, retryDelayMs: 1 },
    },
  });
}

beforeEach(() => {
  fake = new FakeIgdb();
  images = fakeImages();
  metadata = new FakeMetadata();
});
afterEach(async () => ctx?.close());

const get = (url: string) => ctx.app.inject(url);
const post = (url: string, payload: object) => ctx.app.inject({ method: 'POST', url, payload });
const del = (url: string) => ctx.app.inject({ method: 'DELETE', url });
const game = (title = 'Zelda', platform = 'Switch') => createGame(ctx.app, { title, platform, status: 'owned' });
const aConsole = async (platform = 'PS5') => (await post('/api/consoles', { platform, status: 'owned' })).json();
const coverFiles = () => fs.readdirSync(path.join(ctx.dataDir, 'covers')).sort();
const fileOf = (url: string) => path.join(ctx.dataDir, 'covers', path.basename(url));
const upload = (id: number) =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/games/${id}/cover`,
    headers: { 'content-type': 'multipart/form-data; boundary=----igdbtest' },
    payload: Buffer.concat([
      Buffer.from('------igdbtest\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'),
      PNG_1PX,
      Buffer.from('\r\n------igdbtest--\r\n'),
    ]),
  });

describe('platform map', () => {
  it('has the ids of ADR-19 and nothing for other labels', () => {
    expect(Object.keys(IGDB_PLATFORM_IDS)).toHaveLength(32);
    expect(igdbPlatformId('Switch 2')).toBe(508);
    const xboxAndSega = {
      Xbox: 11, 'Xbox 360': 12, 'Xbox One': 49, 'Xbox Series X|S': 169, 'Master System': 64, 'Mega Drive': 29,
      'Mega-CD': 78, '32X': 30, Saturn: 32, Dreamcast: 23, 'Game Gear': 35,
    };
    for (const [label, id] of Object.entries(xboxAndSega)) expect(igdbPlatformId(label), label).toBe(id);
    for (const label of ['Emulation', 'Hack', 'ps5', 'constructor', undefined]) expect(igdbPlatformId(label)).toBeUndefined();
  });
});

describe('without credentials', () => {
  it('answers 503 on every IGDB call and keeps the rest working', async () => {
    await start(openQueue(), false);
    const g = await game();
    const c = await aConsole();
    expect((await get('/api/igdb/nothing')).statusCode).toBe(404);
    const responses = [
      await get('/api/igdb/games?q=a'),
      await get('/api/igdb/games'),
      await get('/api/igdb/platform-logos?platform=PS5'),

      await get(`/api/games/${g.id}/igdb-suggestion`),
      await get(`/api/consoles/${c.id}/igdb-suggestion`),
      await post('/api/games', { title: 'A', platform: 'Switch', status: 'owned', rawgId: 1, igdbImageId: 'co1' }),
      await post(`/api/games/${g.id}/igdb-cover`, { imageId: 'co1' }),
      await post(`/api/consoles/${c.id}/igdb-logo`, { imageId: 'pl1' }),
    ];
    for (const res of responses) {
      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({ error: 'IGDB is not configured' });
    }
    expect((await del(`/api/consoles/${c.id}/image`)).statusCode).toBe(200);
    expect(fake.calls).toEqual([]);
    expect(images.urls).toEqual([]);
  });
});

describe('game search', () => {
  beforeEach(async () => start());

  it('filters on the mapped platform and returns the documented shape', async () => {
    fake.games = () => [rawGame(7, 'Zelda', [130, 41]), { id: 8, name: 'No cover' }, rawGame(9, 'Bad id', [130], '../x')];
    const res = await get('/api/igdb/games?q=%20zelda%20&platform=Switch');
    expect(res.json()).toEqual({
      results: [
        { igdbId: 7, title: 'Zelda', year: 2017, platforms: ['P130', 'P41'], imageId: 'co7', previewUrl: `${IMAGES}/t_cover_big/co7.jpg` },
      ],
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({ endpoint: 'games', clientId: ENV_ID });
    expect(fake.calls[0].body).toBe(
      'search "zelda"; fields name, first_release_date, platforms.abbreviation, platforms.name, cover.image_id; ' +
        'where cover != null & platforms = (130); limit 12;',
    );
  });

  it('searches again without the filter when it finds nothing, and never filters an unmapped label', async () => {
    fake.games = (body) => (body.includes('platforms = (') ? [] : [rawGame(1, 'Zelda', [])]);
    expect((await get('/api/igdb/games?q=zelda&platform=Switch')).json().results).toHaveLength(1);
    expect(fake.calls).toHaveLength(2);
    await get('/api/igdb/games?q=zelda&platform=Emulation');
    await get('/api/igdb/games?q=zelda');
    expect(fake.calls).toHaveLength(4);
    for (const call of fake.calls.slice(1)) expect(call.body).toContain('where cover != null; limit 12;');
  });

  it('validates the query', async () => {
    for (const url of ['/api/igdb/games', '/api/igdb/games?q=', '/api/igdb/games?q=%20', `/api/igdb/games?q=${'a'.repeat(101)}`]) {
      expect((await get(url)).statusCode, url).toBe(400);
    }
    expect(fake.calls).toEqual([]);
  });

  it('passes upstream failures on as JSON errors', async () => {
    fake.apiStatuses = [500];
    const failed = await get('/api/igdb/games?q=a');
    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toEqual({ error: 'IGDB error (HTTP 500)' });
    fake.apiStatuses = [429, 429];
    const limited = await get('/api/igdb/games?q=a');
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBe('2');
  });

  it('limits searches to 240 a minute', async () => {
    for (let i = 0; i < 240; i++) expect((await get('/api/igdb/games?q=a')).statusCode).toBe(200);
    expect((await get('/api/igdb/games?q=a')).statusCode).toBe(429);
  });
});

describe('full queue', () => {
  it('answers 429 with Retry-After 2', async () => {
    const queue = new IgdbQueue({ maxActive: 1, maxWaiting: 0 });
    await start(queue);
    let release = (): void => undefined;
    const held = queue.run(() => new Promise<void>((resolve) => (release = resolve)));
    const res = await get('/api/igdb/games?q=a');
    expect(res.statusCode).toBe(429);
    expect(res.headers['retry-after']).toBe('2');
    release();
    await held;
  });
});

describe('game suggestion', () => {
  beforeEach(async () => start());
  const suggest = async (id: number) => (await get(`/api/games/${id}/igdb-suggestion`)).json();

  it('is confident with exactly one close title on the platform, listed first', async () => {
    fake.games = () => [
      rawGame(1, 'Something else entirely', [130]),
      rawGame(2, 'Hollow Knight', [130]),
      rawGame(3, 'Hollow Moon', [130]),
      rawGame(4, 'Unrelated', [130]),
    ];
    const s = await suggest((await game('Hollow Knight')).id);
    expect(s.confident).toBe(true);
    expect(s.candidates).toHaveLength(3);
    expect(s.candidates[0]).toMatchObject({ igdbId: 2, imageId: 'co2', previewUrl: `${IMAGES}/t_cover_big/co2.jpg` });
  });

  it.each<[string, string, string, ReturnType<typeof rawGame>[]]>([
    ['two close titles', 'Final Fantasy VII', 'Switch', [rawGame(1, 'Final Fantasy VII', [130]), rawGame(2, 'Final Fantasy VIII', [130])]],
    ['no close title', 'Hollow Knight', 'Switch', [rawGame(1, 'Celeste', [130])]],
    ['an unmapped platform', 'Celeste', 'Emulation', [rawGame(1, 'Celeste', [130])]],
  ])('is uncertain with %s', async (_name, title, platform, found) => {
    fake.games = () => found;
    const s = await suggest((await game(title, platform)).id);
    expect(s.confident).toBe(false);
    expect(s.candidates).toHaveLength(found.length);
  });

  it('is uncertain after falling back to the unfiltered search', async () => {
    fake.games = (body) => (body.includes('platforms = (') ? [] : [rawGame(1, 'Celeste', [130])]);
    expect(await suggest((await game('Celeste')).id)).toMatchObject({ confident: false, candidates: [{ igdbId: 1 }] });
  });

  it('answers empty without results, 404 for an unknown game, and writes nothing', async () => {
    const g = await game();
    expect(await suggest(g.id)).toEqual({ candidates: [], confident: false });
    expect((await get(`/api/games/${g.id}`)).json()).toEqual(g);
    expect((await get('/api/games/999/igdb-suggestion')).statusCode).toBe(404);
    expect(images.urls).toEqual([]);
  });
});

const ps5 = {
  id: 167,
  name: 'PlayStation 5',
  platform_logo: { image_id: 'plown' },
  versions: [
    { name: 'Initial version', platform_logo: { image_id: 'plown' } },
    { name: 'Pro', platform_logo: { image_id: 'plpro' } },
    { name: 'No logo' },
  ],
};

describe('console logos', () => {
  beforeEach(async () => start());

  it('lists the platform logo then its version logos, without duplicates', async () => {
    fake.platforms = () => [ps5];
    const res = await get('/api/igdb/platform-logos?platform=PS5');
    expect(res.json()).toEqual({
      results: [
        { igdbPlatformId: 167, name: 'PlayStation 5', version: null, imageId: 'plown', previewUrl: `${IMAGES}/t_logo_med/plown.png`, matchesModel: false },
        { igdbPlatformId: 167, name: 'PlayStation 5', version: 'Pro', imageId: 'plpro', previewUrl: `${IMAGES}/t_logo_med/plpro.png`, matchesModel: false },
      ],
    });
    expect(fake.calls[0].endpoint).toBe('platforms');
    expect(fake.calls[0].body).toContain('where id = 167; limit 1;');
  });

  it('searches by name with q, returns nothing for an unmapped label without q, and needs one of both', async () => {
    fake.platforms = () => [{ id: 41, name: 'Wii U', platform_logo: { image_id: 'plu' } }, { id: 5, name: 'Wii', platform_logo: { image_id: 'plw' } }];
    const res = await get('/api/igdb/platform-logos?platform=Emulation&q=wii');
    expect(res.json().results.map((r: { name: string }) => r.name)).toEqual(['Wii', 'Wii U']);
    expect(fake.calls[0].body).toContain('where name ~ *"wii"*; limit 10;');
    expect((await get('/api/igdb/platform-logos?platform=Emulation')).json()).toEqual({ results: [] });
    expect(fake.calls).toHaveLength(1);
    expect((await get('/api/igdb/platform-logos')).statusCode).toBe(400);
    expect((await get('/api/igdb/platform-logos?q=%20')).statusCode).toBe(400);
  });

  it('is confident only when the mapped platform has its own logo', async () => {
    const c = await aConsole('PS5');
    const suggest = async (id: number) => (await get(`/api/consoles/${id}/igdb-suggestion`)).json();
    fake.platforms = () => [ps5];
    expect(await suggest(c.id)).toMatchObject({ confident: true, candidates: [{ version: null }, { version: 'Pro' }] });
    fake.platforms = () => [{ ...ps5, platform_logo: undefined }];
    expect(await suggest(c.id)).toMatchObject({ confident: false, candidates: [{ imageId: 'plown' }, { imageId: 'plpro' }] });
    // Mapped id without any logo: search by the label instead, never confident.
    fake.platforms = (body) => (body.includes('where id') ? [] : [ps5]);
    expect((await suggest(c.id)).confident).toBe(false);
    expect(fake.calls.at(-1)?.body).toContain('name ~ *"PS5"*');
    const other = await aConsole('Neo Geo');
    fake.platforms = () => [ps5];
    expect((await suggest(other.id)).confident).toBe(false);
    expect((await get('/api/consoles/999/igdb-suggestion')).statusCode).toBe(404);
  });
});

describe.each([
  { kind: 'game', stored: 't_cover_big_2x', ext: 'jpg', field: 'coverUrl', source: 'coverSource' },
  { kind: 'console', stored: 't_720p', ext: 'png', field: 'imageUrl', source: 'imageSource' },
])('$kind pick', ({ kind, stored, ext, field, source }) => {
  beforeEach(async () => start());

  const make = () => (kind === 'game' ? game() : aConsole());
  const base = (id: number) => `/api/${kind}s/${id}`;
  const pick = (id: number, body: object) => post(`${base(id)}/${kind === 'game' ? 'igdb-cover' : 'igdb-logo'}`, body);
  const remove = (id: number) => del(`${base(id)}/${kind === 'game' ? 'cover' : 'image'}`);

  it('downloads from a server-built URL, replaces the previous file and can be removed', async () => {
    const item = await make();
    const first = await pick(item.id, { imageId: 'abc1', url: 'https://evil.example/x' });
    expect(first.statusCode).toBe(200);
    expect(first.json()[source]).toBe('igdb');
    expect(first.json()[field]).toMatch(new RegExp(`^/media/test-context/.+\\.${ext}$`));
    expect(images.urls).toEqual([`${IMAGES}/${stored}/abc1.${ext}`]);
    expect((await get(first.json()[field])).statusCode).toBe(200);

    const second = await pick(item.id, { imageId: 'abc1' });
    expect(second.json()[field]).not.toBe(first.json()[field]);
    expect(coverFiles()).toEqual([path.basename(second.json()[field])]);

    for (let i = 0; i < 2; i++) {
      const res = await remove(item.id);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ [field]: null, [source]: null });
    }
    expect(coverFiles()).toEqual([]);
  });

  it('answers 409 with onlyIfEmpty when an image exists, also one that appeared during the download', async () => {
    const item = await make();
    const [a, b] = await Promise.all([
      pick(item.id, { imageId: 'a', onlyIfEmpty: true }),
      pick(item.id, { imageId: 'b', onlyIfEmpty: true }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(coverFiles()).toHaveLength(1);
    const downloads = images.urls.length;
    const again = await pick(item.id, { imageId: 'c', onlyIfEmpty: true });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toHaveProperty('error');
    expect(images.urls).toHaveLength(downloads);
  });

  it('changes nothing when the download fails', async () => {
    const item = await make();
    const before = (await pick(item.id, { imageId: 'good' })).json();
    const failures: [() => Promise<Response>, number][] = [
      [async () => new Response('', { status: 404 }), 502],
      [async () => Promise.reject(new TypeError('fetch failed')), 502],
      [async () => Promise.reject(new DOMException('slow', 'TimeoutError')), 504],
      [async () => new Response('<html>', { headers: { 'content-type': `image/${ext}` } }), 502],
      [async () => new Response(Buffer.alloc(16 * 1024 * 1024, 0xff)), 502],
    ];
    for (const [fail, status] of failures) {
      images.state.fail = fail;
      const res = await pick(item.id, { imageId: 'bad' });
      expect(res.statusCode).toBe(status);
      expect(res.json().error).toMatch(/^Image download/);
    }
    expect((await get(base(item.id))).json()).toEqual(before);
    expect(coverFiles()).toEqual([path.basename(before[field])]);
  });

  it('rejects anything that is not an image id, and unknown items', async () => {
    const item = await make();
    for (const imageId of ['', '../x', 'ABC', 'a/b', 'https://x', 'a'.repeat(65), undefined]) {
      expect((await pick(item.id, { imageId })).statusCode, String(imageId)).toBe(400);
    }
    expect((await pick(999, { imageId: 'a' })).statusCode).toBe(404);
    expect((await remove(999)).statusCode).toBe(404);
    expect(images.urls).toEqual([]);
  });

  it('leaves no file when the item is deleted during the download, and deletes the image with the item', async () => {
    const item = await make();
    images.state.fail = async () => {
      await del(base(item.id));
      return new Response(kind === 'game' ? Buffer.from([0xff, 0xd8, 0xff, 0xe0]) : PNG_1PX);
    };
    expect((await pick(item.id, { imageId: 'a' })).statusCode).toBe(404);
    expect(coverFiles()).toEqual([]);

    images.state.fail = undefined;
    const other = await make();
    const url = (await pick(other.id, { imageId: 'a' })).json()[field];
    expect(fs.existsSync(fileOf(url))).toBe(true);
    expect((await del(base(other.id))).statusCode).toBe(204);
    expect(fs.existsSync(fileOf(url))).toBe(false);
  });

  it('limits picks to 120 a minute', async () => {
    for (let i = 0; i < 120; i++) expect((await pick(999, { imageId: 'a' })).statusCode).toBe(404);
    expect((await pick(999, { imageId: 'a' })).statusCode).toBe(429);
  });
});

describe('console fields', () => {
  it('start empty and cannot be written through create or update', async () => {
    await start();
    const created = (await post('/api/consoles', { platform: 'PS5', status: 'owned', imageUrl: '/covers/x', imageSource: 'igdb' })).json();
    expect(created).toMatchObject({ imageUrl: null, imageSource: null });
    const patched = await ctx.app.inject({ method: 'PATCH', url: `/api/consoles/${created.id}`, payload: { imageUrl: '/covers/x' } });
    expect(patched.json().imageUrl).toBeNull();
  });
});

describe('RAWG never replaces an IGDB cover', () => {
  const details = (rawgId: number, imageUrl: string | null) => ({
    rawgId,
    title: `Game ${rawgId}`,
    releaseDate: '2017-02-24',
    genres: ['Action'],
    description: 'd',
    imageUrl,
  });

  beforeEach(async () => {
    await start();
    metadata.games.set(1, details(1, 'https://media.rawg.io/media/games/a.jpg'));
    metadata.games.set(2, details(2, 'https://media.rawg.io/media/games/b.jpg'));
    metadata.games.set(3, details(3, null));
  });

  const picked = async () => {
    const g = await createGame(ctx.app, { title: 'A', platform: 'Switch', status: 'owned', rawgId: 1 });
    return (await post(`/api/games/${g.id}/igdb-cover`, { imageId: 'mine' })).json();
  };
  const keeps = (body: object, g: { coverUrl: string }) => {
    expect(body).toMatchObject({ coverUrl: g.coverUrl, coverSource: 'igdb' });
    expect(coverFiles()).toEqual([path.basename(g.coverUrl)]);
  };

  const draft = { title: 'My game', platform: 'Switch', status: 'wishlist', rawgId: 1, igdbImageId: 'co42' };

  it('creates a RAWG game with the chosen IGDB cover and skips downloading the RAWG image', async () => {
    const res = await post('/api/games', draft);
    expect(res.statusCode).toBe(201);
    const g = res.json();
    expect(g).toMatchObject({
      title: 'My game', platform: 'Switch', status: 'wishlist', rawgId: 1,
      genres: ['Action'], releaseDate: '2017-02-24', description: 'd', coverSource: 'igdb',
    });
    expect(images.urls).toEqual([`${IMAGES}/t_cover_big_2x/co42.jpg`]);
    expect(g.backdropUrl).toBe('https://media.rawg.io/media/resize/1280/-/games/a.jpg');
    keeps((await get(`/api/games/${g.id}`)).json(), g);
    keeps((await post(`/api/games/${g.id}/refresh-metadata`, {})).json(), g);
  });

  it('validates the image id before downloading and leaves no game on failure', async () => {
    expect((await post('/api/games', { ...draft, igdbImageId: 'https://example.com/image.jpg' })).statusCode).toBe(400);
    expect((await post('/api/games', { ...draft, rawgId: null })).statusCode).toBe(400);
    expect(images.urls).toEqual([]);
    images.state.fail = async () => new Response(null, { status: 404 });
    expect((await post('/api/games', draft)).statusCode).toBe(502);
    expect((await get('/api/games')).json().total).toBe(0);
    expect(coverFiles()).toEqual([]);
    images.state.fail = undefined;
    expect((await post('/api/games', draft)).statusCode).toBe(201);
    expect((await get('/api/games')).json().total).toBe(1);
  });

  it('on refresh-metadata', async () => {
    const g = await picked();
    const downloads = images.urls.length;
    keeps((await post(`/api/games/${g.id}/refresh-metadata`, {})).json(), g);
    expect(images.urls).toHaveLength(downloads);
  });

  it.each([2, 3])('on rawg-link to game %i', async (rawgId) => {
    const g = await picked();
    const res = await post(`/api/games/${g.id}/rawg-link`, { rawgId });
    expect(res.json().rawgId).toBe(rawgId);
    keeps(res.json(), g);
  });

  it.each(['pick', 'upload'])('when a %s lands while RAWG is still downloading', async (action) => {
    const g = await createGame(ctx.app, { title: 'A', platform: 'Switch', status: 'owned' });
    let chosen: { coverUrl: string; coverSource: string } | undefined;
    images.state.fail = async () => {
      images.state.fail = undefined;
      chosen = (action === 'pick' ? await post(`/api/games/${g.id}/igdb-cover`, { imageId: 'mine' }) : await upload(g.id)).json();
      return new Response(PNG_1PX, { headers: { 'content-type': 'image/png' } });
    };
    const res = await post(`/api/games/${g.id}/rawg-link`, { rawgId: 2 });
    expect(res.json()).toMatchObject({ rawgId: 2, coverUrl: chosen!.coverUrl, coverSource: chosen!.coverSource });
    expect(coverFiles()).toEqual([path.basename(chosen!.coverUrl)]);
  });

  it('but an upload replaces it, and RAWG may fill again after removal', async () => {
    const g = await picked();
    expect((await upload(g.id)).json().coverSource).toBe('upload');
    expect(coverFiles()).toHaveLength(1);
    await del(`/api/games/${g.id}/cover`);
    expect((await post(`/api/games/${g.id}/refresh-metadata`, {})).json().coverSource).toBe('rawg');
  });
});

describe('migration 4', () => {
  const at3 = () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    migrate(db, 3);
    return db;
  };
  const insert = (db: Database.Database, title: string, url: string | null, source: string | null) =>
    db
      .prepare(
        `INSERT INTO games (title, platform, status, rating, notes, cover_url, rawg_id, release_date, genres, description, created_at, updated_at, cover_source)
         VALUES (?, 'PC', 'completed', 9, 'n', ?, 5, '2020-01-02', '["RPG"]', 'd', 'c', 'u', ?)`,
      )
      .run(title, url, source);
  const indexes = (db: Database.Database) =>
    db.prepare("SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name").all();

  it('upgrades a v3 database without losing anything', () => {
    const db = at3();
    insert(db, 'rawg', '/covers/1.jpg', 'rawg');
    insert(db, 'upload', '/covers/2.png', 'upload');
    insert(db, 'none', null, null);
    insert(db, 'deleted', null, null);
    db.exec("DELETE FROM games WHERE title = 'deleted'");
    db.exec(`INSERT INTO consoles (platform, edition, status, purchase_price, accessories, created_at, updated_at)
             VALUES ('PS5', 'Slim', 'owned', 39900, '[{"name":"Pad","quantity":2}]', 'c', 'u')`);
    const games = db.prepare('SELECT * FROM games ORDER BY id').all();
    const consoles = db.prepare('SELECT * FROM consoles').all() as object[];
    expect(() => db.exec("UPDATE games SET cover_source = 'igdb'")).toThrow();
    const indexesBefore = indexes(db);

    migrate(db, 6);
    migrate(db, 6); // idempotent

    expect(db.pragma('user_version', { simple: true })).toBe(6);
    expect(db.prepare('SELECT * FROM games ORDER BY id').all()).toEqual(games);
    expect(db.prepare('SELECT * FROM consoles').all()).toEqual(consoles.map((c) => ({ ...c, image_url: null, image_source: null, model: null, photo_url: null })));
    expect(indexes(db)).toEqual(indexesBefore);
    expect(indexesBefore).toHaveLength(4);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'games_new'").all()).toEqual([]);
    expect(db.prepare("SELECT name, seq FROM sqlite_sequence WHERE name LIKE 'games%'").all()).toEqual([{ name: 'games', seq: 4 }]);
    expect(insert(db, 'next', '/covers/5.jpg', 'igdb').lastInsertRowid).toBe(5);
    expect(() => insert(db, 'bad', null, 'bogus')).toThrow();
    expect(() => db.exec("UPDATE consoles SET image_source = 'upload'")).toThrow();
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
    db.close();
  });

  it.each([false, true])('keeps the id counter of an empty table (had games: %s)', (had) => {
    const db = at3();
    if (had) {
      insert(db, 'a', null, null);
      db.exec('DELETE FROM games');
    }
    migrate(db, 6);
    expect(insert(db, 'next', null, null).lastInsertRowid).toBe(had ? 2 : 1);
    db.close();
  });
});
