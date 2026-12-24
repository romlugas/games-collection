import { preference } from '../identity';
import { useReadOnly } from '../offline/device';
import { shelfKey, type DisplayGame } from '../steam';
import { useLayoutEffect, useRef, useState } from 'react';
import { useFlipList } from '../useMotion';
import { STATUS_LABELS, type Game } from '../types';
import { Icon } from '../icons';
import { gameHref, onLinkClick, ShelfCover, timeAgo } from './ShelfParts';

const HIDE_KEY = 'gc.nowPlaying.hidden';

function readHidden(key: string): boolean {
  try {
    return window.localStorage.getItem(preference(key)) === '1';
  } catch {
    return false;
  }
}

/** "Now playing" row (ADR-1): games with progress playing or replaying, most recently updated first. */
export function NowPlaying({
  virtual = false,
  games,
  onOpen,
  onDone,
}: {
  virtual?: boolean;
  games: DisplayGame[];
  onOpen: (g: Game) => void;
  onDone: (g: Game) => void;
}) {
  const readOnly = useReadOnly();
  const key = virtual ? 'gc.virtual.nowPlaying.hidden' : HIDE_KEY;
  const [hidden, setHidden] = useState(() => readHidden(key));
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  useLayoutEffect(() => {
    const list = row.current;
    if (!list || hidden || games.length < 2) return;
    const measure = () => {
      const previous = list.scrollLeft > 1;
      const next = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
      setEdges(old => old.previous === previous && old.next === next ? old : { previous, next });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', measure);
    };
  }, [games.length, hidden]);

  const shift = (direction: number) => {
    const list = row.current;
    const card = list?.firstElementChild;
    if (!list || !card) return;
    list.scrollBy({ left: direction * (card.clientWidth + parseFloat(getComputedStyle(list).columnGap)) });
  };
  useFlipList(row, games.map(shelfKey).join(','));
  if (games.length === 0) return null;

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try {
      window.localStorage.setItem(preference(key), next ? '1' : '0');
    } catch {
      // Remembering is best effort.
    }
  };

  return (
    <section className="np" aria-labelledby="np-h">
      <div className="np-head">
        <h2 id="np-h" tabIndex={-1}>
          <Icon name="gamepad" />
          Now playing
        </h2>
        <span className="n">{games.length} {games.length === 1 ? 'game' : 'games'}</span>
        {!hidden && games.length > 1 && (edges.previous || edges.next) && (
          <div className="np-controls">
            <button type="button" className="icon-btn" aria-label="Previous game" disabled={!edges.previous} onClick={() => shift(-1)}><Icon name="chevron-left" /></button>
            <button type="button" className="icon-btn" aria-label="Next game" disabled={!edges.next} onClick={() => shift(1)}><Icon name="arrow-right" /></button>
          </div>
        )}
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={!hidden} aria-controls="np-row" onClick={toggle}>
          {hidden ? 'Show' : 'Hide'}
          <Icon name="chevron-down" className={`icon-sm np-chevron${hidden ? ' up' : ''}`} />
        </button>
      </div>
      <div
        className="np-row"
        id="np-row"
        ref={row}
        role="list"
        tabIndex={0}
        hidden={hidden}
        aria-label="Games you are playing, scroll sideways"
      >
        {games.map((g) => (
          <div className="np-card" role="listitem" key={shelfKey(g)} data-flip={shelfKey(g)}>
            <a
              className="card-link"
              href={gameHref(g.id, virtual ? g.store : undefined)}
              aria-label={`${g.title}, ${g.platform}, ${STATUS_LABELS[g.progress ?? 'unset']}`}
              onClick={(e) => onLinkClick(e, () => onOpen(g))}
            />
            <ShelfCover game={g} wide />
            <div className="np-meta">
              <div>
                <span className="np-platform">{g.platform}</span>
                <h3 className="card-title" title={g.title}>{g.title}</h3>
                <span className="np-progress">{g.progress === 'replaying' ? 'Replaying · ' : ''}Updated {timeAgo(g.updatedAt)}</span>
              </div>
              {!readOnly && (!virtual || g.store === 'Steam') && <button type="button" className="btn btn-sm" aria-label={`Done · Mark ${g.title} as completed`} onClick={() => onDone(g)}>
                <Icon name="check" className="icon-sm" />
                <span className="btn-text">Done</span>
              </button>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
