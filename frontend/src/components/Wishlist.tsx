import { Icon } from '../icons';
import { hasLongWord } from '../platformNames';
import { formatDate } from './GameDetail';
import { gameHref, onLinkClick, ShelfCover } from './ShelfParts';
import type { Console, Game } from '../types';
import { consoleName } from '../consoleModel';
import { formatEur } from '../money';
import { isReleased, type WishlistTab } from '../wishlistModel';
import { consoleHref, gamesLabel } from './ConsoleParts';
import { ConsoleMedia } from './ConsoleMedia';
import { useRef, type KeyboardEvent } from 'react';

export function Wishlist({
  games,
  onOpen,
  onGotIt,
  onRemove,
}: {
  games: Game[];
  onOpen: (g: Game) => void;
  onGotIt: (g: Game) => void;
  onRemove: (g: Game) => void;
}) {
  const now = new Date();
  return (
    <section className="w-grid" aria-label="Wishlist games">
      {games.map((g) => {
        const out = isReleased(g.releaseDate, now);
        return (
          <article className="w-card" key={g.id}>
            <a
              className="card-link"
              href={gameHref(g.id)}
              aria-label={`${g.title}, ${g.platform}`}
              onClick={(e) => onLinkClick(e, () => onOpen(g))}
            />
            <div className="w-cover">
              <ShelfCover game={g} />
            </div>
            <div className="w-body">
              <h3 className="card-title" title={g.title}>{g.title}</h3>
              <div className="card-meta">
                <span className={hasLongWord(g.platform) ? 'long-word' : undefined}>{g.platform}</span>
                <span className="sep" aria-hidden="true">·</span>
                <span>{formatDate(g.releaseDate) ?? 'TBA'}</span>
              </div>
              <span className={`avail ${out ? 'out' : 'tba'}`}>{out ? 'Out now' : 'Not released yet'}</span>
              {g.notes && <p className="w-note">“{g.notes}”</p>}
              <div className="w-actions">
                <button type="button" className="btn btn-sm" onClick={() => onGotIt(g)}>
                  <Icon name="check" className="icon-sm" />
                  I got it
                </button>
                <button type="button" className="icon-btn" aria-label={`Remove ${g.title} from wishlist`} onClick={() => onRemove(g)}>
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

/** Games | Consoles switch. A tablist: arrow keys move between the tabs, the count is part of each tab's name. */
export function WishlistTabs({ tab, games, consoles, onChange }: { tab: WishlistTab; games: number; consoles: number; onChange: (t: WishlistTab) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const tabs: { id: WishlistTab; label: string; n: number }[] = [
    { id: 'games', label: 'Games', n: games },
    { id: 'consoles', label: 'Consoles', n: consoles },
  ];
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[1] : tabs[tab === 'games' ? 1 : 0];
    onChange(next.id);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`#wl-tab-${next.id}`)?.focus());
  };
  return (
    <div className="segmented wtabs" role="tablist" aria-label="Wishlist type" ref={box} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`wl-tab-${t.id}`}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          aria-controls="wl-panel"
          tabIndex={tab === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
        >
          <Icon name={t.id === 'games' ? 'library' : 'console'} className="icon-sm" />
          {t.label}
          <span className="n" aria-hidden="true">{t.n}</span>
          <span className="sr-only">, {t.n}</span>
        </button>
      ))}
    </div>
  );
}

export function WishlistConsoles({
  items,
  onOpen,
  onGotIt,
  onRemove,
}: {
  items: Console[];
  onOpen: (c: Console) => void;
  onGotIt: (c: Console) => void;
  onRemove: (c: Console) => void;
}) {
  return (
    <section className="w-grid" aria-label="Wished consoles">
      {items.map((c) => {
        const name = consoleName(c);
        return (
          <article className="w-card is-console" key={c.id}>
            <a className="card-link" href={consoleHref(c.id)} aria-label={`${name}, wishlist`} onClick={(e) => onLinkClick(e, () => onOpen(c))} />
            <div className="w-cover"><ConsoleMedia console={c} /></div>
            <div className="w-body">
              <h3 className="card-title">{c.platform}{c.edition && <span className="ced"> {c.edition}</span>}</h3>
              <div className="card-meta">
                <span>{c.estimatedValue != null ? `Expected ${formatEur(c.estimatedValue)}` : 'No price yet'}</span>
              </div>
              <span className="avail tba">{c.gameCount > 0 ? `${gamesLabel(c.gameCount)} of yours already run on it` : 'No games for it yet'}</span>
              {c.notes && <p className="w-note">“{c.notes}”</p>}
              <div className="w-actions">
                <button type="button" className="btn btn-sm" onClick={() => onGotIt(c)}>
                  <Icon name="check" className="icon-sm" />
                  I got it
                </button>
                <button type="button" className="icon-btn" aria-label={`Remove ${name} from wishlist`} onClick={() => onRemove(c)}>
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
