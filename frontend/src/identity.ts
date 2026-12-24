import type { Identity } from './types';

let identity: Identity | undefined;
let controller = new AbortController();
export const currentIdentity = () => identity;
export const lifetime = () => controller.signal;
export function bindIdentity(next?: Identity) {
  controller.abort();
  controller = new AbortController();
  identity = next;
}
export const preference = (key: string) => (identity ? 'atlas.' + identity.collectionId + '.' + key : key);
export const changeKey = 'atlas.session.change';
export const pendingKey = 'atlas.logout.pending';
export function announceChange() {
  try {
    localStorage.setItem(changeKey, String(Date.now()) + Math.random());
  } catch {
    /* broadcast below */
  }
  if (typeof BroadcastChannel !== 'undefined') {
    const bus = new BroadcastChannel(changeKey);
    bus.postMessage('changed');
    bus.close();
  }
}
