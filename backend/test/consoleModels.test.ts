import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CONSOLE_MODELS,
  CONSOLE_PLATFORMS,
  getModel,
  matchesIgdbVersion,
  suggestModel,
} from '../src/consoleModels.js';
import { migrate } from '../src/db.js';
import { ENV_ID, ENV_SECRET, FakeIgdb, openQueue } from './igdbHelpers.js';
import { setup, type TestContext } from './helpers.js';

// The ADR-12 Home and Handheld groups (frontend/src/platformList.ts), copied: the backend never reads frontend/.
const ADR12_CONSOLES = [
  'PS1', 'PS2', 'PS3', 'PS4', 'PS5', 'NES', 'SNES', 'Nintendo 64', 'GameCube', 'Wii', 'Wii U', 'Switch', 'Switch 2',
  'Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S',
  'Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast',
  'PSP', 'PS Vita', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Nintendo 3DS', 'Game Gear',
];

describe('catalogue integrity', () => {
  it('uses the ADR-12 console platforms and covers each of them', () => {
    expect([...CONSOLE_PLATFORMS]).toEqual(ADR12_CONSOLES);
    for (const m of CONSOLE_MODELS) expect(ADR12_CONSOLES).toContain(m.platform);
    for (const p of ADR12_CONSOLES) expect(CONSOLE_MODELS.some((m) => m.platform === p)).toBe(true);
  });

  it('has unique keys and the ADR-20 models on the right platforms', () => {
    const keys = CONSOLE_MODELS.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(CONSOLE_MODELS.filter((m) => m.platform === 'PS3').map((m) => m.key)).toEqual([
      'ps3-original', 'ps3-slim', 'ps3-super-slim',
    ]);
    const gba = CONSOLE_MODELS.filter((m) => m.platform === 'Game Boy Advance').map((m) => m.key);
    expect(gba).toEqual(['gba-original', 'gba-sp-ags-001', 'gba-sp-ags-101', 'gba-micro']);
    expect(CONSOLE_MODELS.filter((m) => m.platform === 'Game Boy Color')).toHaveLength(1);
    expect(CONSOLE_MODELS.some((m) => m.platform.endsWith(' SP'))).toBe(false);
  });

  it('keeps the stored keys of the ADR-21 Xbox and Sega models', () => {
    const added = ADR12_CONSOLES.slice(13, 23).concat('Game Gear');
    expect(added.flatMap((p) => CONSOLE_MODELS.filter((m) => m.platform === p).map((m) => m.key))).toEqual([
      'xbox-original',
      'xbox360-original', 'xbox360-s', 'xbox360-e',
      'xboxone-original', 'xboxone-s', 'xboxone-x', 'xboxone-s-all-digital',
      'xboxseries-x', 'xboxseries-s', 'xboxseries-x-digital',
      'mastersystem-original', 'mastersystem-2',
      'megadrive-model-1', 'megadrive-model-2', 'megadrive-model-3',
      'megacd-model-1', 'megacd-model-2', 'megacd-cdx',
      '32x-original',
      'saturn-model-1', 'saturn-model-2',
      'dreamcast-original',
      'gamegear-original', 'gamegear-micro',
    ]);
  });

  it('has clean aliases: lower case, no duplicates inside a model, each model identifiable on its own', () => {
    for (const platform of ADR12_CONSOLES) {
      const models = CONSOLE_MODELS.filter((m) => m.platform === platform);
      for (const m of models) {
        expect(new Set(m.aliases).size).toBe(m.aliases.length);
        for (const a of m.aliases) expect(a).toBe(a.trim().toLowerCase());
        if (models.length > 1) {
          // At least one alias that no sibling shares, so a model is never only "ambiguous".
          const others = new Set(models.filter((o) => o !== m).flatMap((o) => o.aliases));
          expect(m.aliases.some((a) => !others.has(a)), m.key).toBe(true);
        }
      }
    }
  });

  it('only suggests editions on Game Boy Color and the GBA SP models', () => {
    const withEditions = CONSOLE_MODELS.filter((m) => m.editions).map((m) => m.key);
    expect(withEditions).toEqual(['gbc-original', 'gba-sp-ags-001', 'gba-sp-ags-101']);
  });
});

describe('suggestModel', () => {
  const s = (platform: string, edition: string | null) => suggestModel({ id: 1, platform, edition });

  it('matches an alias and keeps the rest of the edition', () => {
    expect(s('PS3', 'Slim 120GB')).toMatchObject({ model: 'ps3-slim', reason: 'alias', editionAfter: '120GB' });
    expect(s('PS3', 'slim')).toMatchObject({ model: 'ps3-slim', reason: 'alias', editionAfter: null });
    expect(s('PS3', 'Charcoal · Slim, 250 GB')).toMatchObject({ model: 'ps3-slim', editionAfter: 'Charcoal 250 GB' });
    expect(s('PS3', '"Slim" - 120GB')).toMatchObject({ editionAfter: '120GB' });
  });

  it('lets the longest alias win', () => {
    expect(s('PS3', 'Super Slim 500GB')).toMatchObject({ model: 'ps3-super-slim', editionAfter: '500GB' });
    expect(s('PS5', 'Slim Digital')).toMatchObject({ model: 'ps5-slim-digital', editionAfter: null });
    expect(s('Nintendo 3DS', 'New 3DS XL Pikachu')).toMatchObject({ model: '3ds-new-xl', editionAfter: 'Pikachu' });
  });

  it('matches whole words only', () => {
    expect(s('PS3', 'Slimline')).toBeUndefined();
    expect(s('PS3', 'Fatal')).toBeUndefined();
  });

  it('uses the only model of a platform and leaves the edition unchanged', () => {
    expect(s('Game Boy Color', 'Atomic Purple')).toEqual({
      consoleId: 1,
      current: { platform: 'Game Boy Color', edition: 'Atomic Purple' },
      model: 'gbc-original',
      candidates: ['gbc-original'],
      editionAfter: 'Atomic Purple',
      reason: 'only-model',
    });
    expect(s('Game Boy Color', null)).toMatchObject({ reason: 'only-model', editionAfter: null });
  });

  it('is ambiguous when several models share the matched alias', () => {
    expect(s('Game Boy Advance', 'SP Platinum')).toMatchObject({
      model: null,
      reason: 'ambiguous',
      candidates: ['gba-sp-ags-001', 'gba-sp-ags-101'],
      editionAfter: 'Platinum',
    });
    expect(s('Game Boy Advance', 'SP front lit Platinum')).toMatchObject({ model: 'gba-sp-ags-001', reason: 'alias' });
  });

  it('gives no row when nothing matches on a multi-model platform, or for an unknown platform', () => {
    expect(s('PS3', 'Charcoal 250GB')).toBeUndefined();
    expect(s('PS3', null)).toBeUndefined();
    expect(s('Atari 2600', 'Slim')).toBeUndefined();
    expect(s('Steam', null)).toBeUndefined();
  });

  it('matches Xbox and Sega editions', () => {
    const model = (platform: string, edition: string) => s(platform, edition)?.model;
    expect(s('Xbox 360', 'Slim 250GB')).toMatchObject({ model: 'xbox360-s', editionAfter: '250GB' });
    expect(model('Xbox One', 'One S All-Digital')).toBe('xboxone-s-all-digital');
    expect(model('Xbox One', 'One S')).toBe('xboxone-s');
    expect(model('Xbox Series X|S', 'Series X Digital')).toBe('xboxseries-x-digital');
    expect(model('Xbox Series X|S', 'Series S Digital')).toBe('xboxseries-s');
    expect(model('Mega Drive', 'Genesis 3')).toBe('megadrive-model-3');
    expect(model('Mega-CD', 'CDX')).toBe('megacd-cdx');
    expect(model('Saturn', 'MK-80000A')).toBe('saturn-model-2');
    expect(model('Game Gear', 'Micro')).toBe('gamegear-micro');
    // A possessive "s" must not read as the S model.
    expect(s('Xbox 360', "Assassin's Creed")).toBeUndefined();
  });

  it('never suggests a hidden model', () => {
    const slim = getModel('ps3-slim')!;
    slim.hidden = true;
    try {
      expect(s('PS3', 'Slim')).toBeUndefined();
    } finally {
      delete slim.hidden;
    }
  });
});

describe('matchesIgdbVersion', () => {
  it('compares the version name ignoring case and punctuation', () => {
    const slim = getModel('ps3-slim');
    expect(matchesIgdbVersion(slim, 'PlayStation 3 Slim')).toBe(true);
    expect(matchesIgdbVersion(slim, 'playstation-3 slim')).toBe(true);
    expect(matchesIgdbVersion(slim, 'PlayStation 3 Super Slim')).toBe(false);
    expect(matchesIgdbVersion(slim, null)).toBe(false);
    expect(matchesIgdbVersion(getModel('gbc-original'), 'anything')).toBe(false);
    expect(matchesIgdbVersion(undefined, 'PlayStation 3 Slim')).toBe(false);
  });
});

describe('migration 5', () => {
  it('adds the column and keeps every row and edition of a 0.10.0 database', () => {
    const db = new Database(':memory:');
    migrate(db, 4);
    db.prepare(
      `INSERT INTO consoles (platform, edition, status, accessories, image_url, image_source, created_at, updated_at)
       VALUES ('PS3', 'Slim 120GB', 'owned', '[{"name":"Pad","quantity":2}]', '/covers/a.png', 'igdb', 't1', 't2'),
              ('Switch', NULL, 'wishlist', '[]', NULL, NULL, 't3', 't4')`,
    ).run();
    const before = db.prepare('SELECT * FROM consoles ORDER BY id').all();
    migrate(db);
    migrate(db); // idempotent
    expect(db.pragma('user_version', { simple: true })).toBe(5);
    const after = db.prepare('SELECT * FROM consoles ORDER BY id').all() as Record<string, unknown>[];
    expect(after.map(({ model, ...rest }) => ({ model, rest }))).toEqual(
      (before as Record<string, unknown>[]).map((row) => ({ model: null, rest: row })),
    );
    db.close();
  });
});

describe('API', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await setup();
  });
  afterEach(async () => ctx.close());

  const post = (payload: unknown) => ctx.app.inject({ method: 'POST', url: '/api/consoles', payload: payload as object });
  const patch = (id: number, payload: unknown) =>
    ctx.app.inject({ method: 'PATCH', url: `/api/consoles/${id}`, payload: payload as object });

  it('serves the static catalogue with a one hour cache and no aliases', async () => {
    const res = await ctx.app.inject('/api/console-models');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('max-age=3600');
    const body = res.json();
    expect(body.platforms.map((p: { platform: string }) => p.platform)).toEqual(ADR12_CONSOLES);
    const ps3 = body.platforms.find((p: { platform: string }) => p.platform === 'PS3');
    expect(ps3.models[1]).toEqual({
      key: 'ps3-slim', label: 'Slim', codes: 'CECH-2000 / 2100 / 2500 / 3000', year: 2009, hidden: false,
      igdbVersion: 'PlayStation 3 Slim',
    });
    expect(JSON.stringify(body)).not.toContain('aliases');
    const gbc = body.platforms.find((p: { platform: string }) => p.platform === 'Game Boy Color');
    expect(gbc.models[0].editions).toContain('Atomic Purple');
  });

  it('stores a model, returns modelLabel and clears it with null', async () => {
    const created = await post({ platform: 'PS3', status: 'owned', model: 'ps3-slim', edition: '120GB' });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ model: 'ps3-slim', modelLabel: 'Slim', edition: '120GB' });
    const id = created.json().id;
    expect((await ctx.app.inject(`/api/consoles/${id}`)).json()).toMatchObject({ model: 'ps3-slim', modelLabel: 'Slim' });
    expect((await ctx.app.inject('/api/consoles')).json().items[0]).toMatchObject({ modelLabel: 'Slim' });
    expect((await patch(id, { model: 'ps3-super-slim' })).json()).toMatchObject({ modelLabel: 'Super Slim' });
    expect((await patch(id, { edition: '500GB' })).json()).toMatchObject({ model: 'ps3-super-slim' });
    expect((await patch(id, { model: null })).json()).toMatchObject({ model: null, modelLabel: null });
    expect((await post({ platform: 'PS3', status: 'owned' })).json()).toMatchObject({ model: null, modelLabel: null });
  });

  it('rejects an unknown model, a model of another platform and a bad type with 400', async () => {
    expect((await post({ platform: 'PS3', status: 'owned', model: 'gba-micro' })).statusCode).toBe(400);
    expect((await post({ platform: 'PS3', status: 'owned', model: 'nope' })).statusCode).toBe(400);
    expect((await post({ platform: 'Dreamcast', status: 'owned', model: 'ps3-slim' })).statusCode).toBe(400);
    expect((await post({ platform: 'PS3', status: 'owned', model: 3 })).statusCode).toBe(400);
    expect((await post({ platform: 'PS3', status: 'owned', model: '' })).statusCode).toBe(400);
    const c = (await post({ platform: 'PS3', status: 'owned', model: 'ps3-slim' })).json();
    const wrong = await patch(c.id, { model: 'psp-go' });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error).toMatch(/model/);
    // Changing the platform while keeping the stored model is refused; clearing it at the same time works.
    expect((await patch(c.id, { platform: 'PS4' })).statusCode).toBe(400);
    expect((await patch(c.id, { platform: 'PS4', model: 'ps4-slim' })).json()).toMatchObject({ platform: 'PS4', modelLabel: 'Slim' });
    expect((await patch(c.id, { platform: 'PS5', model: null })).json()).toMatchObject({ platform: 'PS5', model: null });
    expect((await patch(999, { model: 'ps3-slim' })).statusCode).toBe(404);
    expect((await ctx.app.inject('/api/consoles/1')).json().model).toBeNull();
  });

  it('still accepts a stored free-text console with an unlisted platform and no model', async () => {
    const c = await post({ platform: 'Atari 2600', status: 'owned', edition: 'Slim' });
    expect(c.statusCode).toBe(201);
    expect((await patch(c.json().id, { edition: 'VMU' })).statusCode).toBe(200);
  });

  describe('copyImageFrom', () => {
    const putImage = (id: number) => {
      fs.mkdirSync(path.join(ctx.dataDir, 'covers'), { recursive: true });
      fs.writeFileSync(path.join(ctx.dataDir, 'covers', `src-${id}.png`), 'logo-bytes');
      ctx.db.prepare("UPDATE consoles SET image_url = ?, image_source = 'igdb' WHERE id = ?").run(`/covers/src-${id}.png`, id);
    };
    const files = () => fs.readdirSync(path.join(ctx.dataDir, 'covers')).sort();

    it('copies the logo to a distinct file, so deleting one unit keeps the other logo', async () => {
      const src = (await post({ platform: 'PS3', status: 'owned' })).json();
      putImage(src.id);
      const copy = await post({ platform: 'PS3', status: 'owned', model: 'ps3-slim', copyImageFrom: src.id });
      expect(copy.statusCode).toBe(201);
      const body = copy.json();
      expect(body.imageSource).toBe('igdb');
      expect(body.imageUrl).toMatch(/^\/covers\/console-2-.+\.png$/);
      expect(body.imageUrl).not.toBe(`/covers/src-${src.id}.png`);
      expect(files()).toHaveLength(2);
      expect(fs.readFileSync(path.join(ctx.dataDir, 'covers', path.basename(body.imageUrl)), 'utf8')).toBe('logo-bytes');
      expect((await ctx.app.inject({ method: 'DELETE', url: `/api/consoles/${src.id}` })).statusCode).toBe(204);
      expect(files()).toEqual([path.basename(body.imageUrl)]);
    });

    it('creates the console without an image when the source has none or its file is gone', async () => {
      const src = (await post({ platform: 'PS3', status: 'owned' })).json();
      expect((await post({ platform: 'PS3', status: 'owned', copyImageFrom: src.id })).json().imageUrl).toBeNull();
      ctx.db.prepare("UPDATE consoles SET image_url = '/covers/gone.png', image_source = 'igdb' WHERE id = ?").run(src.id);
      const res = await post({ platform: 'PS3', status: 'owned', copyImageFrom: src.id });
      expect(res.statusCode).toBe(201);
      expect(res.json().imageUrl).toBeNull();
    });

    it('answers 404 for an unknown source without creating anything, and 400 for a bad id', async () => {
      expect((await post({ platform: 'PS3', status: 'owned', copyImageFrom: 99 })).statusCode).toBe(404);
      expect((await post({ platform: 'PS3', status: 'owned', copyImageFrom: 0 })).statusCode).toBe(400);
      expect((await ctx.app.inject('/api/consoles')).json().total).toBe(0);
      // Not accepted on PATCH.
      const c = (await post({ platform: 'PS3', status: 'owned' })).json();
      expect((await patch(c.id, { copyImageFrom: 1 })).json()).not.toHaveProperty('copyImageFrom');
    });
  });

  describe('GET /api/consoles/model-suggestions', () => {
    it('lists one row per console without a model, in list order, with the ADR-20 reasons', async () => {
      const mk = async (platform: string, edition: string | null, model?: string) =>
        (await post({ platform, status: 'owned', ...(edition ? { edition } : {}), ...(model ? { model } : {}) })).json().id as number;
      const slim = await mk('PS3', 'Slim 120GB');
      const sup = await mk('PS3', 'Super Slim 500GB');
      const gbc = await mk('Game Boy Color', 'Atomic Purple');
      const sp = await mk('Game Boy Advance', 'SP Platinum');
      await mk('PS3', 'Charcoal');
      await mk('PS3', 'Slim', 'ps3-slim');
      await mk('Atari 2600', 'Slim');
      const res = await ctx.app.inject('/api/consoles/model-suggestions');
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const rows = res.json();
      expect(rows.map((r: { consoleId: number }) => r.consoleId).sort()).toEqual([slim, sup, gbc, sp].sort());
      const by = (id: number) => rows.find((r: { consoleId: number }) => r.consoleId === id);
      expect(by(slim)).toEqual({
        consoleId: slim, current: { platform: 'PS3', edition: 'Slim 120GB' }, model: 'ps3-slim',
        candidates: ['ps3-slim'], editionAfter: '120GB', reason: 'alias',
      });
      expect(by(sup)).toMatchObject({ model: 'ps3-super-slim', editionAfter: '500GB' });
      expect(by(gbc)).toMatchObject({ model: 'gbc-original', reason: 'only-model', editionAfter: 'Atomic Purple' });
      expect(by(sp)).toMatchObject({ model: null, reason: 'ambiguous', candidates: ['gba-sp-ags-001', 'gba-sp-ags-101'] });
    });

    it('is empty without consoles and behind the login', async () => {
      expect((await ctx.app.inject('/api/consoles/model-suggestions')).json()).toEqual([]);
      const locked = await setup({ appPassword: 'secret-pass' });
      try {
        expect((await locked.app.inject('/api/consoles/model-suggestions')).statusCode).toBe(401);
        expect((await locked.app.inject('/api/console-models')).statusCode).toBe(401);
      } finally {
        await locked.close();
      }
    });
  });
});

describe('IGDB logos and models', () => {
  let ctx: TestContext;
  let fake: FakeIgdb;
  beforeEach(async () => {
    fake = new FakeIgdb();
    ctx = await setup({
      igdb: { envClientId: ENV_ID, envClientSecret: ENV_SECRET, client: { fetchFn: fake.fetch, queue: openQueue(), retryDelayMs: 1 } },
    });
  });
  afterEach(async () => ctx.close());

  const get = (url: string) => ctx.app.inject(url);
  const ps3 = {
    id: 9,
    name: 'PlayStation 3',
    platform_logo: { image_id: 'ps3own' },
    versions: [
      { name: 'PlayStation 3 Original', platform_logo: { image_id: 'ps3fat' } },
      { name: 'PlayStation 3 Slim', platform_logo: { image_id: 'ps3slim' } },
    ],
  };
  const aConsole = async (model?: string) =>
    (await ctx.app.inject({ method: 'POST', url: '/api/consoles', payload: { platform: 'PS3', status: 'owned', ...(model ? { model } : {}) } })).json();

  it('flags and lists first the logo of the requested model', async () => {
    fake.platforms = () => [ps3];
    const plain = (await get('/api/igdb/platform-logos?platform=PS3')).json().results;
    expect(plain.map((r: { imageId: string }) => r.imageId)).toEqual(['ps3own', 'ps3fat', 'ps3slim']);
    expect(plain.every((r: { matchesModel: boolean }) => r.matchesModel === false)).toBe(true);
    const res = (await get('/api/igdb/platform-logos?platform=PS3&model=ps3-slim')).json().results;
    expect(res.map((r: { imageId: string; matchesModel: boolean }) => [r.imageId, r.matchesModel])).toEqual([
      ['ps3slim', true], ['ps3own', false], ['ps3fat', false],
    ]);
    // Without a platform, and with a model that has no IGDB version: order unchanged, nothing flagged.
    expect((await get('/api/igdb/platform-logos?q=ps3&model=ps3-slim')).json().results[0].matchesModel).toBe(true);
    fake.platforms = () => [{ ...ps3, versions: [] }];
    expect((await get('/api/igdb/platform-logos?platform=PS3&model=ps3-slim')).json().results.map((r: { matchesModel: boolean }) => r.matchesModel)).toEqual([false]);
  });

  it('rejects an unknown model, or a model of another platform, with 400', async () => {
    expect((await get('/api/igdb/platform-logos?platform=PS3&model=nope')).statusCode).toBe(400);
    expect((await get('/api/igdb/platform-logos?platform=PS4&model=ps3-slim')).statusCode).toBe(400);
  });

  it('is confident for a model only when its version logo exists, else offers the platform logo as uncertain', async () => {
    fake.platforms = () => [ps3];
    const suggest = async (id: number) => (await get(`/api/consoles/${id}/igdb-suggestion`)).json();
    const slim = await aConsole('ps3-slim');
    expect(await suggest(slim.id)).toMatchObject({
      confident: true,
      candidates: [{ imageId: 'ps3slim', matchesModel: true }, { imageId: 'ps3own', matchesModel: false }, { imageId: 'ps3fat', matchesModel: false }],
    });
    // Super Slim has an igdbVersion but IGDB has no logo for it.
    const sup = await aConsole('ps3-super-slim');
    expect(await suggest(sup.id)).toMatchObject({ confident: false, candidates: [{ imageId: 'ps3own' }, { imageId: 'ps3fat' }, { imageId: 'ps3slim' }] });
    // No model: unchanged ADR-19 behaviour.
    const none = await aConsole();
    expect(await suggest(none.id)).toMatchObject({ confident: true, candidates: [{ imageId: 'ps3own', matchesModel: false }, {}, {}] });
    // A model without an igdbVersion falls back to the platform logo, uncertain.
    const fat = await ctx.app.inject({ method: 'POST', url: '/api/consoles', payload: { platform: 'GameCube', status: 'owned', model: 'gamecube-original' } });
    fake.platforms = () => [{ id: 21, name: 'GameCube', platform_logo: { image_id: 'gcown' } }];
    expect(await suggest(fat.json().id)).toMatchObject({ confident: false, candidates: [{ imageId: 'gcown' }] });
  });
});
