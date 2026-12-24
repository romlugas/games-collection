import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getSession, logout, setReadOnly, setUnauthorizedHandler } from '../api';
import { announceChange, bindIdentity, changeKey, currentIdentity, pendingKey } from '../identity';
import type { LoginNotice } from '../components/Login';
import type { Identity } from '../types';
import {
  consent,
  consentKey,
  purgeKey,
  forgetCopy,
  openCopy,
  ownerOf,
  retireLegacyCopy,
  type LocalView,
} from './store';

type Gate =
  | { kind: 'checking' | 'unreachable' | 'blocked' | 'upgrade' }
  | { kind: 'login'; notice: LoginNotice }
  | { kind: 'app'; identity: Identity; local?: LocalView };

export function useAccess(onClearError: () => void) {
  const [gate, setGate] = useState<Gate>({ kind: 'checking' });
  const active = useRef(gate);
  const probe = useRef<AbortController>();
  const enter = useCallback((next: Gate) => {
    probe.current?.abort();
    probe.current = undefined;
    const previous = active.current;
    if (previous.kind === 'app') previous.local?.close();
    active.current = next;
    bindIdentity(next.kind === 'app' ? next.identity : undefined);
    setReadOnly(next.kind === 'app' && !!next.local);
    setGate(next);
  }, []);
  const lock = useCallback(
    async (notice: LoginNotice, announce = false) => {
      const previous = currentIdentity();
      enter({ kind: 'checking' });
      const marker = active.current;
      if (previous) window.history.replaceState(null, '', '/');
      if (announce) announceChange();
      try {
        if (consent() && (!previous || ownerOf(consent())?.contextId === previous.contextId))
          await forgetCopy();
        if (active.current === marker) enter({ kind: 'login', notice });
      } catch {
        onClearError();
        enter({ kind: 'blocked' });
      }
    },
    [enter, onClearError],
  );

  const checkSession = useCallback(
    async (refresh = true) => {
      if (probe.current) return;
      const previous = active.current;
      const controller = new AbortController();
      probe.current = controller;
      const live = () => probe.current === controller;
      const timeout = window.setTimeout(() => controller.abort(), consent() ? 4500 : 15000);
      try {
        let pending: string | null;
        try {
          pending = localStorage.getItem(pendingKey);
          if (previous.kind !== 'app') await retireLegacyCopy();
          if (localStorage.getItem(purgeKey) || (pending && consent())) await forgetCopy();
        } catch {
          if (live()) enter({ kind: 'blocked' });
          return;
        }
        if (!live()) return;
        const session = await getSession(controller.signal);
        if (!live()) return;
        if (session?.protocol !== 20 || typeof session.authenticated !== 'boolean')
          return enter({ kind: 'upgrade' });
        if (pending) {
          if (session.authenticated && session.contextId === pending) {
            bindIdentity(session);
            try {
              await logout();
            } finally {
              bindIdentity();
            }
            if (!live()) return;
          }
          localStorage.removeItem(pendingKey);
          if (!session.authenticated || session.contextId === pending) return void lock('signedOut');
        }
        if (!session.authenticated) return void lock(previous.kind === 'app' ? 'expired' : null);
        if (!session.contextId || !session.collectionId || !session.user?.id || !session.csrfToken)
          return enter({ kind: 'upgrade' });
        if (previous.kind === 'app' && previous.identity.contextId !== session.contextId)
          return void lock('expired');
        if (consent() && ownerOf(consent())?.contextId !== session.contextId) {
          try {
            await forgetCopy();
          } catch {
            if (live()) enter({ kind: 'blocked' });
            return;
          }
          if (!live()) return;
        }
        if (previous.kind !== 'app' || previous.local) enter({ kind: 'app', identity: session });
        else if (refresh) window.dispatchEvent(new Event('atlas:refresh'));
      } catch (error) {
        if (!live()) return;
        if (error instanceof ApiError && error.status === 426) return enter({ kind: 'upgrade' });
        if (!(error instanceof ApiError) || ![0, 502, 503, 504].includes(error.status)) {
          if (error instanceof ApiError && [401, 403].includes(error.status)) void lock('expired');
          else enter({ kind: 'unreachable' });
          return;
        }
        if (
          previous.kind === 'app' &&
          (previous.local || document.querySelector('[role="dialog"] form, .notes-form'))
        )
          return;
        if (localStorage.getItem(pendingKey)) return enter({ kind: 'unreachable' });
        const local = await openCopy().catch(() => undefined);
        if (!live()) return local?.close();
        if (local) enter({ kind: 'app', identity: local.owner, local });
        else if (previous.kind !== 'app') enter({ kind: 'unreachable' });
      } finally {
        window.clearTimeout(timeout);
        if (live()) probe.current = undefined;
      }
    },
    [enter, lock],
  );

  const signOut = useCallback(async () => {
    const context = currentIdentity()?.contextId;
    if (!context) return;
    try {
      localStorage.setItem(pendingKey, context);
    } catch {
      try {
        await logout();
        await lock('signedOut', true);
      } catch {
        enter({ kind: 'blocked' });
      }
      return;
    }
    enter({ kind: 'checking' });
    window.history.replaceState(null, '', '/');
    announceChange();
    await checkSession();
  }, [checkSession, enter, lock]);

  useEffect(() => {
    setUnauthorizedHandler(() => void lock('expired', true));
    void checkSession();
    const changed = () => {
      if (active.current.kind === 'app') {
        enter({ kind: 'login', notice: 'expired' });
        window.history.replaceState(null, '', '/');
      }
    };
    const storage = (e: StorageEvent) => {
      if (e.key === changeKey || e.key === pendingKey || e.key === null) changed();
      if (e.key === consentKey && !consent() && active.current.kind === 'app') {
        enter({ kind: 'checking' });
        void checkSession();
      }
    };
    const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(changeKey) : null;
    if (bus) bus.onmessage = changed;
    window.addEventListener('storage', storage);
    return () => {
      bus?.close();
      window.removeEventListener('storage', storage);
      setUnauthorizedHandler(null);
      setReadOnly(false);
      bindIdentity();
      probe.current?.abort();
      probe.current = undefined;
      if (active.current.kind === 'app') active.current.local?.close();
    };
  }, [enter, lock, checkSession]);

  useEffect(() => {
    if (gate.kind !== 'app' && gate.kind !== 'unreachable') return;
    const resume = (event?: Event) => {
      if (!document.hidden || event?.type==='online') void checkSession(!!event && event.type !== 'atlas:unreachable');
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        enter({ kind: 'checking' });
        void checkSession();
      }
    };
    window.addEventListener('pageshow', restore);
    for (const name of ['online', 'offline', 'atlas:unreachable']) window.addEventListener(name, resume);
    document.addEventListener('visibilitychange', resume);
    const timer = window.setInterval(resume, 30000);
    return () => {
      window.removeEventListener('pageshow', restore);
      for (const name of ['online', 'offline', 'atlas:unreachable']) window.removeEventListener(name, resume);
      document.removeEventListener('visibilitychange', resume);
      window.clearInterval(timer);
    };
  }, [gate, checkSession, enter]);

  return { gate, enter, signOut, checkSession };
}
