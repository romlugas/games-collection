import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISMISS_KEY, readDismissed, selectUpdateBadge, writeDismissed } from '../updateModel';
import type { VersionInfo } from '../types';

const info = (over: Partial<VersionInfo> = {}): VersionInfo => ({
  version: '0.3.0',
  updateCheck: true,
  latest: '0.3.1',
  url: 'https://github.com/romlugas/games-collection/releases/tag/v0.3.1',
  updateAvailable: true,
  ...over,
});

describe('selectUpdateBadge', () => {
  it('shows the badge when an update is available and not dismissed', () => {
    expect(selectUpdateBadge(info(), null)).toEqual({ latest: '0.3.1', url: info().url });
  });
  it('hides it without info, when the check is off, failed or up to date', () => {
    expect(selectUpdateBadge(null, null)).toBeNull();
    expect(selectUpdateBadge(info({ updateCheck: false, latest: null, url: null, updateAvailable: false }), null)).toBeNull();
    expect(selectUpdateBadge(info({ latest: null, url: null, updateAvailable: false }), null)).toBeNull();
    expect(selectUpdateBadge(info({ updateAvailable: false }), null)).toBeNull();
  });
  it('hides it when latest or url is missing even if updateAvailable is true', () => {
    expect(selectUpdateBadge(info({ latest: null }), null)).toBeNull();
    expect(selectUpdateBadge(info({ url: null }), null)).toBeNull();
  });
  it('stays hidden for the dismissed version and returns for a newer one', () => {
    expect(selectUpdateBadge(info(), '0.3.1')).toBeNull();
    expect(selectUpdateBadge(info({ latest: '0.3.2' }), '0.3.1')).toEqual({ latest: '0.3.2', url: info().url });
  });
});

describe('dismissed storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads and writes the key', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
    expect(readDismissed()).toBeNull();
    writeDismissed('0.3.1');
    expect(store.get(DISMISS_KEY)).toBe('0.3.1');
    expect(readDismissed()).toBe('0.3.1');
  });
  it('never throws when storage fails', () => {
    const boom = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('window', { localStorage: { getItem: boom, setItem: boom } });
    expect(readDismissed()).toBeNull();
    expect(() => writeDismissed('0.3.1')).not.toThrow();
  });
});
