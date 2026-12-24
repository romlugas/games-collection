import { preference } from './identity';
import { createContext, useEffect, useState } from 'react';

export type NavigationMode = 'halo' | 'compact' | 'expanded';
const KEY = 'gc.sidebar';

function readNavigation(): NavigationMode {
  try {
    const saved = localStorage.getItem(preference(KEY));
    return saved === 'expanded' || saved === 'compact' ? saved : 'halo';
  } catch { return 'halo'; }
}

export function useNavigationSetting() {
  const [saved, setMode] = useState(readNavigation);
  const [media] = useState(() => typeof window !== 'undefined'
    ? window.matchMedia?.('(min-width: 761px)') : undefined);
  const [hasSidebar, setHasSidebar] = useState(!!media?.matches);
  const mode = saved === 'expanded' && !hasSidebar ? 'halo' : saved;

  useEffect(() => {
    if (!media) return;
    const resize = () => setHasSidebar(media.matches);
    media.addEventListener?.('change', resize);
    return () => media.removeEventListener?.('change', resize);
  }, [media]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === preference(KEY) || event.key === null) setMode(readNavigation());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function set(next: NavigationMode) {
    setMode(next);
    try { localStorage.setItem(preference(KEY), next); } catch { /* session only */ }
  }

  return { mode, set, hasSidebar };
}

export const NavigationContext = createContext<ReturnType<typeof useNavigationSetting>>({
  mode: 'halo', hasSidebar: false, set: () => {},
});
