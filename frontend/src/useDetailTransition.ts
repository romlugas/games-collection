import { useCallback, useLayoutEffect, useRef } from 'react';
import { level, play, DUR } from './motion';
import { gameHref, type RoutePath } from './url';
import { unfoldDetail } from './unfoldDetail';

type Kind = 'game' | 'console';
type Origin = { kind: Kind; id: number; path: RoutePath | null; playing: boolean; y: number; rowX: number };

function findLink({ kind, path, id, playing }: Origin) {
  if (kind === 'console') {
    const href = '?console=' + id + (path === '/wishlist' ? '#consoles' : '');
    return document.querySelector<HTMLElement>('#main a.card-link[href="' + href + '"]');
  }
  const href = 'a[href="' + gameHref(id, path === '/virtual' ? 'Steam' : undefined) + '"]';
  const area = playing ? '.np-row:not([hidden])' : ':is(.shelf-grid, table.games, .w-grid)';
  return document.querySelector<HTMLElement>('#main ' + area + ' ' + href)
    ?? document.querySelector<HTMLElement>('#main ' + href);
}

function measure<T extends Element>(node: T | null | undefined) {
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  return rect.width && rect.height ? { node, rect } : null;
}

function collection(kind: Kind, link: HTMLElement | null) {
  const list = measure(link?.closest<HTMLElement>('.library, .wishes, .hardware'));
  const card = link?.closest<HTMLElement>('.card, .np-card, .w-card, .ccard, tr');
  // Only the banner unfolds as a whole. The same game in the grid still shares its poster.
  const playing = card?.matches('.np-card') ?? false;
  const tile = kind === 'console' ? '.ctile, .cplate' : '.shelf-cover';
  const source = measure(playing ? card : card?.querySelector<HTMLElement>(tile));
  if (!list || !source || source.rect.bottom <= 0 || source.rect.top >= innerHeight) return null;
  // The illustration can be narrower than its tile to leave room for the menu.
  const art = kind === 'console' ? measure(source.node.querySelector<SVGSVGElement | HTMLImageElement>('.hardware-art')) : null;
  return { kind, list, source, art, playing };
}

function detail(kind: Kind) {
  const panel = measure(document.querySelector<HTMLElement>(kind === 'console' ? '#main .cdetail' : '#main .game-page'));
  const bar = measure(document.querySelector<HTMLElement>('#main .game-toolbar'));
  const selector = kind === 'console' ? '.console-hero .hardware-art, .console-hero .cplate' : '.game-poster .shelf-cover';
  const poster = measure(panel?.node.querySelector<HTMLElement | SVGSVGElement>(selector));
  if (!panel || !bar || !poster || poster.rect.bottom <= 0) return null;
  return { panel, bar, poster };
}

export type CollectionView = NonNullable<ReturnType<typeof collection>>;
export type DetailView = NonNullable<ReturnType<typeof detail>>;

// Measure before React replaces the route, then measure the destination after restoring scroll.
export function useDetailTransition(kind: Kind, path: RoutePath | null, currentId: number | null) {
  const origin = useRef<Origin | null>(null);
  const outgoing = useRef<CollectionView | DetailView | null>(null);
  const stop = useRef<(() => void) | undefined>();
  const prepare = useCallback((id: number | null, playing = false) => {
    stop.current?.();
    outgoing.current = null;
    const full = level() === 'full' && typeof Element.prototype.animate === 'function';
    if (currentId == null && id != null) {
      const rowX = kind === 'game' ? document.querySelector('#main .np-row')?.scrollLeft ?? 0 : 0;
      origin.current = { kind, id, path, playing, y: window.scrollY, rowX };
      if (full) outgoing.current = collection(kind, findLink(origin.current));
    } else if (id == null && origin.current?.id === currentId && full) {
      outgoing.current = detail(kind);
    }
  }, [kind, currentId, path]);

  useLayoutEffect(() => {
    const previous = outgoing.current;
    outgoing.current = null;
    const source = origin.current;
    const opening = currentId != null;
    let link: HTMLElement | null = null;
    if (opening) {
      if (window.scrollY) window.scrollTo(0, 0);
      if (source?.id !== currentId) origin.current = null;
    } else {
      origin.current = null;
      if (!source || path !== source.path) return;
      if (window.scrollY !== source.y) window.scrollTo(0, source.y);
      const row = document.querySelector('#main .np-row');
      if (row && source.rowX) row.scrollTo({ left: source.rowX, behavior: 'instant' });
      link = findLink(source);
      (link ?? document.getElementById('main'))?.focus({ preventScroll: true });
    }
    if (!source || source.path !== path || level() === 'off') return;
    const shelf = previous && ('list' in previous ? previous : collection(kind, link));
    const page = previous && ('panel' in previous ? previous : detail(kind));
    if (shelf && page && level() === 'full') {
      stop.current = unfoldDetail(shelf, page, opening, () => { stop.current = undefined; });
      return () => { stop.current?.(); stop.current = undefined; };
    }
    const main = document.getElementById('main');
    if (opening && kind === 'game') main?.setAttribute('data-detail-fade', '');
    let active = true;
    void play(main, [{ opacity: 0 }, { opacity: 1 }], DUR.exit).then(() => {
      if (active) main?.removeAttribute('data-detail-fade');
    });
    return () => {
      active = false;
      main?.removeAttribute('data-detail-fade');
      main?.getAnimations?.().forEach(a => { if (a.id === 'gc-motion') a.cancel(); });
    };
  }, [kind, currentId, path]);

  return { prepare, forget: () => { origin.current = null; } };
}
