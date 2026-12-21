import { useLayoutEffect, useRef } from 'react';

const cards = '.card, .np-card, .ccard, .w-card, table.games tbody tr';
const percent = (n: number) => Math.min(100, Math.max(0, n * 100)) + '%';

/** Share pointer tracking across game and console cards, including both wishlists. */
export function useCardHalo(enabled: boolean) {
  const main = useRef<HTMLElement>(null);
  // Clear the outgoing card before it is painted as the detail transition backdrop.
  useLayoutEffect(() => {
    const root = main.current;
    if (!root || !enabled) return;
    let active: HTMLElement | null = null;
    let frame = 0;
    let x = 0, y = 0;

    function clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      active?.removeAttribute('data-lit');
      active = null;
    }

    // Hit-test once per frame, also when the shelf scrolls under a stationary pointer.
    function paint() {
      frame = 0;
      const card = document.elementFromPoint(x, y)?.closest<HTMLElement>(cards);
      const layer = card?.querySelector<HTMLElement>('.card-link, .thumb');
      if (!card || !layer || !root?.contains(card)) return clear();
      if (active !== layer) {
        active?.removeAttribute('data-lit');
        active = layer;
        layer.setAttribute('data-lit', '');
      }
      if (document.documentElement.hasAttribute('data-motion')) return;
      // List rows map their full width and height onto the thumbnail.
      const box = card.getBoundingClientRect();
      layer.style.setProperty('--halo-x', percent((x - box.left) / box.width));
      layer.style.setProperty('--halo-y', percent((y - box.top) / box.height));
    }
    function schedule() {
      if (!frame && !root?.hasAttribute('data-unfold')) frame = requestAnimationFrame(paint);
    }
    function move(e: PointerEvent) {
      const penHover = e.pointerType === 'pen' && e.buttons === 0 && e.pressure === 0;
      if (e.pointerType !== 'mouse' && !penHover) return clear();
      x = e.clientX;
      y = e.clientY;
      schedule();
    }
    function scroll() {
      if (active) schedule();
    }

    // A hovering pen can enter range over a card without a click or lateral movement.
    root.addEventListener('pointerover', move);
    root.addEventListener('pointerdown', move);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerleave', clear);
    root.addEventListener('pointercancel', clear);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('blur', clear);
    return () => {
      clear();
      root.removeEventListener('pointerover', move);
      root.removeEventListener('pointerdown', move);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', clear);
      root.removeEventListener('pointercancel', clear);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('blur', clear);
    };
  }, [enabled]);
  return main;
}
