import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { applyMotion, DUR, EASE, exitDelay, play, flipItems, MOTION_KEY, newFlipMemory, readMotion, storeMotion, type MotionLevel } from './motion';

/** The "Animations" setting: stored per device, applied to <html data-motion> at once, never follows the OS. */
export function useMotionSetting() {
  const [mode, setMode] = useState<MotionLevel>(readMotion);

  useEffect(() => {
    applyMotion(mode);
  }, [mode]);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === MOTION_KEY) setMode(readMotion());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const set = useCallback((next: MotionLevel) => {
    applyMotion(next); // before React re-renders, so the very next paint already uses it
    storeMotion(next);
    setMode(next);
  }, []);

  return { mode, set };
}

/**
 * Exit state for a dialog, sheet or toast. `close()` flips `closing` (the component adds `.is-closing`, which
 * plays the exit animation and stops catching clicks) and calls `onClose` about 150 ms later. In Off it calls
 * `onClose` at once. If the parent keeps the component mounted (it refused to close), the closing state resets.
 */
export function useExit(onClose: () => void, enabled = true) {
  const [closing, setClosing] = useState(false);
  const cb = useRef(onClose);
  cb.current = onClose;
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = useCallback(() => {
    if (busy.current) return;
    const ms = enabled ? exitDelay() : 0;
    if (!ms) {
      cb.current();
      return;
    }
    busy.current = true;
    setClosing(true);
    timer.current = window.setTimeout(() => {
      cb.current();
      busy.current = false;
      setClosing(false);
    }, ms);
  }, [enabled]);

  return { closing, close };
}

/**
 * FLIP for a keyed list. Mark each item element with `data-flip="<id>"`; whenever `signature` changes
 * (the ordered ids), the container animates what moved, appeared or left. See flipItems in motion.ts.
 */
export function useFlipList(container: RefObject<HTMLElement>, signature: string, opts?: { enter?: boolean; ghosts?: boolean }) {
  const memory = useRef(newFlipMemory());
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const items = new Map<string, HTMLElement>();
    el.querySelectorAll<HTMLElement>(':scope > [data-flip]').forEach((n) => items.set(n.dataset.flip!, n));
    flipItems(el, items, memory.current, opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, signature]);
}

/** Plays `frames` on the element each time `value` changes (not on the first render). Skipped in Off. */
export function usePlayOnChange<T>(el: RefObject<Element>, value: T, frames: Keyframe[], duration: number = DUR.base + 0, easing: string = EASE.out) {
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    void play(el.current, frames, duration, easing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
