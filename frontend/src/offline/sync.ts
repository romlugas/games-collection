import { periodFor, type Activity } from '../activityModel';
import { getConsoleModels, listConsoles, listGames, request } from '../api';
import type { Library } from '../steam';
import type { VirtualStats } from '../components/VirtualInsights';
import { DEFAULT_FILTERS } from '../url';
import { addThumbnails, saveCopy, type CollectionCopy, type CopyInfo } from './store';

export async function download(signal: AbortSignal): Promise<CollectionCopy> {
  const [games, consoles, models, virtual] = await Promise.all([
    listGames(DEFAULT_FILTERS, signal), listConsoles(signal), getConsoleModels(signal),
    request<Library>('/api/virtual/library', { signal }),
  ]);
  if (games.items.length !== games.total || consoles.items.length !== consoles.total || !Array.isArray(virtual.games)
    || !Array.isArray(models.platforms)) throw new Error('Incomplete collection');
  const period = periodFor('month', Date.now());
  const report = async (store?: string) => {
    const p = new URLSearchParams({ from: String(period.from), to: String(period.to) });
    if (store) p.set('store', store);
    const stats = await request<VirtualStats & { activity: Activity }>('/api/virtual/stats?' + p, { signal });
    if (!Array.isArray(stats?.activity?.ranking) || !Array.isArray(stats.stores)
      || !Array.isArray(stats.covers) || !Array.isArray(stats.mostPlayed)) throw new Error('Incomplete report');
    return { store, stats };
  };
  const all = await report();
  const reports = [all];
  for (const store of all.stats.stores) {
    reports.push(all.stats.stores.length === 1 ? { store, stats: structuredClone(all.stats) } : await report(store));
  }
  return {
    games: games.items.map(({ photos: _photos, backdropUrl: _backdrop, ...game }) => game),
    consoles: consoles.items.map(({ photoUrl: _photo, ...console }) => console),
    catalogue: models.platforms,
    // Only the shelf is needed. Exclude Steam ID, configuration, sync history and exclusions.
    library: { games: virtual.games, steamId: '', lastSuccess: virtual.lastSuccess, configured: false,
      free: 0, hours: 0, igdb: false, history: [], exclusions: [] },
    reports, period,
  };
}

// A missing or cross-origin restricted cover must never block access to the games.
async function thumbnail(url: string, signal: AbortSignal) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  const cancel = () => img.removeAttribute('src');
  const timeout = window.setTimeout(cancel, 10000);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 360 / img.naturalWidth, 480 / img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.8));
    return blob ? [{ url, data: await blob.arrayBuffer(), type: blob.type }] : [];
  } catch {
    return [];
  } finally {
    signal.removeEventListener('abort', cancel);
    window.clearTimeout(timeout);
    cancel();
  }
}

export async function syncCopy(token: string, signal: AbortSignal, progress: (info: CopyInfo) => void) {
  const copy = await download(signal);
  const { info, missing } = await saveCopy(copy, token, signal);
  if (!signal.aborted) progress(info);
  for (let i = 0; i < missing.length && !signal.aborted; i += 4) {
    const batch = await Promise.all(missing.slice(i, i + 4).map(url => thumbnail(url, signal)));
    const next = await addThumbnails(batch.flat(), info.at, token, signal);
    if (!signal.aborted) progress(next);
  }
}
