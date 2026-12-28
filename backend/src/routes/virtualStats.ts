import type { FastifyInstance } from 'fastify';
import type { DB } from '../db.js';
import { activityReader, cachedReport } from '../virtualActivity.js';
import { HttpError } from '../errors.js';

type GenreSource = { genres: string | null; minutes: number | null };

// SQLite NOCASE only folds ASCII. Match the shelf's Unicode keys, keeping
// the first spelling and counting each license once per distinct genre.
function genreTotals(rows: Iterable<GenreSource>) {
  const totals = new Map<string | null, { genre: string | null; count: number; known: number; minutes: number | null }>();
  for (const { genres, minutes } of rows) {
    const tags = new Map<string | null, string | null>();
    for (const value of genres ? JSON.parse(genres) : []) {
      if (typeof value !== 'string') continue;
      const name = value.trim().normalize('NFC');
      const key = name.toLowerCase();
      if (name && !tags.has(key)) tags.set(key, name);
    }
    if (!tags.size) tags.set(null, null);
    for (const [key, genre] of tags) {
      const row = totals.get(key) ?? { genre, count: 0, known: 0, minutes: null };
      row.count++;
      if (minutes != null) {
        row.known++;
        row.minutes = (row.minutes ?? 0) + minutes;
      }
      totals.set(key, row);
    }
  }
  return [...totals.values()].sort((a, b) => b.count - a.count || (a.genre ?? '').localeCompare(b.genre ?? '', 'en'));
}

export function registerVirtualStats(app: FastifyInstance, db: DB) {
  // virtual_games has exactly one row per (provider, appId), including across pages.
  const activity = activityReader(db);
  const stores = db.prepare(`SELECT provider FROM my_virtual_games UNION
    SELECT provider FROM my_virtual_library_changes WHERE initial > 0 OR added > 0 ORDER BY provider`).pluck();
  const scope = 'FROM my_virtual_games WHERE (@store IS NULL OR provider = @store)';
  const totals = db.prepare(`SELECT COUNT(*) AS owned, SUM(minutes) AS minutes,
    COUNT(minutes) AS known, COUNT(*) FILTER (WHERE minutes = 0) AS unplayed,
    COUNT(*) FILTER (WHERE progress IN ('completed','completed-100','replaying')) AS completed
    ${scope}`);
  const covers = db.prepare(`SELECT title, json_extract(metadata, '$.cover') AS coverUrl
    ${scope} AND coverUrl IS NOT NULL ORDER BY imported DESC, provider, appId LIMIT 3`);

  const byStatus = db.prepare(`SELECT COALESCE(progress, 'unset') AS status, COUNT(*) AS count
    ${scope} GROUP BY COALESCE(progress, 'unset')`);
  const byPlaytime = db.prepare(`SELECT CASE
      WHEN minutes IS NULL THEN 'unknown'
      WHEN minutes = 0 THEN 'zero'
      WHEN minutes < 60 THEN 'under1'
      WHEN minutes < 600 THEN 'from1'
      WHEN minutes < 3000 THEN 'from10'
      WHEN minutes <= 6000 THEN 'from50'
      ELSE 'over100'
    END AS bucket, COUNT(*) AS count
    ${scope} GROUP BY bucket`);
  const mostPlayed = db.prepare(`SELECT provider, appId, title, minutes, json_extract(metadata, '$.cover') AS coverUrl
    ${scope} AND minutes > 0
    ORDER BY minutes DESC, title COLLATE NOCASE, appId, provider LIMIT 20`);

  const byGenre = db.prepare(`SELECT minutes,
    CASE WHEN json_type(metadata, '$.genres') = 'array' THEN json_extract(metadata, '$.genres') END AS genres
    ${scope} ORDER BY provider, appId`);
  const byRating = db.prepare(`SELECT rating, COUNT(*) AS count
    ${scope} AND rating BETWEEN 1 AND 10 GROUP BY rating ORDER BY rating`);
  const bestRated = db.prepare(`SELECT provider, appId, title, rating, json_extract(metadata, '$.cover') AS coverUrl
    ${scope} AND rating BETWEEN 1 AND 10
    ORDER BY rating DESC, title COLLATE NOCASE, appId, provider LIMIT 1`);

  // Changing the requested period does not change all-time statistics.
  const summary = cachedReport(db, (store: string | null) => {
    const params = { store };
    return {
      stores: stores.all(),
      totals: totals.get(params),
      covers: covers.all(params),
      byStatus: byStatus.all(params),
      byPlaytime: byPlaytime.all(params),
      mostPlayed: mostPlayed.all(params),
      byGenre: genreTotals(byGenre.iterate(params) as Iterable<GenreSource>),
      byRating: byRating.all(params),
      bestRated: bestRated.get(params) ?? null,
    };
  });

  app.get<{ Querystring: { store?: string; from?: string; to?: string } }>('/api/virtual/stats', async ({ query }, reply) => {
    const store = query.store ?? null;
    if (store !== null && typeof store !== 'string') throw new HttpError(400, 'Invalid store.');
    reply.header('Cache-Control', 'no-store');
    const history = activity(store, query.from, query.to);
    return { ...summary(store), activity: history };
  });
}
