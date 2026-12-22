import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { DB } from '../db.js';
import { HttpError } from '../errors.js';
import { PROGRESS } from '../games.js';
import { imageUrl, type IgdbClient, type SteamMetadata } from '../igdb.js';
import { rateLimitConfig } from '../security.js';
import { SteamClient, validateId, type LibraryProvider, type Candidate } from '../steam.js';

interface Settings {
  steamId: string;
  free: number;
  hours: number;
  lastSuccess: number | null;
  nextRun: number | null;
}
type Entry = Candidate & { owned: boolean; excluded: boolean; matches: SteamMetadata[] };
interface Preview {
  token: string;
  expires: number;
  games: Map<number, Entry>;
  invalid: number;
  duplicates: number;
  free: boolean;
  sync: boolean;
  warning: boolean;
}
interface Selection {
  token: string;
  include: number[];
  exclude: number[];
  matches: Record<string, number>;
}

function validateList(ids: number[], p: Preview) {
  if (!Array.isArray(ids) || ids.some((id) => !p.games.has(id))) throw new HttpError(400, 'Unknown Steam game.');
  return new Set(ids);
}

export function registerSteam(
  app: FastifyInstance,
  db: DB,
  igdb: () => IgdbClient | undefined,
  options: { key?: string; provider?: LibraryProvider } = {},
) {
  const provider = options.provider ?? new SteamClient(options.key);
  const configured = !!(options.provider || options.key);
  const settings = () => db.prepare('SELECT * FROM steam_settings').get() as Settings;
  const config = { config: { rateLimit: rateLimitConfig(12) } };
  let preview: Preview | undefined;
  let busy = false;
  let closed = false;

  function checkIdle() {
    if (busy) throw new HttpError(409, 'Steam is busy. Please try again later.');
  }
  function current(token: string) {
    if (!preview || preview.expires < Date.now() || token !== preview.token)
      throw new HttpError(409, 'Preview expired or replaced. Reload your Steam library.');
    return preview;
  }
  function history(trigger: string, added: number, updated: number, skipped: number, errors: number, message: string) {
    db.prepare(
      'INSERT INTO steam_history(at, triggerType, added, updated, skipped, errors, message) VALUES (?,?,?,?,?,?,?)',
    ).run(Date.now(), trigger, added, updated, skipped, errors, message);
    db.exec('DELETE FROM steam_history WHERE id NOT IN (SELECT id FROM steam_history ORDER BY id DESC LIMIT 50)');
    return { added, updated, skipped, errors, message };
  }

  async function prepare(free: boolean, sync: boolean) {
    const { games, invalid, duplicates } = await provider.library(settings().steamId, free);
    const ids = (sql: string) => new Set(db.prepare(sql).pluck().all());
    const owned = ids("SELECT appId FROM virtual_games WHERE provider='Steam'");
    const excluded = ids('SELECT appId FROM steam_exclusions');
    if (!games.length && invalid) throw new HttpError(422, 'Steam returned no usable rows. Try again later.');
    const entries = new Map<number, Entry>();
    for (const game of games) {
      entries.set(game.appId, {
        ...game,
        owned: owned.has(game.appId),
        excluded: excluded.has(game.appId),
        matches: [],
      });
    }
    const client = igdb();
    let warning = false;
    if (client) {
      const pending = games.filter((g) => !owned.has(g.appId) && !excluded.has(g.appId));
      const deadline = Date.now() + 20000;
      for (let i = 0; i < pending.length; i += 200) {
        if (closed || Date.now() > deadline) {
          warning = true;
          break;
        }
        try {
          const batch = await client.steamMatches(pending.slice(i, i + 200).map((g) => g.appId));
          for (const [id, matches] of batch) entries.get(id)!.matches = matches;
        } catch {
          warning = true;
          break;
        } // Metadata is optional.
      }
    }
    return {
      token: randomUUID(),
      games: entries,
      invalid,
      duplicates,
      free,
      sync,
      warning,
      expires: Date.now() + 30 * 60_000,
    } satisfies Preview;
  }

  // The browser supplies only choices. Titles, AppIDs and playtime come from the server snapshot.
  const apply = db.transaction((p: Preview, selection: Selection, scheduled = false) => {
    const include = validateList(selection.include, p);
    const exclude = validateList(selection.exclude, p);
    const now = Date.now();
    const add = db.prepare(`INSERT INTO virtual_games(provider, appId, title, minutes, imported, synced, metadata)
      VALUES ('Steam',?,?,?,?,?,?) ON CONFLICT(provider,appId) DO NOTHING`);
    const update = db.prepare(`UPDATE virtual_games SET minutes=COALESCE(?,minutes), synced=?
      WHERE provider='Steam' AND appId=?`);
    const ignore = db.prepare('INSERT OR IGNORE INTO steam_exclusions VALUES (?,?)');
    let added = 0,
      updated = 0,
      skipped = p.duplicates,
      review = 0;
    for (const game of p.games.values()) {
      const { appId, title, minutes, matches, owned, excluded } = game;
      if (include.has(appId) && (exclude.has(appId) || excluded || owned))
        throw new HttpError(400, 'Selection contains an unavailable game.');
      if (exclude.has(appId) && !owned) ignore.run(appId, title);
      if (owned && p.sync) {
        updated += update.run(minutes, now, appId).changes;
      } else if (include.has(appId)) {
        const chosen = selection.matches?.[appId] ?? (matches.length === 1 ? matches[0].igdbId : 0);
        const metadata = matches.find((m) => m.igdbId === chosen);
        if (chosen && !metadata) throw new HttpError(400, 'Invalid IGDB match.');
        if (!metadata && matches.length > 1) review++;
        added += add.run(appId, title, minutes, now, now, metadata ? JSON.stringify(metadata) : null).changes;
      } else skipped++;
    }
    db.prepare('UPDATE steam_settings SET free=?, lastSuccess=CASE WHEN ? THEN ? ELSE lastSuccess END').run(
      Number(p.free),
      Number(p.sync || !settings().lastSuccess),
      now,
    );
    const message = [p.warning && 'IGDB partially unavailable.', review && review + ' matches need review.']
      .filter(Boolean)
      .join(' ');
    return history(scheduled ? 'Scheduled' : p.sync ? 'Sync' : 'Import', added, updated, skipped, p.invalid, message);
  });

  app.get('/api/steam/settings', async () => ({ ...settings(), configured }));
  app.put<{ Body: { steamId: string; free: boolean; hours: number } }>(
    '/api/steam/settings',
    config,
    async ({ body }) => {
      checkIdle();
      if (!body || typeof body.free !== 'boolean' || ![0, 6, 24, 168].includes(body.hours))
        throw new HttpError(400, 'Invalid Steam preferences.');
      validateId(body.steamId);
      const old = settings();
      if (
        old.steamId &&
        old.steamId !== body.steamId &&
        db
          .prepare(
            "SELECT 1 FROM virtual_games WHERE provider='Steam' UNION ALL SELECT 1 FROM steam_exclusions LIMIT 1",
          )
          .get()
      )
        throw new HttpError(409, 'This library is already linked to a different Steam account.');
      busy = true;
      try {
        const result = await provider.library(body.steamId, body.free);
        db.prepare('UPDATE steam_settings SET steamId=?,free=?,hours=?,nextRun=?').run(
          body.steamId,
          Number(body.free),
          body.hours,
          body.hours ? Date.now() + body.hours * 3600000 : null,
        );
        preview = undefined;
        return { count: result.games.length };
      } finally {
        busy = false;
      }
    },
  );
  app.post('/api/steam/pause', async () => {
    checkIdle();
    db.exec('UPDATE steam_settings SET hours=0,nextRun=NULL');
    return { ok: true };
  });
  app.get('/api/steam/library', async () => ({
    ...settings(),
    configured,
    igdb: !!igdb(),
    games: db
      .prepare("SELECT * FROM virtual_games WHERE provider='Steam' ORDER BY title")
      .all()
      .map((row) => {
        const g = row as { metadata: string | null };
        return { ...g, metadata: g.metadata ? JSON.parse(g.metadata) : null };
      }),
    exclusions: db.prepare('SELECT * FROM steam_exclusions ORDER BY title').all(),
    history: db.prepare('SELECT * FROM steam_history ORDER BY id DESC LIMIT 50').all(),
  }));

  app.post<{ Body: { free: boolean; sync: boolean } }>('/api/steam/preview', config, async ({ body }) => {
    checkIdle();
    if (typeof body?.free !== 'boolean' || typeof body.sync !== 'boolean') throw new HttpError(400, 'Invalid options.');
    busy = true;
    try {
      const p = (preview = await prepare(body.free, body.sync));
      return { ...p, games: [...p.games.values()] };
    } catch (e) {
      history(body.sync ? 'Sync' : 'Import', 0, 0, 0, 1, e instanceof HttpError ? e.message : 'Steam unavailable.');
      throw e;
    } finally {
      busy = false;
    }
  });

  app.delete<{ Params: { token: string } }>('/api/steam/preview/:token', async ({ params }) => {
    if (preview?.token === params.token) preview = undefined;
    return { ok: true };
  });

  async function searchPC(query: string) {
    const client = igdb();
    if (!client || typeof query !== 'string' || !query.trim() || query.length > 180)
      throw new HttpError(400, 'Check title and IGDB connection.');
    const matches = await client.searchGames(query, 6, true);
    return matches.map((g) => ({
      igdbId: g.igdbId,
      title: g.title,
      year: g.year,
      genres: g.genres ?? [],
      cover: imageUrl('cover', 'preview', g.imageId),
    }));
  }

  // Re-run the same PC lookup when saving. Never trust a client-supplied image URL.
  app.post<{ Params: { id: string }; Body: { query: string; igdbId?: number } }>(
    '/api/steam/games/:id/matches',
    config,
    async ({ params, body }) => {
      const game = db.prepare("SELECT title FROM virtual_games WHERE provider='Steam' AND appId=?").get(params.id);
      if (!game) throw new HttpError(404, 'Virtual game not found.');
      const matches = await searchPC(body?.query);
      if (body.igdbId !== undefined) {
        const match = matches.find((m) => m.igdbId === body.igdbId);
        if (!match) throw new HttpError(409, 'Search again to confirm this match.');
        db.prepare("UPDATE virtual_games SET metadata=? WHERE provider='Steam' AND appId=?").run(
          JSON.stringify(match),
          params.id,
        );
      }
      return matches;
    },
  );

  app.post<{ Body: { token: string; appId: number; query: string } }>(
    '/api/steam/matches',
    config,
    async ({ body }) => {
      const p = current(body?.token);
      const game = p.games.get(body.appId);
      if (!game || game.owned) throw new HttpError(400, 'Invalid candidate.');
      const matches = await searchPC(body.query);
      for (const g of matches) {
        if (!game.matches.some((m) => m.igdbId === g.igdbId)) game.matches.push(g);
      }
      return matches.length ? game.matches : [];
    },
  );
  app.post<{ Body: Selection }>('/api/steam/import', async ({ body }) => {
    checkIdle();
    const p = current(body?.token);
    const result = apply(p, body);
    preview = undefined;
    return result;
  });
  app.delete<{ Params: { id: string } }>('/api/steam/exclusions/:id', async ({ params }) => {
    checkIdle();
    db.prepare('DELETE FROM steam_exclusions WHERE appId=?').run(params.id);
    preview = undefined;
    return { ok: true };
  });
  app.patch<{ Params: { id: string }; Body: { rating: number | null; progress: string | null; notes: string; favorite?: boolean } }>(
    '/api/steam/games/:id',
    async ({ params, body }) => {
      if (
        !body ||
        (body.favorite !== undefined && typeof body.favorite !== 'boolean') ||
        typeof body.notes !== 'string' ||
        body.notes.length > 5000 ||
        (body.rating !== null && (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 10)) ||
        (body.progress !== null && !PROGRESS.some((x) => x === body.progress))
      )
        throw new HttpError(400, 'Invalid personal details.');
      const result = db
        .prepare("UPDATE virtual_games SET rating=?,progress=?,notes=?,favorite=COALESCE(?,favorite) WHERE provider='Steam' AND appId=?")
        .run(body.rating, body.progress, body.notes, body.favorite == null ? null : Number(body.favorite), params.id);
      if (!result.changes) throw new HttpError(404, 'Virtual game not found.');
      return { ok: true };
    },
  );
  app.delete<{ Params: { id: string } }>('/api/steam/games/:id', async ({ params }) => {
    checkIdle();
    db.transaction(() => {
      db.prepare(
        `INSERT OR IGNORE INTO steam_exclusions SELECT appId,title FROM virtual_games
        WHERE provider='Steam' AND appId=?`,
      ).run(params.id);
      db.prepare("DELETE FROM virtual_games WHERE provider='Steam' AND appId=?").run(params.id);
    })();
    preview = undefined;
    return { ok: true };
  });

  async function tick() {
    if (closed || busy) return;
    if (preview && preview.expires <= Date.now()) preview = undefined;
    const s = settings();
    if (!s.hours || !s.nextRun || s.nextRun > Date.now() || preview) return;
    busy = true;
    try {
      db.prepare('UPDATE steam_settings SET nextRun=?').run(Date.now() + s.hours * 3600000);
      const p = await prepare(!!s.free, true);
      if (closed) return;
      const include = [...p.games.values()].filter((g) => !g.owned && !g.excluded).map((g) => g.appId);
      apply(p, { token: p.token, include, exclude: [], matches: {} }, true);
    } catch (e) {
      if (!closed) history('Scheduled', 0, 0, 0, 1, e instanceof HttpError ? e.message : 'Sync failed.');
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(() => {
    void tick().catch(() => app.log.warn('Steam sync failed'));
  }, 60000);
  timer.unref();
  app.addHook('onClose', async () => {
    closed = true;
    clearInterval(timer);
    preview = undefined;
  });
}
