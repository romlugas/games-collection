import { bindIdentity } from '../identity';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { game, consoleFx } from './helpers';
import { offlineGames } from '../offline/filter';
import { download } from '../offline/sync';
import { addThumbnails, consentKey, copyInfo, forgetCopy, openCopy, saveCopy, type CollectionCopy } from '../offline/store';
import { periodFor } from '../activityModel';
import { request, setReadOnly } from '../api';
import { DEFAULT_FILTERS } from '../url';

describe('offline shelf', () => {
  const games = [
    game({ id: 1, title: 'Echo', notes: 'First edition', genres: ['Puzzle'], progress: 'playing', rating: 7 }),
    game({ id: 2, title: 'Other', platform: 'Switch' }),
    game({ id: 3, title: 'Wish', status: 'wishlist', rating: 10 }),
    game({ id: 4, title: 'Alpha', rating: 7 }),
    game({ id: 5, title: 'Bright', rating: 9 }),
  ];
  it('combines notes, platform, progress and case-insensitive genres without showing wishes', () => {
    const found = offlineGames(games, { ...DEFAULT_FILTERS, q: ' EDITION ', platform: 'PS5',
      status: ['playing', 'replaying'], genre: ['adventure', 'puzzle'] });
    expect(found.map(g => g.id)).toEqual([1]);
    expect(offlineGames(games, { ...DEFAULT_FILTERS, status: ['unset'], platform: 'Switch' })).toEqual([games[1]]);
  });
  it('puts missing ratings last and breaks ties by title, even in descending order', () => {
    expect(offlineGames(games, { ...DEFAULT_FILTERS, sort: 'rating', order: 'desc' }).map(g => g.id)).toEqual([5, 4, 1, 2]);
    expect(games[0].id).toBe(1);
  });
});

const owner={protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false} as const;
const token=JSON.stringify({...owner,nonce:'this-device'});
const signal = new AbortController().signal;
const url = '/covers/unique.png';
const image = { url, data: new ArrayBuffer(16), type: 'image/png' };
function collection(): CollectionCopy {
  return {
    games: [game({ coverUrl: url })], consoles: [consoleFx({ imageUrl: url, status: 'wishlist' })],
    reports: [], period: periodFor('month', Date.now()), catalogue: [],
    library: { steamId: '', lastSuccess: null, games: [], exclusions: [], history: [], igdb: false, configured: false, hours: 0, free: 0 },
  };
}

describe('trusted device', () => {
  beforeEach(() => {
    bindIdentity(owner);
    const storage = new Map<string, string>([[consentKey, token]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key,value),
      removeItem: (key: string) => storage.delete(key),
    });
  });
  afterEach(async () => {
    bindIdentity();
    setReadOnly(false);
    await forgetCopy();
    vi.unstubAllGlobals();
  });
  it('reuses thumbnails, counts unique files, removes obsolete files and revokes their URLs', async () => {
    const source = collection();
    const { info, missing } = await saveCopy(source, token, signal);
    expect(missing).toEqual([url]);
    expect(info.wanted).toBe(1);
    await addThumbnails([image], info.at, token, signal);
    const second = await saveCopy(source, token, signal);
    expect(second.missing).toEqual([]);
    expect(second.info.bytes).toBe(info.bytes + 16);
    const view = await openCopy();
    expect(view?.copy.games[0].coverUrl).toMatch(/^blob:/);
    expect(view?.copy.games[0].coverUrl).toBe(view?.copy.consoles[0].imageUrl);
    const blob = view!.copy.games[0].coverUrl!;
    view?.close();
    await expect(fetch(blob)).rejects.toThrow();
    await saveCopy({ ...source, games: [], consoles: [] }, token, signal);
    expect((await saveCopy(source, token, signal)).missing).toEqual([url]);
  });
  it('a stale sync cannot restore the collection or a thumbnail after a clear', async () => {
    const { info } = await saveCopy(collection(), token, signal);
    await forgetCopy();
    await expect(addThumbnails([image], info.at, token, signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(saveCopy(collection(), token, signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(await openCopy()).toBeUndefined();
    expect(await copyInfo()).toBeUndefined();
  });
  it('keeps the previous complete copy after a partial response or cancellation', async () => {
    const { info } = await saveCopy(collection(), token, signal);
    vi.stubGlobal('fetch', async () => Response.json({ items: [], total: 1, games: [], platforms: [] }));
    await expect(download(signal)).rejects.toThrow('Incomplete collection');
    await expect(saveCopy({ ...collection(), games: [] }, token, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(await copyInfo()).toEqual(info);
  });
  it('excludes personal photos, backgrounds, credentials, history and exclusions', async () => {
    vi.stubGlobal('fetch', async (path: string) => {
      if (path.startsWith('/api/games')) return Response.json({ items: [game({ photos: { front: 'PRIVATE' }, backdropUrl: 'PRIVATE' })], total: 1 });
      if (path === '/api/consoles') return Response.json({ items: [consoleFx({ photoUrl: 'PRIVATE' })], total: 1 });
      if (path === '/api/console-models') return Response.json({ platforms: [] });
      if (path === '/api/virtual/library') return Response.json({ games: [], steamId: 'PRIVATE', history: ['PRIVATE'], exclusions: ['PRIVATE'] });
      if (path.startsWith('/api/virtual/stats')) return Response.json({ stores: [], activity: { ranking: [] }, covers: [], mostPlayed: [] });
      throw new Error('Unexpected request');
    });
    const copy = await download(signal);
    expect(JSON.stringify(copy)).not.toContain('PRIVATE');
  });
  it('blocks writes and API reads in the offline view, allowing only the session probe', async () => {
    const fetch = vi.fn(async () => Response.json({ authenticated: true }));
    vi.stubGlobal('fetch', fetch);
    setReadOnly(true);
    await expect(request('/api/games/1', { method: 'DELETE' })).rejects.toThrow('read-only');
    await expect(request('/api/settings/rawg')).rejects.toThrow('read-only');
    await expect(request('/api/session', { method: 'POST' })).rejects.toThrow('read-only');
    await expect(request('/api/session')).resolves.toEqual({ authenticated: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it('discards late API responses after account rotation and never saves a stale snapshot',async()=>{
  bindIdentity(owner);
  let finish!:(r:Response)=>void;
  vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(r=>{finish=r;})));
  vi.stubGlobal('localStorage',{getItem:()=>token});
  try {
    const first=request('/api/games');
    bindIdentity({...owner,contextId:'next',collectionId:'other'});
    finish(Response.json({items:['private']}));
    await expect(first).rejects.toMatchObject({name:'AbortError'});
    await expect(saveCopy(collection(),token,new AbortController().signal)).rejects.toMatchObject({name:'AbortError'});
    expect(await openCopy()).toBeUndefined();
  } finally { bindIdentity(); vi.unstubAllGlobals(); }
});
