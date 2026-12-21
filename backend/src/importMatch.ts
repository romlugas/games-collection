/**
 * Photo import (ADR-15), pure parts: title similarity and the RAWG matching step.
 * Nothing here logs, stores or returns the photo; it only sees detected text.
 */
import type { MetadataProvider, MetadataSearchResult } from './rawg.js';

/** These gates affect photo suggestions only. IGDB uses titleSimilarity directly. */
export const PRESELECT_THRESHOLD = 0.8;
const MIN_OCR_CONFIDENCE = 0.75;
const MIN_MARGIN = 0.08;
export const MAX_CANDIDATES = 120;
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
  originalText?: string;
  visualMatch?: boolean;
  confidence: number;
  platformHint: string | null;
}

export interface ImportRow {
  id: number;
  detectedText: string;
  originalText?: string;
  visualMatch?: boolean;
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

// RAWG uses long platform names, while the OCR container returns the collection labels.
const PLATFORM_ALIASES = new Map(Object.entries({
  playstation: 'ps1', 'nintendo switch': 'switch', 'nintendo switch 2': 'switch 2',
  'xbox series s x': 'xbox series x s', 'sega master system': 'master system',
  genesis: 'mega drive', 'sega cd': 'mega cd', 'sega 32x': '32x', 'sega saturn': 'saturn',
}));

function platformKey(platform: string): string {
  const key = normalizeTitle(platform).replace(/^playstation ([1-5])$/, 'ps$1');
  return PLATFORM_ALIASES.get(key) ?? key;
}

const ROMAN = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx'.split(' ');

function photoTitle(text: string) {
  const normalized = normalizeTitle(text);
  const words = normalized
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(?<=[a-z]{3})([ivx]{2,})\b/g, ' $1')
    .split(' ');
  const title = words.map((word) => {
    const roman = ROMAN.indexOf(word);
    return roman < 0 ? word : String(roman + 1);
  }).join(' ');
  return { title, compact: title.replaceAll(' ', ''), numbers: (title.match(/\d+/g) ?? []).join('/') };
}

function rankMatches(row: ImportRow, found: MetadataSearchResult[]): void {
  const detected = photoTitle(row.detectedText);
  const platform = row.platformHint && platformKey(row.platformHint);
  const ranked = found.map((game) => {
    const target = photoTitle(game.title);
    const compact = ratio(detected.compact, target.compact);
    const similarity = Math.max(titleSimilarity(detected.title, target.title), compact >= 0.8 ? compact : 0);
    const incompatible = detected.numbers !== target.numbers;
    const support = !platform || game.platforms.length === 0 ? 0
      : game.platforms.some((p) => platformKey(p) === platform) ? 1 : -1;
    // Platform hints are fallible. Keep mismatches available for manual review.
    const score = similarity + 0.08 * support - (incompatible ? 0.35 : 0);
    return { game, score, similarity, incompatible, support };
  });
  ranked.sort((a, b) => b.score - a.score); // retain RAWG order for ties
  row.matches = ranked.slice(0, MATCHES_PER_ROW).map((m) => m.game);
  const [best, next] = ranked;
  // Neither a visual guess nor a catalogue expansion is confirmed by an exact RAWG hit.
  const changed = row.originalText && photoTitle(row.originalText).compact !== detected.compact;
  row.preselected = !row.visualMatch && !changed && !!best && !best.incompatible && best.support >= 0 &&
    best.similarity >= PRESELECT_THRESHOLD && row.confidence >= MIN_OCR_CONFIDENCE &&
    (!next || best.score - next.score >= MIN_MARGIN);
}

function photoQuery(text: string): string {
  return text.replace(/([a-z]{2,})(\d+)\b/gi, '$1 $2').slice(0, 200);
}

/** Repeated copies share a row only for an identical reading or a confident ID on the same platform. */
function distinctMatches(rows: ImportRow[]): ImportRow[] {
  const best = new Map<string, ImportRow>();
  const identified = new Set<number>();
  for (const row of rows) {
    const platform = platformKey(row.platformHint ?? '');
    if (row.preselected && platform) identified.add(row.matches[0].rawgId);
    const identity = row.preselected && platform
      ? 'rawg/' + row.matches[0].rawgId : 'text/' + normalizeTitle(row.detectedText).replaceAll(' ', '');
    const key = platform + '/' + identity;
    if (row.confidence > (best.get(key)?.confidence ?? -1)) best.set(key, row);
  }
  return Array.from(best.values(), (row, index) => {
    // An unlabelled copy could be on another console. Leave it available for manual review.
    if (row.preselected && !row.platformHint) {
      const { rawgId } = row.matches[0];
      if (identified.has(rawgId)) row.preselected = false;
      identified.add(rawgId);
    }
    return { ...row, id: index + 1 };
  });
}

/**
 * One RAWG search per distinct query, `concurrency` at a time, top 3 results kept. When the budget runs out,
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
    ...(c.originalText ? { originalText: c.originalText } : {}),
    ...(c.visualMatch ? { visualMatch: true } : {}),
    confidence: c.confidence,
    platformHint: c.platformHint,
    preselected: false,
    matches: [],
  }));
  if (!metadata || rows.length === 0) return distinctMatches(rows);

  const deadline = Date.now() + (opts.budgetMs ?? RAWG_BUDGET_MS);
  const timer = new AbortController();
  const budgetTimer = setTimeout(() => timer.abort(), Math.max(0, deadline - Date.now()));
  budgetTimer.unref?.();
  const expired = new Promise<'expired'>((resolve) => timer.signal.addEventListener('abort', () => resolve('expired')));
  const searches = new Map<string, Promise<MetadataSearchResult[]>>();
  let next = 0;

  const worker = async (): Promise<void> => {
    while (next < rows.length && !timer.signal.aborted && !opts.signal?.aborted) {
      const row = rows[next++];
      const query = photoQuery(row.detectedText);
      try {
        const search = searches.get(query) ?? metadata.search(query);
        searches.set(query, search);
        const found = await Promise.race([search, expired]);
        if (found === 'expired') return;
        rankMatches(row, found);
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
  return distinctMatches(rows);
}
