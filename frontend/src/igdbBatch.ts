// ADR-19 "Batch fill": driven by the browser, one item at a time, nothing kept on the server.
// Pure model (what is listed, what is ticked, the counts) plus the two small queues for Find and Save.
import { ApiError } from './api';
import { consoleName } from './consoleModel';
import { coverDetail, hasIgdbPlatform, logoDetail } from './igdbModel';
import type { Console, Game, IgdbGameResult, IgdbLogoResult, IgdbSuggestion } from './types';

export const CONCURRENCY = 2;

export type BatchItem = { key: string; name: string } & ({ kind: 'game'; game: Game } | { kind: 'console'; console: Console });

export interface Candidate {
  imageId: string;
  previewUrl: string;
  title: string;
  detail: string;
}

export const coverCandidate = (r: IgdbGameResult): Candidate => ({ imageId: r.imageId, previewUrl: r.previewUrl, title: r.title, detail: coverDetail(r) });
export const logoCandidate = (r: IgdbLogoResult): Candidate => ({ imageId: r.imageId, previewUrl: r.previewUrl, title: r.name, detail: logoDetail(r) });

/** Items without any image. A game with a cover of any source (uploads included) is never listed. */
export function missingImages(games: readonly Game[], consoles: readonly Console[]) {
  return {
    games: games
      .filter((g) => !g.coverUrl)
      .sort((a, b) => a.title.localeCompare(b.title) || a.id - b.id)
      .map((g): BatchItem => ({ key: `g${g.id}`, name: g.title, kind: 'game', game: g })),
    consoles: consoles
      .filter((c) => !c.imageUrl)
      .sort((a, b) => consoleName(a).localeCompare(consoleName(b)) || a.id - b.id)
      .map((c): BatchItem => ({ key: `c${c.id}`, name: consoleName(c), kind: 'console', console: c })),
  };
}

export type Found = 'sure' | 'check' | 'none' | 'fail';

export interface Row {
  item: BatchItem;
  /** What the search found. It does not change when the user picks something. */
  found: Found;
  candidates: Candidate[];
  /** The image Save would store; null when nothing is chosen. */
  choice: Candidate | null;
  pickedByUser: boolean;
  ticked: boolean;
}

/** Sure matches are ticked; anything uncertain waits for the user to pick. */
export function rowFor(item: BatchItem, found: { candidates: Candidate[]; confident: boolean }): Row {
  const candidates = found.candidates.slice(0, 3);
  const base = { item, candidates, pickedByUser: false };
  if (candidates.length === 0) return { ...base, found: 'none', choice: null, ticked: false };
  if (found.confident) return { ...base, found: 'sure', choice: candidates[0], ticked: true };
  return { ...base, found: 'check', choice: null, ticked: false };
}

export const failedRow = (item: BatchItem): Row => ({ item, found: 'fail', candidates: [], choice: null, pickedByUser: false, ticked: false });

export const pickRow = (row: Row, choice: Candidate): Row => ({ ...row, choice, pickedByUser: true, ticked: true });

/** A row without a chosen image cannot be ticked. */
export const tickRow = (row: Row, ticked: boolean): Row => ({ ...row, ticked: ticked && row.choice !== null });

export const selectAllSure = (rows: Row[]) => rows.map((r) => (r.found === 'sure' ? tickRow(r, true) : r));
export const selectNone = (rows: Row[]) => rows.map((r) => tickRow(r, false));
export const toSave = (rows: Row[]) => rows.filter((r) => r.ticked && r.choice !== null);

export function foundCounts(rows: readonly Row[]) {
  const n = { all: rows.length, sure: 0, check: 0, none: 0, fail: 0 };
  for (const r of rows) n[r.found]++;
  return n;
}

export type SaveState = 'waiting' | 'saving' | 'saved' | 'skipped' | 'failed';

export interface SaveEntry {
  row: Row;
  state: SaveState;
  error?: string;
}

export const saveEntries = (rows: Row[]): SaveEntry[] => toSave(rows).map((row) => ({ row, state: 'waiting' }));

/** Summary numbers. "Not changed" is everything that got no image from this run and was neither skipped nor failed. */
export function summarise(rows: readonly Row[], entries: readonly SaveEntry[]) {
  const count = (s: SaveState) => entries.filter((e) => e.state === s).length;
  const saved = count('saved');
  const skipped = count('skipped');
  const failed = count('failed');
  const handled = new Set(entries.filter((e) => e.state === 'saved' || e.state === 'skipped' || e.state === 'failed').map((e) => e.row.item.key));
  const left = rows.filter((r) => !handled.has(r.item.key));
  const stopped = entries.filter((e) => e.state === 'waiting').length;
  const waiting = new Set(entries.filter((e) => e.state === 'waiting').map((e) => e.row.item.key));
  const untouched = left.filter((r) => !waiting.has(r.item.key));
  const why = (f: Found) => untouched.filter((r) => r.found === f && !r.pickedByUser).length;
  const parts = [
    stopped && `${stopped} not saved because you stopped`,
    why('check') && `${why('check')} left to check`,
    why('none') && `${why('none')} with no match`,
    why('fail') && `${why('fail')} failed ${why('fail') === 1 ? 'search' : 'searches'}`,
    untouched.filter((r) => r.found === 'sure' || r.pickedByUser).length && `${untouched.filter((r) => r.found === 'sure' || r.pickedByUser).length} not ticked`,
  ].filter(Boolean) as string[];
  return { saved, skipped, failed, notChanged: left.length, reasons: parts.join(', '), names: left.map((r) => r.item.name) };
}

/** At most `limit` workers at a time, in order. A worker that throws does not stop the others. */
export async function runPool<T>(items: readonly T[], worker: (item: T, index: number) => Promise<void>, stopped: () => boolean, limit = CONCURRENCY) {
  let next = 0;
  const lane = async () => {
    while (!stopped() && next < items.length) {
      const i = next++;
      try {
        await worker(items[i], i);
      } catch {
        // The worker reports its own failures.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}

export type Sleep = (ms: number, signal: AbortSignal) => Promise<void>;

export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(done, ms);
    function done() {
      signal.removeEventListener('abort', stop);
      resolve();
    }
    function stop() {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    }
    signal.addEventListener('abort', stop, { once: true });
  });

/** 429: wait as long as the server asks (2 s without a Retry-After, a minute at most), then try once more. */
export async function retryOnce429<T>(call: () => Promise<T>, signal: AbortSignal, wait: Sleep = sleep): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 429)) throw e;
    await wait(Math.min(e.retryAfter ?? 2, 60) * 1000, signal);
    return call();
  }
}

export interface SuggestApi {
  game: (id: number, signal: AbortSignal) => Promise<IgdbSuggestion<IgdbGameResult>>;
  console: (id: number, signal: AbortSignal) => Promise<IgdbSuggestion<IgdbLogoResult>>;
}

export async function findOne(item: BatchItem, api: SuggestApi, signal: AbortSignal, wait?: Sleep): Promise<Row> {
  try {
    return await retryOnce429(
      async () => {
        if (item.kind === 'game') {
          const s = await api.game(item.game.id, signal);
          return rowFor(item, { candidates: s.candidates.map(coverCandidate), confident: s.confident });
        }
        const s = await api.console(item.console.id, signal);
        return rowFor(item, { candidates: s.candidates.map(logoCandidate), confident: s.confident });
      },
      signal,
      wait,
    );
  } catch (e) {
    if (signal.aborted) throw e;
    return failedRow(item);
  }
}

/** Label of the platform in a row. */
export function searchedEverywhere(item: BatchItem): boolean {
  return item.kind === 'game' && !hasIgdbPlatform(item.game.platform);
}

export interface PickApi {
  game: (id: number, imageId: string, onlyIfEmpty: boolean) => Promise<Game>;
  console: (id: number, imageId: string, onlyIfEmpty: boolean) => Promise<Console>;
}

export type SaveResult =
  | { state: 'saved'; game?: Game; console?: Console }
  | { state: 'skipped' }
  | { state: 'failed'; error: string }
  /** Stopped while waiting to retry: the item was not touched. */
  | { state: 'waiting' };

/** Always `onlyIfEmpty`: an image that appeared meanwhile is kept (409 → skipped). */
export async function saveOne(row: Row, api: PickApi, stop: AbortSignal, wait?: Sleep): Promise<SaveResult> {
  const { item, choice } = row;
  if (!choice) return { state: 'waiting' };
  try {
    return await retryOnce429(
      async (): Promise<SaveResult> =>
        item.kind === 'game'
          ? { state: 'saved', game: await api.game(item.game.id, choice.imageId, true) }
          : { state: 'saved', console: await api.console(item.console.id, choice.imageId, true) },
      stop,
      wait,
    );
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return { state: 'waiting' };
    const status = e instanceof ApiError ? e.status : -1;
    if (status === 409) return { state: 'skipped' };
    const error =
      status === 404
        ? 'It no longer exists.'
        : status === 429
          ? 'Too many requests. Nothing was changed.'
          : status === 502 || status === 504
            ? 'The image could not be downloaded from IGDB. Nothing was changed.'
            : status === 0
              ? 'Can’t reach the server.'
              : e instanceof Error
                ? e.message
                : 'Request failed';
    return { state: 'failed', error };
  }
}
