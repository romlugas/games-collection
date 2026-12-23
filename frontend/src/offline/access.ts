import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getSession, setReadOnly, setUnauthorizedHandler } from '../api';
import type { LoginNotice } from '../components/Login';
import { consent, consentKey, forgetCopy, openCopy, type LocalView } from './store';

type Gate =
  | { kind: 'checking' }
  | { kind: 'unreachable' }
  | { kind: 'login'; notice: LoginNotice }
  | { kind: 'app'; authRequired: boolean; local?: LocalView };

export function useAccess(onClearError: () => void) {
  const [gate, setGate] = useState<Gate>({ kind: 'checking' });
  const active = useRef(gate);
  const probe = useRef<AbortController>();
  const enter = useCallback((next: Gate) => {
    probe.current?.abort();
    probe.current = undefined;
    if (active.current.kind === 'app') active.current.local?.close();
    active.current = next;
    setReadOnly(next.kind === 'app' && !!next.local);
    setGate(next);
  }, []);

  const lock = useCallback((notice: LoginNotice) => {
    enter({ kind: 'login', notice });
    if (consent()) void forgetCopy().catch(onClearError);
  }, [enter, onClearError]);

  const checkSession = useCallback(async (refresh = true) => {
    if (probe.current) return;
    const previous = active.current;
    const controller = new AbortController();
    probe.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), consent() ? 4500 : 15000);
    try {
      const session = await getSession(controller.signal);
      if (probe.current !== controller) return;
      if (typeof session?.authRequired !== 'boolean' || typeof session.authenticated !== 'boolean') {
        // A captive portal can return HTML with status 200. It cannot revoke a session.
        if (previous.kind !== 'app') enter({ kind: 'unreachable' });
      } else if (session.authRequired && !session.authenticated) {
        lock(previous.kind === 'app' ? 'expired' : null);
      } else if (previous.kind !== 'app' || previous.local) {
        enter({ kind: 'app', authRequired: session.authRequired });
      } else if (refresh) {
        window.dispatchEvent(new Event('atlas:refresh'));
      }
    } catch (error) {
      if (probe.current !== controller) return;
      // A server refusing access is never a reason to open the saved collection.
      if (!(error instanceof ApiError) || ![0, 502, 503, 504].includes(error.status)) {
        if (error instanceof ApiError && [401, 403].includes(error.status)) lock('expired');
        else enter({ kind: 'unreachable' });
        return;
      }
      if (previous.kind === 'app' && previous.local) return;
      // Replacing the whole view while someone is typing would discard their draft.
      if (previous.kind === 'app' && document.querySelector('[role="dialog"] form, .notes-form')) return;
      const local = await openCopy().catch(() => undefined);
      if (probe.current !== controller) return local?.close();
      if (local) enter({ kind: 'app', local, authRequired: false });
      else if (previous.kind !== 'app') enter({ kind: 'unreachable' });
    } finally {
      window.clearTimeout(timeout);
      if (probe.current === controller) probe.current = undefined;
    }
  }, [enter, lock]);

  useEffect(() => {
    setUnauthorizedHandler(() => lock('expired'));
    void checkSession();
    const storage = (e: StorageEvent) => {
      if ((e.key === consentKey || e.key === null) && !consent() && active.current.kind === 'app') {
        enter({ kind: 'checking' });
        void checkSession();
      }
    };
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('storage', storage);
      setUnauthorizedHandler(null);
      setReadOnly(false);
      probe.current?.abort();
      probe.current = undefined;
      if (active.current.kind === 'app') active.current.local?.close();
    };
  }, [enter, lock, checkSession]);

  useEffect(() => {
    if (gate.kind !== 'app' && gate.kind !== 'unreachable') return;
    const resume = (event?: Event) => {
      if (!document.hidden && (consent() || gate.kind === 'unreachable')) {
        void checkSession(event?.type !== 'atlas:unreachable');
      }
    };
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    window.addEventListener('atlas:unreachable', resume);
    document.addEventListener('visibilitychange', resume);
    const timer = gate.kind === 'app' && gate.local ? window.setInterval(resume, 30000) : undefined;
    return () => {
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
      window.removeEventListener('atlas:unreachable', resume);
      document.removeEventListener('visibilitychange', resume);
      window.clearInterval(timer);
    };
  }, [gate, checkSession]);

  return { gate, enter, lock, checkSession };
}
