/**
 * Photo import (ADR-15), pure parts: title similarity and the RAWG matching step.
 * Nothing here logs, stores or returns the photo; it only sees detected text.
 */
import type { MetadataProvider, MetadataSearchResult } from './rawg.js';

/** A row is preselected only at or above this similarity (ADR-15: start at 0.6). */
export const PRESELECT_THRESHOLD = 0.6;
export const MAX_CANDIDATES = 60;
export const RAWG_CONCURRENCY = 3;
export const RAWG_BUDGET_MS = 45_000;
export const MATCHES_PER_ROW = 3;

/** Lowercase, no accents, "&" as "and", letters and digits only, single spaces. */
export function normalizeTitle(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const ratio = (a: string, b: string): number => {
  const len = Math.max(a.length, b.length);
  return len === 0 ? 0 : 1 - levenshtein(a, b) / len;
};

const stripArticle = (s: string): string => s.replace(/^(the|a|an) /, '');

/**
 * Normalised similarity in [0, 1] between a detected text and a RAWG title: character-level edit ratio
 * (tolerates OCR typos and a dropped leading article). Without a shared whole word, only a close match
 * counts (>= 0.8, a typo or two); otherwise "Bloodborne" would pass for "Blood Bowl" (0.7).
 */
export function titleSimilarity(detected: string, title: string): number {
  const a = normalizeTitle(detected);
  const b = normalizeTitle(title);
  if (!a || !b) return 0;
  const r = Math.max(ratio(a, b), ratio(stripArticle(a), stripArticle(b)));
  const words = new Set(a.split(' '));
  const shared = b.split(' ').some((w) => words.has(w));
  return shared || r >= 0.8 ? r : r * 0.5;
}

export interface OcrCandidate {
  text: string;
  confidence: number;
  platformHint: string | null;
}

export interface ImportRow {
  id: number;
  detectedText: string;
  confidence: number;
  platformHint: string | null;
  preselected: boolean;
  matches: MetadataSearchResult[];
}

export interface MatchOptions {
  budgetMs?: number;
  concurrency?: number;
  /** Stops starting new searches (client went away). */
  signal?: AbortSignal;
}

/**
 * One RAWG search per candidate, `concurrency` at a time, top 3 results kept. When the budget runs out,
 * unsearched candidates get empty `matches`. A failing search also gives empty `matches`: one bad lookup
 * must not lose the whole photo.
 */
export async function matchCandidates(
  candidates: OcrCandidate[],
  metadata: MetadataProvider | undefined,
  opts: MatchOptions = {},
): Promise<ImportRow[]> {
  const rows: ImportRow[] = candidates.slice(0, MAX_CANDIDATES).map((c, i) => ({
    id: i + 1,
    detectedText: c.text,
    confidence: c.confidence,
    platformHint: c.platformHint,
    preselected: false,
    matches: [],
  }));
  if (!metadata || rows.length === 0) return rows;

  const deadline = Date.now() + (opts.budgetMs ?? RAWG_BUDGET_MS);
  const timer = new AbortController();
  const budgetTimer = setTimeout(() => timer.abort(), Math.max(0, deadline - Date.now()));
  budgetTimer.unref?.();
  const expired = new Promise<'expired'>((resolve) => timer.signal.addEventListener('abort', () => resolve('expired')));
  let next = 0;

  const worker = async (): Promise<void> => {
    while (next < rows.length && !timer.signal.aborted && !opts.signal?.aborted) {
      const row = rows[next++];
      const query = row.detectedText.slice(0, 200);
      try {
        const found = await Promise.race([metadata.search(query), expired]);
        if (found === 'expired') return;
        row.matches = found.slice(0, MATCHES_PER_ROW);
        row.preselected =
          row.matches.length > 0 && titleSimilarity(row.detectedText, row.matches[0].title) >= PRESELECT_THRESHOLD;
      } catch {
        // Row stays without matches; the user can type the title.
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: opts.concurrency ?? RAWG_CONCURRENCY }, worker));
  } finally {
    clearTimeout(budgetTimer);
    timer.abort(); // releases searches still pending after the budget
  }
  return rows;
}
