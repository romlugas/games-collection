import { useCallback, useLayoutEffect, useRef } from 'react';
import { level, play, DUR } from './motion';
import type { RoutePath } from './url';
import { unfoldGame } from './unfoldGame';

type Origin = { id: number; path: RoutePath | null; playing: boolean; y: number; rowX: number };

function findLink({ id, playing }: Origin) {
  const href = 'a[href="?game=' + id + '"]';
  const area = playing ? '.np-row:not([hidden])' : ':is(.shelf-grid, table.games, .w-grid)';
  return document.querySelector<HTMLElement>('#main ' + area + ' ' + href)
    ?? document.querySelector<HTMLElement>('#main ' + href);
}

function measure(node: HTMLElement | null | undefined) {
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  return rect.width && rect.height ? { node, rect } : null;
}

function collection(link: HTMLElement | null) {
  const list = measure(link?.closest<HTMLElement>('.library, .wishes'));
  const card = link?.closest<HTMLElement>('.card, .np-card, .w-card, tr');
  // Only the banner unfolds as a whole. The same game in the grid still shares its poster.
  const playing = card?.matches('.np-card') ?? false;
  const source = measure(playing ? card : card?.querySelector<HTMLElement>('.shelf-cover'));
  if (!list || !source || source.rect.bottom <= 0 || source.rect.top >= innerHeight) return null;
  return { list, source, playing };
}

function detail() {
  const panel = measure(document.querySelector<HTMLElement>('#main .game-page'));
  const bar = measure(document.querySelector<HTMLElement>('#main .game-toolbar'));
  const poster = measure(panel?.node.querySelector<HTMLElement>('.game-poster .shelf-cover'));
  if (!panel || !bar || !poster || poster.rect.bottom <= 0) return null;
  return { panel, bar, poster };
}

export type CollectionView = NonNullable<ReturnType<typeof collection>>;
export type DetailView = NonNullable<ReturnType<typeof detail>>;

// Measure before React replaces the route, then measure the destination after restoring scroll.
export function useGameTransition(path: RoutePath | null, gameId: number | null) {
  const origin = useRef<Origin | null>(null);
  const outgoing = useRef<CollectionView | DetailView | null>(null);
  const stop = useRef<(() => void) | undefined>();
  const prepareGame = useCallback((id: number | null, playing = false) => {
    stop.current?.();
    outgoing.current = null;
    const full = level() === 'full' && typeof Element.prototype.animate === 'function';
    if (gameId == null && id != null) {
      const rowX = document.querySelector('#main .np-row')?.scrollLeft ?? 0;
      origin.current = { id, path, playing, y: window.scrollY, rowX };
      if (full) outgoing.current = collection(findLink(origin.current));
    } else if (id == null && origin.current?.id === gameId && full) {
      outgoing.current = detail();
    }
  }, [gameId, path]);

  useLayoutEffect(() => {
    const previous = outgoing.current;
    outgoing.current = null;
    const source = origin.current;
    const opening = gameId != null;
    let link: HTMLElement | null = null;
    if (opening) {
      if (window.scrollY) window.scrollTo(0, 0);
      if (source?.id !== gameId) origin.current = null;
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
    const shelf = previous && ('list' in previous ? previous : collection(link));
    const game = previous && ('panel' in previous ? previous : detail());
    if (shelf && game && level() === 'full') {
      stop.current = unfoldGame(shelf, game, opening, () => { stop.current = undefined; });
      return () => { stop.current?.(); stop.current = undefined; };
    }
    const main = document.getElementById('main');
    void play(main, [{ opacity: 0 }, { opacity: 1 }], DUR.exit);
    return () => main?.getAnimations?.().forEach(a => { if (a.id === 'gc-motion') a.cancel(); });
  }, [gameId, path]);

  return { prepareGame, forgetGame: () => { origin.current = null; } };
}
