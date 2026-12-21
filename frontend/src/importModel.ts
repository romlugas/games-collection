// ADR-15: client-side logic of "Add from photo". The server only suggests; every rule here decides what the
// user sees ticked or filled in, and nothing is added without the user's confirmation.
import { isListedPlatform, PLATFORMS } from './platformList';
import { shortPlatform } from './platformNames';
import type { Game, GameInput, ImportCandidate, ImportMatch, Ownership, Progress } from './types';

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_ROWS = 120;

/** Value of the title <select> when the user types the title instead of picking a match. */
export const TYPED = 'type';

export function formatMiB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export type PhotoCheck = { ok: true } | { ok: false; kind: 'size' | 'type'; message: string; detail: string };

/** Checked in the browser before upload, so the 413 and 415 answers are rare. An empty type is left to the server. */
export function checkPhoto(file: { size: number; type: string }): PhotoCheck {
  if (file.size > MAX_PHOTO_BYTES) {
    return {
      ok: false,
      kind: 'size',
      message: `This photo is too big (${formatMiB(file.size)})`,
      detail: 'The limit is 15 MiB. Crop it, or take it again at a lower resolution.',
    };
  }
  if (file.type && !(PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return {
      ok: false,
      kind: 'type',
      message: 'This file is not a supported image',
      detail: 'Use a JPEG, PNG or WebP photo. Phone photos (HEIC) are converted by the picker.',
    };
  }
  return { ok: true };
}

/** platformHint (a RAWG-style or short name) → a value of the ADR-12 list, or '' when it is not on the list. */
export function platformFromHint(hint: string | null): string {
  if (!hint) return '';
  const short = shortPlatform(hint.trim());
  if (isListedPlatform(short)) return short;
  const lower = short.toLowerCase();
  return PLATFORMS.find((p) => p.toLowerCase() === lower) ?? '';
}

export interface ImportRow {
  id: number;
  detectedText: string;
  originalText?: string;
  visualMatch?: boolean;
  matches: ImportMatch[];
  /** Index into `matches`, or TYPED. */
  pick: number | typeof TYPED;
  typedTitle: string;
  platform: string;
  /** The platform came from the spine (shown as "Read on the spine" until the user changes it). */
  fromHint: boolean;
  status: Ownership;
  progress: Progress | null;
  checked: boolean;
  /** The server did not call this row a confident match (shown as "Unsure match"). */
  unsure: boolean;
  /** The user chose this match with "Search something else" (shown as "Picked by you"). */
  picked: boolean;
}

export function rowMatch(row: ImportRow): ImportMatch | null {
  return row.pick === TYPED ? null : (row.matches[row.pick] ?? null);
}

/** The title that would be saved. */
export function rowTitle(row: ImportRow): string {
  const m = rowMatch(row);
  return (m ? m.title : row.typedTitle).trim();
}

/** Same RAWG game on the same platform already in the collection. Typed titles have no rawgId, so never match. */
export function isDuplicate(row: ImportRow, games: readonly Pick<Game, 'rawgId' | 'platform'>[]): boolean {
  const m = rowMatch(row);
  if (!m || !row.platform) return false;
  return games.some((g) => g.rawgId === m.rawgId && g.platform === row.platform);
}

/**
 * Initial state of a row. It starts ticked only if the server preselected it and it is not already in the collection.
 * The platform starts as the spine's hint when that is on the ADR-12 list, else empty.
 */
export function initialRow(c: ImportCandidate, games: readonly Pick<Game, 'rawgId' | 'platform'>[]): ImportRow {
  const platform = platformFromHint(c.platformHint);
  const row: ImportRow = {
    id: c.id,
    detectedText: c.detectedText,
    originalText: c.originalText,
    visualMatch: c.visualMatch,
    matches: c.matches.slice(0, 3),
    pick: c.matches.length > 0 ? 0 : TYPED,
    typedTitle: (c.originalText || c.visualMatch) && !c.matches.length ? c.detectedText : '',
    platform,
    fromHint: platform !== '',
    status: 'owned',
    progress: null,
    checked: false,
    unsure: c.matches.length > 0 && !c.preselected,
    picked: false,
  };
  row.checked = c.preselected && c.matches.length > 0 && !isDuplicate(row, games);
  return row;
}

export function initialRows(candidates: readonly ImportCandidate[], games: readonly Pick<Game, 'rawgId' | 'platform'>[]): ImportRow[] {
  return candidates.slice(0, MAX_ROWS).map((c) => initialRow(c, games));
}

export function setAllChecked(rows: ImportRow[], checked: boolean): ImportRow[] {
  return rows.map((r) => (r.checked === checked ? r : { ...r, checked }));
}

/** "Apply to all" overwrites the platform of every row, ticked or not. Later per-row changes are kept. */
export function applyPlatformToAll(rows: ImportRow[], platform: string): ImportRow[] {
  if (!platform) return rows;
  return rows.map((r) => ({ ...r, platform, fromHint: false }));
}

export type RowProblem = 'title' | 'platform';

/** What stops a ticked row from being submitted. */
export function rowProblems(row: ImportRow): RowProblem[] {
  const out: RowProblem[] = [];
  if (!rowTitle(row)) out.push('title');
  if (!row.platform) out.push('platform');
  return out;
}

export function checkedRows(rows: readonly ImportRow[]): ImportRow[] {
  return rows.filter((r) => r.checked);
}

/** First ticked row that cannot be submitted, or null. */
export function firstInvalid(rows: readonly ImportRow[]): ImportRow | null {
  return checkedRows(rows).find((r) => rowProblems(r).length > 0) ?? null;
}

/** Body of POST /api/games: rawgId only when a match is chosen (a typed title is a manual entry). */
export function toGameInput(row: ImportRow): GameInput {
  const m = rowMatch(row);
  const input: GameInput = { title: rowTitle(row), platform: row.platform, status: row.status };
  if (row.status === 'owned' && row.progress) input.progress = row.progress;
  if (m) input.rawgId = m.rawgId;
  return input;
}

export type AddState = 'waiting' | 'adding' | 'added' | 'failed' | 'stopped';

export function summarise(states: readonly AddState[]): { added: number; failed: number; stopped: number } {
  return {
    added: states.filter((s) => s === 'added').length,
    failed: states.filter((s) => s === 'failed').length,
    stopped: states.filter((s) => s === 'stopped').length,
  };
}

/** m:ss for the elapsed timer and the 429 countdown. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Most matches kept in a row's title list after picks (3 from the server plus the picks). */
export const MAX_MATCHES = 6;

/**
 * ADR-17: "Search something else" applies at once. The pick becomes the first option of the title list (earlier
 * matches stay), the row is ticked and tagged "Picked by you". Platform and status are kept.
 */
export function applyPick(row: ImportRow, pick: ImportMatch): ImportRow {
  const matches = [pick, ...row.matches.filter((m) => m.rawgId !== pick.rawgId)].slice(0, MAX_MATCHES);
  return { ...row, matches, pick: 0, checked: true, unsure: false, picked: true };
}
