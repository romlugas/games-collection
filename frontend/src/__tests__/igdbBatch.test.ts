import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, pickConsoleLogo, pickGameCover } from '../api';
import {
  failedRow, findOne, foundCounts, missingImages, pickRow, retryOnce429, rowFor, runPool, saveEntries, saveOne, selectAllSure, selectNone,
  summarise, tickRow, toSave,
  type BatchItem, type Candidate, type Row, type SaveEntry, type SuggestApi,
} from '../igdbBatch';
import { consoleFx, game } from './helpers';

const cand = (imageId: string): Candidate => ({ imageId, previewUrl: `https://images.igdb.com/${imageId}.jpg`, title: imageId, detail: '2020' });
const item = (id: number): BatchItem => ({ key: `g${id}`, name: `Game ${id}`, kind: 'game', game: game({ id, title: `Game ${id}` }) });
const sure = (id: number) => rowFor(item(id), { candidates: [cand(`a${id}`)], confident: true });
const unsure = (id: number) => rowFor(item(id), { candidates: [cand('b1'), cand('b2'), cand('b3'), cand('b4')], confident: false });
const none = (id: number) => rowFor(item(id), { candidates: [], confident: false });
const idle = new AbortController().signal;
const noWait = async () => {};

afterEach(() => vi.unstubAllGlobals());

describe('batch fill scope (ADR-19)', () => {
  it('never lists an item that already has any image, uploads included', () => {
    const m = missingImages(
      [
        game({ id: 1, title: 'B' }),
        game({ id: 2, coverUrl: '/covers/u.jpg', coverSource: 'upload' }),
        game({ id: 3, coverUrl: '/covers/r.jpg', coverSource: 'rawg' }),
        game({ id: 4, coverUrl: '/covers/i.jpg', coverSource: 'igdb' }),
        game({ id: 5, title: 'A', status: 'wishlist' }),
      ],
      [consoleFx({ id: 1 }), consoleFx({ id: 2, imageUrl: '/covers/console-2.png', imageSource: 'igdb' }), consoleFx({ id: 3, status: 'wishlist', platform: 'SNES' })],
    );
    expect(m.games.map((i) => i.key)).toEqual(['g5', 'g1']);
    expect(m.consoles.map((i) => i.key)).toEqual(['c1', 'c3']);
  });
});

describe('batch fill selection rules', () => {
  it('ticks sure matches only; uncertain ones show at most 3 candidates and wait for a pick', () => {
    expect(sure(1)).toMatchObject({ found: 'sure', ticked: true, choice: { imageId: 'a1' } });
    const u = unsure(2);
    expect(u).toMatchObject({ found: 'check', ticked: false, choice: null });
    expect(u.candidates).toHaveLength(3);
    expect(none(3)).toMatchObject({ found: 'none', ticked: false });
    expect(failedRow(item(4))).toMatchObject({ found: 'fail', ticked: false });
  });

  it('cannot tick a row with nothing chosen; a pick ticks it', () => {
    expect(tickRow(unsure(1), true).ticked).toBe(false);
    expect(tickRow(none(1), true).ticked).toBe(false);
    expect(pickRow(none(1), cand('z'))).toMatchObject({ ticked: true, pickedByUser: true, found: 'none' });
  });

  it('selects all sure rows or none', () => {
    const rows = [tickRow(sure(1), false), unsure(2), pickRow(unsure(3), cand('b2'))];
    expect(selectAllSure(rows).map((r) => r.ticked)).toEqual([true, false, true]);
    expect(toSave(selectNone(rows))).toEqual([]);
    expect(foundCounts(rows)).toEqual({ all: 3, sure: 1, check: 2, none: 0, fail: 0 });
  });
});

describe('batch fill queues', () => {
  it('runs at most 2 at a time and one failure does not stop the rest', async () => {
    let active = 0;
    let most = 0;
    const done: number[] = [];
    await runPool(
      [1, 2, 3, 4, 5],
      async (n) => {
        most = Math.max(most, ++active);
        await Promise.resolve();
        active--;
        if (n === 2) throw new Error('boom');
        done.push(n);
      },
      () => false,
    );
    expect(most).toBe(2);
    expect(done.sort()).toEqual([1, 3, 4, 5]);
  });

  it('starts nothing new once stopped', async () => {
    let stopped = false;
    const started: number[] = [];
    await runPool([1, 2, 3, 4], async (n) => void (started.push(n), (stopped = true)), () => stopped);
    expect(started).toEqual([1]);
  });

  it('marks a failed search and keeps the others', async () => {
    const api: SuggestApi = {
      game: async (id) => {
        if (id === 2) throw new ApiError('timeout', 504);
        return { candidates: [{ igdbId: 1, title: 'x', year: 2000, platforms: ['PS5'], imageId: 'co1', previewUrl: 'u' }], confident: true };
      },
      console: async () => ({ candidates: [], confident: false }),
    };
    const rows: Row[] = [];
    await runPool([item(1), item(2), item(3)], async (it, i) => void (rows[i] = await findOne(it, api, idle, noWait)), () => false);
    expect(rows.map((r) => r.found)).toEqual(['sure', 'fail', 'sure']);
  });

  it('waits for Retry-After on 429 and retries once', async () => {
    const waits: number[] = [];
    let calls = 0;
    const call = async () => {
      if (++calls === 1) throw new ApiError('busy', 429, 7);
      return 'ok';
    };
    await expect(retryOnce429(call, idle, async (ms) => void waits.push(ms))).resolves.toBe('ok');
    expect(waits).toEqual([7000]);
    await expect(retryOnce429(async () => Promise.reject(new ApiError('busy', 429)), idle, noWait)).rejects.toThrow('busy');
  });
});

describe('batch fill save', () => {
  it('always sends onlyIfEmpty, and reads 409 as skipped and 502 as failed', async () => {
    const bodies: unknown[] = [];
    const answers = [200, 409, 502, 200];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      const status = answers.shift()!;
      return new Response(JSON.stringify(status === 200 ? game() : { error: 'x' }), { status });
    });
    const api = { game: pickGameCover, console: pickConsoleLogo };
    const consoleRow = rowFor({ key: 'c1', name: 'PS5', kind: 'console', console: consoleFx() }, { candidates: [cand('pl1')], confident: true });
    const states = [];
    for (const row of [sure(1), sure(2), sure(3), consoleRow]) states.push((await saveOne(row, api, idle, noWait)).state);
    expect(states).toEqual(['saved', 'skipped', 'failed', 'saved']);
    expect(bodies).toEqual(['a1', 'a2', 'a3', 'pl1'].map((imageId) => ({ imageId, onlyIfEmpty: true })));
  });

  it('leaves an item untouched when stopped while waiting to retry', async () => {
    const api = { game: async () => Promise.reject(new ApiError('busy', 429)), console: pickConsoleLogo };
    const stop = new AbortController();
    stop.abort();
    expect((await saveOne(sure(1), api, stop.signal)).state).toBe('waiting');
  });

  it('counts saved, skipped, failed and not changed in the summary', () => {
    const rows = [sure(1), sure(2), sure(3), sure(4), unsure(5), none(6), failedRow(item(7))];
    const entries: SaveEntry[] = saveEntries(rows).map((e, i) => ({ ...e, state: (['saved', 'skipped', 'failed', 'waiting'] as const)[i] }));
    const s = summarise(rows, entries);
    expect(s).toMatchObject({ saved: 1, skipped: 1, failed: 1, notChanged: 4 });
    expect(s.reasons).toBe('1 not saved because you stopped, 1 left to check, 1 with no match, 1 failed search');
    expect(s.names).toEqual(['Game 4', 'Game 5', 'Game 6', 'Game 7']);
  });
});
