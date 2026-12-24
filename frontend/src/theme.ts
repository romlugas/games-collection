import { preference } from './identity';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'gc-theme';
const ORDER: ThemeMode[] = ['system', 'light', 'dark'];

export function readTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(preference(KEY));
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

// Keep the preference separate from the effective palette, including portalled dialogs.
export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  root.setAttribute('data-obsidian', dark ? 'dark' : 'light');
  const chromeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (chromeColor) chromeColor.content = dark ? '#100f0f' : '#f6f3ee';
  if (mode === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(readTheme);

  useLayoutEffect(() => {
    const update = () => applyTheme(mode);
    update();
    if (mode !== 'system') return;
    const scheme = window.matchMedia?.('(prefers-color-scheme: dark)');
    scheme?.addEventListener?.('change', update);
    return () => scheme?.removeEventListener?.('change', update);
  }, [mode]);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === preference(KEY) || e.key === null) setMode(readTheme());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const set = useCallback((next: ThemeMode) => {
    setMode(next);
    try {
      if (next === 'system') localStorage.removeItem(preference(KEY));
      else localStorage.setItem(preference(KEY), next);
    } catch {
      /* storage unavailable: the choice lasts for this page view only */
    }
  }, []);

  const cycle = useCallback(() => {
    setMode((m) => {
      const next = ORDER[(ORDER.indexOf(m) + 1) % ORDER.length];
      try {
        if (next === 'system') localStorage.removeItem(preference(KEY));
        else localStorage.setItem(preference(KEY), next);
      } catch {
        /* storage unavailable: the choice lasts for this page view only */
      }
      return next;
    });
  }, []);

  return { mode, cycle, set };
}
