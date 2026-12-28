import { currentIdentity } from '../identity';
import type { Identity } from '../types';
import Dexie, { type Table } from 'dexie';
import type { Library } from '../steam';
import type { Console, Game, ModelPlatform } from '../types';
import type { VirtualStats } from '../components/VirtualInsights';
import type { Activity, Period } from '../activityModel';

export interface CollectionCopy {
  games: Game[];
  consoles: Console[];
  catalogue: ModelPlatform[];
  library: Library;
  reports: { store?: string; stats: VirtualStats & { activity: Activity } }[];
  period: Period;
}

export interface CopyInfo {
  binding: string;
  at: number;
  games: number;
  consoles: number;
  digital: number;
  wanted: number;
  bytes: number;
  images: number;
  total: number;
}

// WebKit private browsing can reject Blob values in IndexedDB.
interface Thumbnail { url: string; data: ArrayBuffer; type: string }
const db = new Dexie('atlas-offline-v20') as Dexie & {
  copy: Table<CollectionCopy, string>;
  info: Table<CopyInfo, string>;
  thumbnails: Table<Thumbnail, string>;
};
db.version(1).stores({ copy: '', info: '', thumbnails: 'url, [url+size]' });

// A fresh consent token invalidates in-flight work, including in other tabs.
export const consentKey = 'atlas.offline.v20';
export const purgeKey = 'atlas.purge.pending';
export function grantCopy() {
  const identity=currentIdentity();
  if (localStorage.getItem(purgeKey) || !identity || identity.validation) throw new Error('Sign in before saving a copy.');
  const {collectionId,contextId,user}=identity;
  localStorage.setItem(consentKey,JSON.stringify({collectionId,contextId,user,nonce:crypto.randomUUID()}));
}
export function ownerOf(token:string|null):Identity|undefined {
  try {
    const data=JSON.parse(token??'null');
    if (!data?.nonce || !data?.collectionId || !data.contextId || !data.user?.id) return;
    return {protocol:20,authenticated:true,user:data.user,contextId:data.contextId,
      collectionId:data.collectionId,validation:false,csrfToken:''};
  } catch { return; }
}
export async function retireLegacyCopy() {
  if (!globalThis.indexedDB) return;
  if (localStorage.getItem('atlas.upgraded20') && !localStorage.getItem('atlas.offline')) return;
  localStorage.removeItem('atlas.offline');
  await new Promise<void>((resolve,reject)=>{
    const deletion=indexedDB.deleteDatabase('atlas-offline');
    deletion.onblocked=deletion.onerror=()=>reject(new Error('Close older Atlas tabs and retry.'));
    deletion.onsuccess=()=>resolve();
  });
  localStorage.setItem('atlas.upgraded20','1');
}
export function consent() {
  try { return localStorage.getItem(consentKey); } catch { return null; }
}

export async function forgetCopy() {
  localStorage.setItem(purgeKey,'1');
  localStorage.removeItem(consentKey);
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map(table => table.clear()));
  });
  localStorage.removeItem(purgeKey);
}

export const copyInfo = () => db.info.get('current');

export function artwork(copy: CollectionCopy) {
  const urls = [
    ...copy.games.map(g => g.coverUrl),
    ...copy.consoles.map(c => c.imageUrl),
    ...copy.library.games.map(g => g.metadata?.cover),
  ];
  return [...new Set(urls.filter((url): url is string => !!url))];
}

function matches(owner: Identity | undefined, identity: Identity | undefined) {
  return !!owner && !!identity && owner.user.id===identity.user.id && owner.collectionId===identity.collectionId &&
    owner.contextId===identity.contextId;
}

function check(token: string, signal: AbortSignal) {
  if (signal.aborted || localStorage.getItem(purgeKey) || consent() !== token || !matches(ownerOf(token),currentIdentity())) throw new DOMException('Cancelled', 'AbortError');
}

// Commit all lists together, before the slower, optional image pass. A failed
// fetch or quota error leaves the previous complete set of lists in place.
export async function saveCopy(copy: CollectionCopy, token: string, signal: AbortSignal) {
  const urls = new Set(artwork(copy));
  const info: CopyInfo = {
    binding:token,
    at: Date.now(), games: copy.games.filter(g => g.status === 'owned').length,
    consoles: copy.consoles.filter(c => c.status === 'owned').length,
    digital: copy.library.games.length,
    wanted: [...copy.games, ...copy.consoles].filter(x => x.status === 'wishlist').length,
    bytes: new Blob([JSON.stringify(copy)]).size, images: 0, total: urls.size,
  };
  await db.transaction('rw', db.tables, async () => {
    check(token, signal);
    const stale: string[] = [];
    // Scan the small compound keys, without reading every image on every sync.
    const keys = await db.thumbnails.orderBy('[url+size]').keys();
    for (const key of keys) {
      if (!Array.isArray(key)) continue;
      const [url, size] = key;
      if (typeof url !== 'string' || typeof size !== 'number') continue;
      if (urls.delete(url)) {
        info.images++;
        info.bytes += size;
      } else stale.push(url);
    }
    check(token, signal);
    await db.thumbnails.bulkDelete(stale);
    await db.copy.put(copy, 'current');
    await db.info.put(info, 'current');
  });
  return { info, missing: [...urls] };
}

export async function addThumbnails(batch: Thumbnail[], at: number, token: string, signal: AbortSignal) {
  return db.transaction('rw', db.info, db.thumbnails, async () => {
    const info = await copyInfo();
    check(token, signal);
    if (!info || info.at !== at) throw new DOMException('Superseded', 'AbortError');
    await db.thumbnails.bulkPut(batch.map(image => ({ ...image, size: image.data.byteLength })));
    info.images += batch.length;
    info.bytes += batch.reduce((sum, image) => sum + image.data.byteLength, 0);
    await db.info.put(info, 'current');
    return info;
  });
}

// Blob URLs exist only while this offline view is open. No private resources
// or API responses are exposed as routes in the service worker.
export async function openCopy() {
  const token = consent();
  const owner=ownerOf(token);
  if (!owner || !token || localStorage.getItem(purgeKey) || (currentIdentity() && !matches(owner,currentIdentity()))) return;
  const urls = new Map<string, string>();
  const close = () => urls.forEach(url => URL.revokeObjectURL(url));
  // Avoid holding a second complete set of image buffers on a phone.
  const { copy, info } = await db.transaction('r', db.tables, async () => {
    const copy = await db.copy.get('current');
    const info = await copyInfo();
    if (copy && info) {
      await db.thumbnails.each(({ url, data, type }) => {
        urls.set(url, URL.createObjectURL(new Blob([data], { type })));
      });
    }
    return { copy, info };
  }).catch((error: unknown) => {
    close();
    throw error;
  });
  if (!copy || !info || info.binding!==token || consent() !== token) {
    close();
    return;
  }
  const local = (url: string | null) => url ? urls.get(url) ?? null : null;
  for (const g of copy.games) g.coverUrl = local(g.coverUrl);
  for (const c of copy.consoles) c.imageUrl = local(c.imageUrl);
  for (const g of copy.library.games) if (g.metadata) g.metadata.cover = local(g.metadata.cover);
  for (const { stats } of copy.reports) {
    stats.covers = stats.covers.flatMap(c => {
      const coverUrl = local(c.coverUrl);
      return coverUrl ? [{ ...c, coverUrl }] : [];
    });
    for (const g of [...stats.mostPlayed, ...stats.activity.ranking, stats.bestRated]) {
      if (g) g.coverUrl = local(g.coverUrl);
    }
  }
  return { copy, info, close, owner };
}

export type LocalView = NonNullable<Awaited<ReturnType<typeof openCopy>>>;
