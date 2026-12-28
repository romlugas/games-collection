import { actor } from './context.js';
import type { DB } from './db.js';
import { HttpError } from './errors.js';

type Sample = { provider: string; appId: number; observedAt: number; minutes: number };
type Interval = { start: number | null; at: number; minutes: number | null; corrections: number };
type Change = { at: number; initial: number; added: number; removed: number };
type Gain = { provider: string; appId: number; minutes: number };

// Keep a small set of recently viewed store/period combinations. Never reuse
// results after a write on this connection or a commit on another connection.
export function cachedReport<Args extends unknown[], Result>(db: DB, compute: (...args: Args) => Result) {
  const revision = db.prepare('SELECT total_changes(), data_version FROM pragma_data_version').raw();
  const recent = new Map<string, Result>();
  let version = '';
  return (...args: Args): Result => {
    const current = JSON.stringify(revision.get());
    if (version !== current) {
      recent.clear();
      version = current;
    }
    const key = JSON.stringify([actor().collectionId,...args]);
    const previous = recent.get(key);
    if (previous !== undefined) return previous;
    const value = compute(...args);
    if (recent.size >= 4) recent.delete(recent.keys().next().value!);
    recent.set(key, value);
    return value;
  };
}

// The browser supplies local calendar boundaries as UTC milliseconds, including DST changes.
export function activityReader(db: DB) {
  // Start each indexed scan with the preceding reading, even if it is outside the window.
  const samples = db.prepare(`SELECT g.provider, g.appId, s.observedAt, s.minutes
    FROM my_virtual_games g CROSS JOIN my_virtual_playtime_samples s
    WHERE (@store IS NULL OR g.provider=@store) AND s.provider=g.provider AND s.appId=g.appId
      AND s.observedAt < @to AND s.observedAt >= COALESCE((
        SELECT MAX(p.observedAt) FROM my_virtual_playtime_samples p
        WHERE p.provider=g.provider AND p.appId=g.appId AND p.observedAt < @from
      ), @from)
    ORDER BY g.provider, g.appId, s.observedAt, s.observationId`);
  // Resolve all positive gains in one query, even for a full-library sync.
  const leaders = db.prepare(`SELECT g.provider, g.appId, g.title, json_extract(g.metadata, '$.cover') AS coverUrl,
      json_extract(j.value, '$.minutes') AS minutes
    FROM json_each(?) j CROSS JOIN my_virtual_games g
    WHERE g.provider=json_extract(j.value, '$.provider') AND g.appId=json_extract(j.value, '$.appId')
    ORDER BY minutes DESC, g.title COLLATE NOCASE, g.appId, g.provider LIMIT 5`);
  const changes = db.prepare(`SELECT at, SUM(initial) AS initial, SUM(added) AS added, SUM(removed) AS removed
    FROM my_virtual_library_changes WHERE (@store IS NULL OR provider=@store) AND at < @to
    GROUP BY at ORDER BY at`);
  const first = db.prepare(`SELECT MIN((SELECT MIN(s.observedAt) FROM my_virtual_playtime_samples s
    WHERE s.provider=g.provider AND s.appId=g.appId)) FROM my_virtual_games g
    WHERE (@store IS NULL OR g.provider=@store)`).pluck();
  const coverage = db.prepare(`SELECT MIN(at) FROM my_virtual_library_changes WHERE @store IS NULL OR provider=@store`).pluck();

  const read = cachedReport(db, calculate);

  return (store: string | null, start?: string, end?: string) => {
    if (start === undefined && end === undefined) return undefined;
    const from = Number(start), to = Number(end);
    if (typeof start !== 'string' || typeof end !== 'string' || !/^\d{1,15}$/.test(start) ||
        !/^\d{1,15}$/.test(end) || to <= from || to - from > 367 * 86400000)
      throw new HttpError(400, 'Invalid activity period.');

    return read(store, from, to);
  };

  function calculate(store: string | null, from: number, to: number) {
    const intervals = new Map<string, Interval>();
    const gains: Gain[] = [];
    let previous: Sample | undefined;
    let gain: Gain | undefined;
    for (const sample of samples.iterate({ store, from, to }) as Iterable<Sample>) {
      const { provider, appId, observedAt: at, minutes } = sample;
      if (previous?.provider !== provider || previous.appId !== appId) {
        previous = undefined;
        gain = undefined;
      }
      if (at >= from) {
        const start = previous?.observedAt ?? null;
        const key = start + ':' + at;
        let interval = intervals.get(key);
        if (!interval) {
          interval = { start, at, minutes: null, corrections: 0 };
          intervals.set(key, interval);
        }
        if (previous) {
          const delta = minutes - previous.minutes;
          if (delta < 0) interval.corrections++;
          else {
            interval.minutes = (interval.minutes ?? 0) + delta;
            if (delta > 0) {
              if (!gain) {
                gain = { provider, appId, minutes: 0 };
                gains.push(gain);
              }
              gain.minutes += delta;
            }
          }
        }
      }
      previous = sample;
    }
    const ranking = gains.length ? leaders.all(JSON.stringify(gains)) : [];

    let size = 0;
    const since = coverage.get({ store }) as number | null;
    const points: { at: number; size: number; added: number; removed: number }[] = [];
    for (const { at, initial, added, removed } of changes.iterate({ store, to }) as Iterable<Change>) {
      size += initial + added - removed;
      if (at < from) points[0] = { at: from, size, added: 0, removed: 0 };
      else points.push({ at, size, added, removed });
    }
    return {
      from, to, firstReading: first.get({ store }) as number | null,
      intervals: [...intervals.values()].sort((a, b) => a.at - b.at),
      ranking, library: { since, points },
    };
  }
}
