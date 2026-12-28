import { stillActive } from './context.js';
import { getModel, suggestModel } from './consoleModels.js';
import type { DB } from './db.js';

export const CONSOLE_STATUSES = ['owned', 'wishlist'] as const;
export type ConsoleStatus = (typeof CONSOLE_STATUSES)[number];

export const CONDITIONS = ['new', 'like-new', 'good', 'worn', 'faulty'] as const;
export type Condition = (typeof CONDITIONS)[number];

export interface Accessory {
  name: string;
  quantity: number;
}

export interface Console {
  id: number;
  platform: string;
  edition: string | null;
  /** Key into the model catalogue (ADR-20), or null. */
  model: string | null;
  /** Catalogue label of `model`; null without a model. */
  modelLabel: string | null;
  status: ConsoleStatus;
  condition: Condition | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  estimatedValue: number | null;
  serialNumber: string | null;
  notes: string | null;
  accessories: Accessory[];
  /** Platform logo stored under /covers/ (ADR-19). Not writable through create/update. */
  imageUrl: string | null;
  imageSource: 'igdb' | null;
  photoUrl: string | null;
  /** Display hint only. The edition and the stored model stay untouched. */
  photoModel: string | null;
  gameCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Fields that can be written through create/update. */
export interface ConsoleFields {
  platform: string;
  edition: string | null;
  model: string | null;
  status: ConsoleStatus;
  condition: Condition | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  estimatedValue: number | null;
  serialNumber: string | null;
  notes: string | null;
  accessories: Accessory[];
}

interface Row {
  id: number;
  platform: string;
  edition: string | null;
  model: string | null;
  status: ConsoleStatus;
  condition: Condition | null;
  purchase_date: string | null;
  purchase_price: number | null;
  estimated_value: number | null;
  serial_number: string | null;
  notes: string | null;
  accessories: string;
  image_url: string | null;
  image_source: 'igdb' | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
  game_count: number;
}

const COLUMNS: Record<keyof ConsoleFields, string> = {
  platform: 'platform',
  edition: 'edition',
  model: 'model',
  status: 'status',
  condition: 'condition',
  purchaseDate: 'purchase_date',
  purchasePrice: 'purchase_price',
  estimatedValue: 'estimated_value',
  serialNumber: 'serial_number',
  notes: 'notes',
  accessories: 'accessories',
};

/** One query: games with exactly the same platform in the Collection (not wishlist), ADR-16. */
const SELECT = `
  SELECT c.*, COUNT(g.id) AS game_count
  FROM my_consoles c
  LEFT JOIN my_games g ON g.platform = c.platform AND g.status = 'owned'
`;

function toConsole(row: Row): Console {
  let accessories: Accessory[] = [];
  try {
    const parsed = JSON.parse(row.accessories);
    if (Array.isArray(parsed)) accessories = parsed as Accessory[];
  } catch {
    // keep empty
  }
  return {
    id: row.id,
    platform: row.platform,
    edition: row.edition,
    model: row.model,
    modelLabel: getModel(row.model)?.label ?? null,
    status: row.status,
    condition: row.condition,
    purchaseDate: row.purchase_date,
    purchasePrice: row.purchase_price,
    estimatedValue: row.estimated_value,
    serialNumber: row.serial_number,
    notes: row.notes,
    accessories,
    imageUrl: row.image_url,
    imageSource: row.image_url ? row.image_source : null,
    photoUrl: row.photo_url,
    photoModel: row.model ?? (row.edition ? suggestModel(row)?.model ?? null : null),
    gameCount: row.game_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbValue(key: keyof ConsoleFields, value: unknown): unknown {
  if (key === 'accessories') return JSON.stringify(value ?? []);
  return value ?? null;
}

export class ConsoleRepository {
  constructor(private readonly db: DB) {}

  list(filter: { status?: ConsoleStatus; platform?: string } = {}): { items: Console[]; total: number } {
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter.status) {
      where.push('c.status = ?');
      params.push(filter.status);
    }
    if (filter.platform) {
      where.push('c.platform = ?');
      params.push(filter.platform);
    }
    const sql =
      SELECT +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ' GROUP BY c.id ORDER BY c.platform COLLATE NOCASE, c.edition COLLATE NOCASE, c.id';
    const items = (this.db.prepare(sql).all(...params) as Row[]).map(toConsole);
    return { items, total: items.length };
  }

  get(id: number): Console | undefined {
    const row = this.db.prepare(`${SELECT} WHERE c.id = ? GROUP BY c.id`).get(id) as Row | undefined;
    return row ? toConsole(row) : undefined;
  }

  create(fields: Partial<ConsoleFields> & Pick<ConsoleFields, 'platform' | 'status'>): Console {
    stillActive();
    const now = new Date().toISOString();
    const keys = (Object.keys(COLUMNS) as (keyof ConsoleFields)[]).filter((k) => fields[k] !== undefined);
    const cols = [...keys.map((k) => COLUMNS[k]), 'created_at', 'updated_at'];
    const values = [...keys.map((k) => toDbValue(k, fields[k])), now, now];
    const info = this.db
      .prepare(`INSERT INTO consoles (collection_id, ${cols.join(', ')}) VALUES (atlas_collection(), ${cols.map(() => '?').join(', ')})`)
      .run(...values);
    return this.get(Number(info.lastInsertRowid))!;
  }

  update(id: number, fields: Partial<ConsoleFields>): Console | undefined {
    stillActive();
    const keys = (Object.keys(COLUMNS) as (keyof ConsoleFields)[]).filter((k) => fields[k] !== undefined);
    const sets = [...keys.map((k) => `${COLUMNS[k]} = ?`), 'updated_at = ?'];
    const values = [...keys.map((k) => toDbValue(k, fields[k])), new Date().toISOString(), id];
    const info = this.db.prepare(`UPDATE consoles SET ${sets.join(', ')} WHERE collection_id=atlas_collection() AND id = ?`).run(...values);
    return info.changes ? this.get(id) : undefined;
  }

  /** Sets the IGDB logo, or clears it with null. */
  setImage(id: number, imageUrl: string | null): Console | undefined {
    stillActive();
    const info = this.db
      .prepare('UPDATE consoles SET image_url = ?, image_source = ?, updated_at = ? WHERE collection_id=atlas_collection() AND id = ?')
      .run(imageUrl, imageUrl === null ? null : 'igdb', new Date().toISOString(), id);
    return info.changes ? this.get(id) : undefined;
  }

  setPhoto(id: number, url: string | null): Console | undefined {
    stillActive();
    const info = this.db.prepare('UPDATE consoles SET photo_url = ?, updated_at = ? WHERE collection_id=atlas_collection() AND id = ?')
      .run(url, new Date().toISOString(), id);
    return info.changes ? this.get(id) : undefined;
  }

  delete(id: number): boolean {
    stillActive();
    return this.db.prepare('DELETE FROM consoles WHERE collection_id=atlas_collection() AND id = ?').run(id).changes > 0;
  }
}
