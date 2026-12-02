import { useRef, useState } from 'react';
import { useFlipList } from '../useMotion';
import type { Game } from '../types';
import { Icon } from '../icons';
import { gameHref, onLinkClick, ShelfCover, StatusChip, timeAgo } from './ShelfParts';

const HIDE_KEY = 'gc.nowPlaying.hidden';

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

/** "Now playing" row (ADR-1): games with status playing, most recently updated first. */
export function NowPlaying({
  games,
  onOpen,
  onDone,
}: {
  games: Game[];
  onOpen: (g: Game) => void;
  onDone: (g: Game) => void;
}) {
  const [hidden, setHidden] = useState(readHidden);
  const row = useRef<HTMLDivElement>(null);
  useFlipList(row, games.map((g) => g.id).join(','));
  if (games.length === 0) return null;

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try {
      window.localStorage.setItem(HIDE_KEY, next ? '1' : '0');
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
          <article className="np-card" role="listitem" key={g.id} data-flip={g.id}>
            <a
              className="card-link"
              href={gameHref(g.id)}
              aria-label={`${g.title}, ${g.platform}, Playing`}
              onClick={(e) => onLinkClick(e, () => onOpen(g))}
            />
            <StatusChip status={g.status} />
            <ShelfCover game={g} wide />
            <div className="np-meta">
              <div>
                <h3 className="card-title" style={{ WebkitLineClamp: 1 }} title={g.title}>{g.title}</h3>
                <span className="np-progress">{g.platform} · updated {timeAgo(g.updatedAt)}</span>
              </div>
              <button type="button" className="btn btn-sm" aria-label={`Mark ${g.title} as completed`} onClick={() => onDone(g)}>
                <Icon name="check" className="icon-sm" />
                <span className="btn-text">Done</span>
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
