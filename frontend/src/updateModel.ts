import { preference } from './identity';
import type { VersionInfo } from './types';

/** localStorage key holding the dismissed release version (ADR-14). */
export const DISMISS_KEY = 'gc.update.dismissed';

export function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(preference(DISMISS_KEY));
  } catch {
    return null; // private mode / storage disabled
  }
}

export function writeDismissed(version: string): void {
  try {
    window.localStorage.setItem(preference(DISMISS_KEY), version);
  } catch {
    // Not persisted: the badge stays hidden for this page load only.
  }
}

export interface UpdateBadge {
  latest: string;
  url: string;
}

/** The badge to show, or null. Only a newer `latest` than the dismissed one brings it back. */
export function selectUpdateBadge(info: VersionInfo | null, dismissed: string | null): UpdateBadge | null {
  if (!info || !info.updateAvailable || !info.latest || !info.url) return null;
  if (dismissed === info.latest) return null;
  return { latest: info.latest, url: info.url };
}
