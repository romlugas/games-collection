import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { consent, consentKey, copyInfo, forgetCopy, type CopyInfo, type LocalView } from './store';
import { syncCopy } from './sync';

interface Device {
  local?: LocalView;
  ready: boolean;
  enabled: boolean;
  busy: boolean;
  info?: CopyInfo;
  error?: string;
  sync: () => void;
  clear: () => void;
}

const DeviceContext = createContext<Device | null>(null);
export const useDevice = () => useContext(DeviceContext);
// Progress updates must not re-render every card as thumbnails arrive.
const LocalContext = createContext<LocalView | undefined>(undefined);
export const useLocalCopy = () => useContext(LocalContext)?.copy;
export const useReadOnly = () => !!useLocalCopy();

export function DeviceProvider({ local, retry, children }: {
  local?: LocalView;
  retry: () => void;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(() => !!consent());
  const [info, setInfo] = useState(local?.info);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const job = useRef<AbortController>();

  const sync = useCallback(async (enable = false) => {
    if (local) return retry();
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    const timeout = window.setTimeout(() => controller.abort(), 45000);
    try {
      if (enable && !consent()) {
        localStorage.setItem(consentKey, crypto.randomUUID());
        setEnabled(true);
      }
      const token = consent();
      if (!token) return;
      await syncCopy(token, signal, next => {
        window.clearTimeout(timeout);
        setInfo(next);
      });
    } catch {
      if (job.current === controller && (consent() || enable)) {
        setError('Couldn’t save the full collection. Check the connection and available space, then try again.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (job.current === controller) {
        job.current = undefined;
        setBusy(false);
      }
    }
  }, [local, retry]);

  useEffect(() => {
    let live = true;
    if ('serviceWorker' in navigator && window.isSecureContext && 'indexedDB' in window) {
      void navigator.serviceWorker.ready.then(() => { if (live) setReady(true); });
    }
    if (consent() && !local) {
      void copyInfo().then(old => { if (live) setInfo(prev => prev ?? old); }).catch(() => {});
      void sync();
    }
    let timer: number;
    const schedule = () => {
      if (local || !consent()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void sync(), 500);
    };
    window.addEventListener('atlas:changed', schedule);
    window.addEventListener('atlas:refresh', schedule);
    return () => {
      live = false;
      job.current?.abort();
      job.current = undefined;
      window.clearTimeout(timer);
      window.removeEventListener('atlas:changed', schedule);
      window.removeEventListener('atlas:refresh', schedule);
    };
  }, [local, sync]);

  async function clear() {
    job.current?.abort();
    job.current = undefined;
    setBusy(false);
    setError('');
    try {
      await forgetCopy();
      setEnabled(false);
      setInfo(undefined);
      if (local) retry();
    } catch {
      setError('Couldn’t clear offline data. Clear site data in your browser on this device.');
    }
  }

  return <DeviceContext.Provider value={{
    local, ready, enabled, info, busy, error, clear,
    sync: () => {
      if (local) retry();
      else {
        window.dispatchEvent(new Event('atlas:reload'));
        void sync(!enabled);
      }
    },
  }}><LocalContext.Provider value={local}>{children}</LocalContext.Provider></DeviceContext.Provider>;
}
