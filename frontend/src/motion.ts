import { preference } from './identity';
// Motion helper (ROM-75 / ROM-81): level(), play(), flip() on the Web Animations API. No library.
// Only transform and opacity are animated. The level is a per-device setting (localStorage `gc.motion`)
// applied as <html data-motion="reduced|off">; Full is the default and means "no attribute".
// It never follows the OS reduced-motion preference: only the user's choice counts.

export type MotionLevel = 'full' | 'reduced' | 'off';

export const MOTION_KEY = 'gc.motion';
export const MOTION_LEVELS: MotionLevel[] = ['full', 'reduced', 'off'];

export const DUR = { fast: 120, base: 200, slow: 280, exit: 150 } as const;
export const EASE = {
  out: 'cubic-bezier(.2,.8,.2,1)',
  in: 'cubic-bezier(.4,0,1,1)',
  move: 'cubic-bezier(.4,0,.2,1)',
} as const;

const isLevel = (v: unknown): v is MotionLevel => v === 'full' || v === 'reduced' || v === 'off';

/** The stored choice, or Full when nothing (valid) is stored. */
export function readMotion(): MotionLevel {
  try {
    const v = localStorage.getItem(preference(MOTION_KEY));
    return isLevel(v) ? v : 'full';
  } catch {
    return 'full';
  }
}

/** Sets `<html data-motion>` (Full removes it). Takes effect at once. */
export function applyMotion(l: MotionLevel) {
  const root = document.documentElement;
  if (l === 'full') root.removeAttribute('data-motion');
  else root.setAttribute('data-motion', l);
}

export function storeMotion(l: MotionLevel) {
  try {
    localStorage.setItem(preference(MOTION_KEY), l);
  } catch {
    /* storage unavailable: the choice lasts for this page view only */
  }
}

/** The level in force right now (what the DOM says, so it is the same as what the CSS sees). */
export function level(): MotionLevel {
  const v = document.documentElement.getAttribute('data-motion');
  return v === 'reduced' || v === 'off' ? v : 'full';
}

/** How long an exiting dialog, sheet or toast stays mounted: 0 in Off. */
export const exitDelay = () => (level() === 'off' ? 0 : DUR.exit);

type Frames = Keyframe[];

/** Reduced keeps opacity only; Off plays nothing. Resolves when done (or at once when skipped). */
export function play(
  el: Element | null | undefined,
  frames: Frames,
  duration: number,
  easing: string = EASE.out,
  delay = 0,
  fill: FillMode = 'backwards',
): Promise<void> {
  const lv = level();
  if (!el || lv === 'off' || typeof el.animate !== 'function') return Promise.resolve();
  if (lv === 'reduced') {
    frames = frames.map((f) => ('opacity' in f ? { opacity: f.opacity } : {}));
    if (!frames.some((f) => 'opacity' in f)) return Promise.resolve();
    duration = Math.min(duration, DUR.base);
  }
  const a = el.animate(frames, { duration, easing, delay, fill });
  a.id = 'gc-motion';
  return a.finished.then(
    () => undefined,
    () => undefined,
  );
}

export const FLIP_MAX_ITEMS = 150;
export const STAGGER_MAX = 10;
export const STAGGER_STEP = 30;

interface Spot {
  x: number;
  y: number;
  /** Size recorded while the node is attached: a removed node reports 0 x 0 by the time we need it. */
  w: number;
  h: number;
}

/** Position of an element relative to its container's content box, independent of page scroll. */
function spot(el: Element, box: DOMRect, c: Element): Spot {
  const r = el.getBoundingClientRect();
  return { x: r.left - box.left + c.scrollLeft, y: r.top - box.top + c.scrollTop, w: r.width, h: r.height };
}

export function cancelMotion(scope: Element) {
  if (typeof scope.getAnimations !== 'function') return;
  scope.getAnimations({ subtree: true }).forEach((a) => {
    if (a.id === 'gc-flip' || a.id === 'gc-motion') a.cancel();
  });
}

/**
 * FLIP: record positions, run `mutate` (a synchronous DOM change), then glide each moved child from its old
 * place. Full glides (280 ms); Reduced fades moved children in (200 ms); Off does nothing. A new call first
 * cancels animations still running, so it starts from the current state.
 */
export function flip(container: HTMLElement, mutate: () => void) {
  cancelMotion(container);
  const lv = level();
  if (lv === 'off' || typeof container.animate !== 'function') {
    mutate();
    return;
  }
  const first = new Map<Element, DOMRect>();
  Array.from(container.children).forEach((el) => first.set(el, el.getBoundingClientRect()));
  mutate();
  Array.from(container.children).forEach((el) => {
    const f = first.get(el);
    if (!f || f.width === 0) return;
    const l = el.getBoundingClientRect();
    const dx = f.left - l.left;
    const dy = f.top - l.top;
    if (!dx && !dy) return;
    const a =
      lv === 'full'
        ? el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: DUR.slow, easing: EASE.move })
        : el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.out });
    a.id = 'gc-flip';
  });
}

export interface FlipMemory {
  spots: Map<string, Spot>;
  nodes: Map<string, HTMLElement>;
  width: number;
}

export const newFlipMemory = (): FlipMemory => ({ spots: new Map(), nodes: new Map(), width: 0 });

const nearViewport = (r: DOMRect) => r.bottom > -window.innerHeight && r.top < window.innerHeight * 2;

/**
 * React flavour of FLIP, called from a layout effect after the list changed. `items` maps game id to its
 * element. Compares with the positions remembered from the last call (`mem`): moved items glide, new ones
 * fade in (the first 10 staggered), removed ones leave as a short-lived clone. Cards far from the viewport
 * and lists above FLIP_MAX_ITEMS are not animated. Does nothing in Off.
 */
export function flipItems(container: HTMLElement, items: Map<string, HTMLElement>, mem: FlipMemory, opts: { enter?: boolean; ghosts?: boolean } = {}) {
  const { enter = true, ghosts = true } = opts;
  cancelMotion(container);
  const lv = level();
  const box = container.getBoundingClientRect();
  const now = new Map<string, Spot>();
  items.forEach((el, key) => now.set(key, spot(el, box, container)));
  const prevSpots = mem.spots;
  const prevNodes = mem.nodes;
  const sameWidth = Math.abs(mem.width - box.width) < 1;
  mem.spots = now;
  mem.nodes = new Map(items);
  mem.width = box.width;

  if (lv === 'off' || prevSpots.size === 0 || !sameWidth || items.size > FLIP_MAX_ITEMS || typeof container.animate !== 'function') return;

  let order = 0;
  items.forEach((el, key) => {
    const to = now.get(key)!;
    const from = prevSpots.get(key);
    if (!nearViewport(el.getBoundingClientRect())) return;
    let a: Animation | undefined;
    if (!from) {
      if (!enter) return;
      // New card: fade in (and settle from 96 % in Full).
      const delay = Math.min(order++, STAGGER_MAX) * STAGGER_STEP;
      const frames: Keyframe[] = lv === 'full' ? [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }];
      a = el.animate(frames, { duration: DUR.base + 40, easing: EASE.out, delay, fill: 'backwards' });
    } else {
      const dx = from.x - to.x;
      const dy = from.y - to.y;
      if (!dx && !dy) return;
      a =
        lv === 'full'
          ? el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: DUR.slow, easing: EASE.move })
          : el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.out });
    }
    a.id = 'gc-flip';
  });

  // Removed cards leave as a clone drawn where they were, so the real list can close the gap at once.
  if (!ghosts) return;
  prevNodes.forEach((node, key) => {
    if (items.has(key)) return;
    const from = prevSpots.get(key);
    if (!from) return;
    const left = box.left + from.x - container.scrollLeft;
    const top = box.top + from.y - container.scrollTop;
    const { w, h } = from;
    if (!w || top + h < -window.innerHeight || top > window.innerHeight * 2) return;
    const ghost = node.cloneNode(true) as HTMLElement;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.setAttribute('inert', '');
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    Object.assign(ghost.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px`, margin: '0', zIndex: '40', pointerEvents: 'none' });
    document.body.appendChild(ghost);
    const frames: Keyframe[] = lv === 'full' ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }] : [{ opacity: 1 }, { opacity: 0 }];
    const a = ghost.animate(frames, { duration: DUR.exit, easing: EASE.in, fill: 'forwards' });
    const done = () => ghost.remove();
    a.finished.then(done, done);
  });
}
