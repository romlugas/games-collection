import type { Game } from '../types';
import { Cover } from './Cover';
import { Stars } from './Stars';
import { StatusBadge } from './StatusBadge';

export function Collection({
  games,
  view,
  onOpen,
}: {
  games: Game[];
  view: 'grid' | 'list';
  onOpen: (g: Game) => void;
}) {
  if (view === 'list') {
    return (
      <ul className="game-list">
        {games.map((g) => (
          <li key={g.id}>
            <button type="button" className="game-row" onClick={() => onOpen(g)}>
              <Cover src={g.coverUrl} title={g.title} className="cover-row" />
              <span className="game-row-title">
                <strong>{g.title}</strong>
                <span className="muted">
                  {g.platform}
                  {g.releaseDate && ` · ${g.releaseDate.slice(0, 4)}`}
                </span>
              </span>
              <StatusBadge status={g.status} />
              <span className="game-row-rating">
                <Stars rating={g.rating} size="sm" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="game-grid">
      {games.map((g) => (
        <li key={g.id}>
          <button type="button" className="game-card" onClick={() => onOpen(g)}>
            <div className="game-card-cover">
              <Cover src={g.coverUrl} title={g.title} />
              <StatusBadge status={g.status} />
            </div>
            <div className="game-card-body">
              <strong className="game-card-title" title={g.title}>
                {g.title}
              </strong>
              <span className="muted">{g.platform}</span>
              <Stars rating={g.rating} size="sm" />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
