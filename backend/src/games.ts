import { stillActive } from './context.js';
import type { DB } from './db.js';

export const STATUSES = ['owned', 'wishlist'] as const;
export type Status = (typeof STATUSES)[number];

export const PROGRESS = [
  'unplayed', 'backlog', 'playing', 'on-hold', 'completed', 'completed-100', 'dropped', 'replaying',
] as const;
export type Progress = (typeof PROGRESS)[number];
export type ProgressFilter = Progress | 'unset';

export const SORT_FIELDS = [
  'title',
  'platform',
  'status',
  'progress',
  'rating',
  'releaseDate',
  'createdAt',
  'updatedAt',
] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const COVER_SOURCES = ['rawg', 'upload', 'igdb'] as const;
export type CoverSource = (typeof COVER_SOURCES)[number];

/** A cover the user picked (upload, ADR-3; IGDB, ADR-19): RAWG never replaces or removes it. */
export function isPickedCover(source: CoverSource | null): boolean {
  return source === 'upload' || source === 'igdb';
}

interface PersonalFields {
  copyDetails: {
    format?: string; edition?: string; condition?: string; completeness?: string; region?: string;
    acquired?: string; paid?: number; value?: number; source?: string; location?: string;
    priority?: string; target?: number; shop?: string;
  };
  playthrough: {
    minutes?: number; started?: string; finished?: string; lastPlayed?: string; percent?: number; completions?: number;
  };
  favorite: boolean;
  photos: Partial<Record<'front' | 'back' | 'contents', string>>;
  backdropUrl: string | null;
}

export interface Game extends PersonalFields {
  id: number;
  title: string;
  platform: string;
  status: Status;
  progress: Progress | null;
  rating: number | null;
  notes: string | null;
  coverUrl: string | null;
  coverSource: CoverSource | null;
  rawgId: number | null;
  releaseDate: string | null;
  genres: string[];
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fields that can be written through create/update. */
export interface GameFields extends PersonalFields {
  title: string;
  platform: string;
  status: Status;
  progress: Progress | null;
  rating: number | null;
  notes: string | null;
  coverUrl: string | null;
  coverSource: CoverSource | null;
  rawgId: number | null;
  releaseDate: string | null;
  genres: string[];
  description: string | null;
}

export interface ListQuery {
  q?: string;
  platform?: string;
  statuses?: Status[];
  progress?: ProgressFilter[];
  genres?: string[];
  minRating?: number;
  sort?: SortField;
  order?: 'asc' | 'desc';
}

interface Row {
  copy_details: string | null;
  playthrough: string | null;
  favorite: number;
  photos: string | null;
  backdrop_url: string | null;
  id: number;
  title: string;
  platform: string;
  status: Status;
  progress: Progress | null;
  rating: number | null;
  notes: string | null;
  cover_url: string | null;
  cover_source: CoverSource | null;
  rawg_id: number | null;
  release_date: string | null;
  genres: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS: Record<keyof GameFields, string> = {
  copyDetails: 'copy_details',
  playthrough: 'playthrough',
  favorite: 'favorite',
  photos: 'photos',
  backdropUrl: 'backdrop_url',
  title: 'title',
  platform: 'platform',
  status: 'status',
  progress: 'progress',
  rating: 'rating',
  notes: 'notes',
  coverUrl: 'cover_url',
  coverSource: 'cover_source',
  rawgId: 'rawg_id',
  releaseDate: 'release_date',
  genres: 'genres',
  description: 'description',
};

const SORT_COLUMNS: Record<SortField, string> = {
  title: 'title COLLATE NOCASE',
  platform: 'platform COLLATE NOCASE',
  status: 'status',
  progress: 'progress',
  rating: 'rating',
  releaseDate: 'release_date',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

function toGame(row: Row): Game {
  let genres: string[] = [];
  try {
    const parsed = JSON.parse(row.genres);
    if (Array.isArray(parsed)) genres = parsed.filter((g): g is string => typeof g === 'string');
  } catch {
    // keep empty
  }
  return {
    id: row.id,
    copyDetails: JSON.parse(row.copy_details ?? '{}'),
    playthrough: JSON.parse(row.playthrough ?? '{}'),
    favorite: !!row.favorite,
    photos: JSON.parse(row.photos ?? '{}'),
    backdropUrl: row.backdrop_url,
    title: row.title,
    platform: row.platform,
    status: row.status,
    progress: row.progress,
    rating: row.rating,
    notes: row.notes,
    coverUrl: row.cover_url,
    coverSource: row.cover_url ? row.cover_source : null,
    rawgId: row.rawg_id,
    releaseDate: row.release_date,
    genres,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbValue(key: keyof GameFields, value: unknown): unknown {
  if (key === 'favorite') return value ? 1 : 0;
  if (key === 'copyDetails' || key === 'playthrough' || key === 'photos') return JSON.stringify(value ?? {});
  if (key === 'genres') return JSON.stringify(value ?? []);
  return value ?? null;
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export class GameRepository {
  constructor(
    private readonly db: DB,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  list(query: ListQuery = {}): { items: Game[]; total: number } {
    const where: string[] = [];
    const params: unknown[] = [];

    if (query.q) {
      // LIKE is case-insensitive for ASCII in SQLite; lower() both sides for safety.
      const pattern = `%${escapeLike(query.q.toLowerCase())}%`;
      where.push(`(lower(title) LIKE ? ESCAPE '\\' OR lower(coalesce(notes, '')) LIKE ? ESCAPE '\\')`);
      params.push(pattern, pattern);
    }
    if (query.platform) {
      where.push('platform = ?');
      params.push(query.platform);
    }
    if (query.statuses && query.statuses.length > 0) {
      where.push(`status IN (${query.statuses.map(() => '?').join(', ')})`);
      params.push(...query.statuses);
    }
    if (query.progress?.length) {
      where.push("status = 'owned'");
      where.push(`coalesce(progress, 'unset') IN (${query.progress.map(() => '?').join(', ')})`);
      params.push(...query.progress);
    }
    if (query.genres && query.genres.length > 0) {
      where.push(
        `EXISTS (SELECT 1 FROM json_each(games.genres) WHERE lower(json_each.value) IN (${query.genres.map(() => '?').join(', ')}))`,
      );
      params.push(...query.genres.map((g) => g.toLowerCase()));
    }
    if (query.minRating !== undefined) {
      where.push('rating >= ?');
      params.push(query.minRating);
    }

    const sort = SORT_COLUMNS[query.sort ?? 'title'];
    const order = query.order === 'desc' ? 'DESC' : 'ASC';
    // NULLs always last regardless of direction; ties broken by title, then id.
    const sortExpr = sort.split(' ')[0];
    const sql =
      `SELECT * FROM my_games games` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY (${sortExpr} IS NULL) ASC, ${sort} ${order}, title COLLATE NOCASE ASC, id ASC`;

    const items = (this.db.prepare(sql).all(...params) as Row[]).map(toGame);
    return { items, total: items.length };
  }

  get(id: number): Game | undefined {
    const row = this.db.prepare('SELECT * FROM my_games WHERE id = ?').get(id) as Row | undefined;
    return row ? toGame(row) : undefined;
  }

  create(fields: Partial<GameFields> & Pick<GameFields, 'title' | 'platform' | 'status'>): Game {
    stillActive();
    const ts = this.now();
    const keys = Object.keys(COLUMNS) as (keyof GameFields)[];
    const cols = keys.map((k) => COLUMNS[k]);
    const values = keys.map((k) => toDbValue(k, fields[k]));
    const info = this.db
      .prepare(
        `INSERT INTO games (collection_id, ${cols.join(', ')}, created_at, updated_at)
         VALUES (atlas_collection(), ${cols.map(() => '?').join(', ')}, ?, ?)`,
      )
      .run(...values, ts, ts);
    return this.get(Number(info.lastInsertRowid))!;
  }

  update(id: number, fields: Partial<GameFields>): Game | undefined {
    stillActive();
    const keys = (Object.keys(fields) as (keyof GameFields)[]).filter(
      (k) => k in COLUMNS && fields[k] !== undefined,
    );
    if (!this.get(id)) return undefined;
    if (keys.length === 0) return this.get(id);
    const sets = keys.map((k) => `${COLUMNS[k]} = ?`);
    const values = keys.map((k) => toDbValue(k, fields[k]));
    this.db
      .prepare(`UPDATE games SET ${sets.join(', ')}, updated_at = ? WHERE collection_id=atlas_collection() AND id = ?`)
      .run(...values, this.now(), id);
    return this.get(id);
  }

  delete(id: number): boolean {
    stillActive();
    return this.db.prepare('DELETE FROM games WHERE collection_id=atlas_collection() AND id = ?').run(id).changes > 0;
  }

  platforms(): string[] {
    return (
      this.db
        .prepare('SELECT DISTINCT platform FROM my_games ORDER BY platform COLLATE NOCASE')
        .all() as { platform: string }[]
    ).map((r) => r.platform);
  }
}
