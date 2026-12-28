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
// Separate BroadcastChannel objects in one document receive each other's messages.
// A delayed notification must never lock the tab that just signed in.
const sender = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
export function watchSessionChanges(changed: () => void) {
  if (typeof BroadcastChannel === 'undefined') return;
  const bus = new BroadcastChannel(changeKey);
  bus.onmessage = event => {
    if (event.data !== sender) changed();
  };
  return bus;
}

export function announceChange() {
  try {
    localStorage.setItem(changeKey, String(Date.now()) + Math.random());
  } catch {
    /* broadcast below */
  }
  if (typeof BroadcastChannel !== 'undefined') {
    const bus = new BroadcastChannel(changeKey);
    bus.postMessage(sender);
    bus.close();
  }
}
