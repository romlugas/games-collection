import type { Console, ConsoleInput, ConsoleModel, ModelSuggestion } from './types';

/** One row of the "Match models" review (ADR-20, section 6). Nothing is written before Apply. */
export interface MatchRow {
  consoleId: number;
  platform: string;
  /** Edition as typed now. */
  before: string | null;
  /** Edition without the matched words, as the server worked it out. */
  after: string | null;
  reason: ModelSuggestion['reason'];
  /** Models the board can pick from (several when the match is ambiguous). */
  candidates: string[];
  /** The suggested model, or the one the board picked on an ambiguous row. */
  model: string | null;
  ticked: boolean;
  /** "Keep my text as is": set the model, leave the edition untouched. */
  keepText: boolean;
  /** The model was picked by hand on an ambiguous row. */
  picked: boolean;
}

/** Rows for the suggestions whose console still exists and still has no model. Sure rows start ticked, rows to check do not. */
export function buildRows(suggestions: ModelSuggestion[], consoles: Console[]): MatchRow[] {
  const byId = new Map(consoles.map((c) => [c.id, c]));
  return suggestions.flatMap((s) => {
    const c = byId.get(s.consoleId);
    if (!c || c.model !== null) return [];
    return [{
      consoleId: s.consoleId,
      platform: c.platform,
      before: c.edition,
      after: s.editionAfter,
      reason: s.reason,
      candidates: s.candidates,
      model: s.model,
      ticked: s.reason !== 'ambiguous' && s.model !== null,
      keepText: false,
      picked: false,
    }];
  });
}

/** A row can only be written once it has a model. */
export const needsPick = (r: MatchRow) => r.model === null;

export const toggleRow = (r: MatchRow, ticked: boolean): MatchRow => (needsPick(r) ? r : { ...r, ticked });
/** Choosing a model on an ambiguous row ticks it: the board has decided. */
export const pickModel = (r: MatchRow, model: string): MatchRow => ({ ...r, model, picked: true, ticked: true });
export const setKeepText = (r: MatchRow, keepText: boolean): MatchRow => ({ ...r, keepText });

/** The edition the row will store: unchanged with "Keep my text", else the server's cleaned text. */
export const editionAfter = (r: MatchRow): string | null => (r.keepText ? r.before : r.after);

/** `PATCH /api/consoles/:id` body of a ticked row; the edition is only sent when it changes. */
export function patchFor(r: MatchRow): ConsoleInput {
  const next = editionAfter(r);
  return next === r.before ? { model: r.model } : { model: r.model, edition: next };
}

export const tickedRows = (rows: MatchRow[]) => rows.filter((r) => r.ticked && r.model !== null);

export type MatchFilter = 'all' | 'sure' | 'check';
/** "Sure" is every row that was not ambiguous; "To check" the rows the board must look at. */
export const isCheck = (r: MatchRow) => r.reason === 'ambiguous';
export function filterRows(rows: MatchRow[], f: MatchFilter): MatchRow[] {
  return f === 'all' ? rows : rows.filter((r) => (f === 'check' ? isCheck(r) : !isCheck(r)));
}

export interface Piece {
  text: string;
  hit: boolean;
}

const WORD = /([\p{L}\p{N}]+)/u;

/**
 * Splits the typed edition into pieces and flags the words that the match removed (shown highlighted):
 * words of `before` that are not left in `after`. Nothing is flagged when the text is kept.
 */
export function highlight(before: string, after: string | null): Piece[] {
  const left = new Map<string, number>();
  for (const w of (after ?? '').toLowerCase().split(WORD)) if (/[\p{L}\p{N}]/u.test(w)) left.set(w, (left.get(w) ?? 0) + 1);
  const raw: Piece[] = [];
  for (const part of before.split(WORD)) {
    if (!part) continue;
    const isWord = /[\p{L}\p{N}]/u.test(part);
    const key = part.toLowerCase();
    const remaining = left.get(key) ?? 0;
    if (isWord && remaining > 0) left.set(key, remaining - 1);
    raw.push({ text: part, hit: isWord && remaining === 0 });
  }
  // A separator between two flagged words belongs to them ("Super Slim"); then neighbours of the same kind merge.
  const out: Piece[] = [];
  raw.forEach((p, i) => {
    const between = !p.hit && !/[\p{L}\p{N}]/u.test(p.text) && raw[i - 1]?.hit && raw[i + 1]?.hit;
    const hit = p.hit || !!between;
    const last = out[out.length - 1];
    if (last && last.hit === hit) last.text += p.text;
    else out.push({ text: p.text, hit });
  });
  return out;
}

/** Pill text of a model on the "After" side: the label minus the platform it starts with. */
export function pillLabel(m: ConsoleModel | undefined, platform: string): string {
  if (!m) return '';
  const l = m.label;
  return l.toLowerCase().startsWith(`${platform.toLowerCase()} `) ? l.slice(platform.length + 1) : l;
}
