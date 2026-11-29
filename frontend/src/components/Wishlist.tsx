import { Icon } from '../icons';
import { formatDate } from './GameDetail';
import { gameHref, onLinkClick, ShelfCover } from './ShelfParts';
import type { Game } from '../types';
import { isReleased } from '../wishlistModel';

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
                <span>{g.platform}</span>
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
