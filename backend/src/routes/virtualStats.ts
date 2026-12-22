import type { FastifyInstance } from 'fastify';
import type { DB } from '../db.js';
import { HttpError } from '../errors.js';

export function registerVirtualStats(app: FastifyInstance, db: DB) {
  // virtual_games has exactly one row per (provider, appId), including across pages.
  const stores = db.prepare('SELECT DISTINCT provider FROM virtual_games ORDER BY provider').pluck();
  const scope = 'FROM virtual_games WHERE (@store IS NULL OR provider = @store)';
  const totals = db.prepare(`SELECT COUNT(*) AS owned, SUM(minutes) AS minutes,
    COUNT(minutes) AS known, COUNT(*) FILTER (WHERE minutes = 0) AS unplayed,
    COUNT(*) FILTER (WHERE progress IN ('completed','completed-100','replaying')) AS completed
    ${scope}`);
  const covers = db.prepare(`SELECT title, json_extract(metadata, '$.cover') AS coverUrl
    ${scope} AND coverUrl IS NOT NULL ORDER BY imported DESC, provider, appId LIMIT 3`);

  app.get<{ Querystring: { store?: string } }>('/api/virtual/stats', async ({ query }, reply) => {
    const store = query.store ?? null;
    if (store !== null && typeof store !== 'string') throw new HttpError(400, 'Invalid store.');
    reply.header('Cache-Control', 'no-store');
    return { stores: stores.all(), totals: totals.get({ store }), covers: covers.all({ store }) };
  });
}
