import { duration, shelfKey, type DisplayGame } from '../steam';
import { useRef } from 'react';
import { useFlipList } from '../useMotion';
import type { Game, SortField, Order, Progress } from '../types';
import { Icon } from '../icons';
import { hasLongWord } from '../platformNames';
import { gameHref, onLinkClick, QuickMenu, Rating, ShelfCover, StatusChip } from './ShelfParts';
import { STATUS_LABELS } from '../types';

interface Props {
  virtual?: boolean;
  games: DisplayGame[];
  view: 'grid' | 'list';
  sort: SortField;
  order: Order;
  onSort: (field: SortField) => void;
  onOpen: (g: Game) => void;
  onStatus: (g: Game, s: Progress | 'wishlist') => void;
}

const year = (d: string | null) => (d ? d.slice(0, 4) : '');
const addedFmt = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};
const label = (g: Game) => `${g.title}, ${g.platform}, ${g.progress ? STATUS_LABELS[g.progress] : 'Status not set'}`;

export function Collection(props: Props) {
  return props.view === 'list' ? <GameTable {...props} /> : <GameGrid {...props} />;
}

function GameGrid({ games, onOpen, onStatus, virtual }: Props) {
  const box = useRef<HTMLElement>(null);
  useFlipList(box, games.map(shelfKey).join(','));
  return (
    <section className="shelf-grid" aria-label="Games" ref={box}>
      {games.map((g) => (
        <article className="card" key={shelfKey(g)} data-flip={shelfKey(g)}>
          <a className="card-link" href={gameHref(g.id, virtual ? g.store : undefined)} aria-label={label(g)} onClick={(e) => onLinkClick(e, () => onOpen(g))} />
          <ShelfCover game={g} />
          {g.progress && <StatusChip status={g.progress} />}
          <div className="card-body">
            <h3 className="card-title" title={g.title}>{g.title}</h3>
            {virtual && (
              <span className="steam-playtime">
                <span className="steam-badge">{g.store}</span>
                {duration(g.minutes ?? null)}
              </span>
            )}
            <div className="card-meta">
              <span className={hasLongWord(g.platform) ? 'long-word' : undefined}>{g.platform}</span>
              {g.releaseDate && (
                <>
                  <span className="sep" aria-hidden="true">·</span>
                  <span>{year(g.releaseDate)}</span>
                </>
              )}
            </div>
            <div className="card-tools">
              <div><Rating rating={g.rating} /></div>
              {(!virtual || g.store === 'Steam') && <QuickMenu virtual={!!virtual} game={g} onStatus={onStatus} onOpen={onOpen} />}
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}

const COLUMNS: { field: SortField | null; label: string }[] = [
  { field: 'title', label: 'Title' },
  { field: 'platform', label: 'Platform' },
  { field: 'status', label: 'Status' },
  { field: 'rating', label: 'Rating' },
  { field: null, label: 'Genres' },
  { field: 'releaseDate', label: 'Released' },
  { field: 'createdAt', label: 'Added' },
];

const SORT_NAMES: Partial<Record<SortField, string>> = {
  title: 'title', platform: 'platform', status: 'status', rating: 'rating',
  releaseDate: 'release date', createdAt: 'date added', updatedAt: 'last update',
};

function GameTable({ games, sort, order, onSort, onOpen, onStatus, virtual }: Props) {
  const body = useRef<HTMLTableSectionElement>(null);
  useFlipList(body, games.map(shelfKey).join(','), { ghosts: false });
  return (
    <div className="table-wrap">
      <table className="games">
        <caption className="sr-only">
          Games in your collection, sorted by {SORT_NAMES[sort] ?? sort}, {order === 'asc' ? 'ascending' : 'descending'}
        </caption>
        <thead>
          <tr>
            {COLUMNS.map((c) => {
              const active = c.field === sort;
              return (
                <th
                  key={c.label}
                  scope="col"
                  className={`col-${c.label.toLowerCase()}`}
                  aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : c.field ? 'none' : undefined}
                >
                  {c.field ? (
                    <button type="button" onClick={() => onSort(c.field as SortField)}>
                      {c.label}
                      {active && <Icon name={order === 'asc' ? 'arrow-up' : 'arrow-down'} className="icon-sm" />}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
            <th scope="col" className="col-actions"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody ref={body}>
          {games.map((g) => (
            <tr key={shelfKey(g)} data-flip={shelfKey(g)}>
              <td>
                <div className="title-cell">
                  <div className="thumb"><ShelfCover game={g} /></div>
                  <div className="title-info">
                    <a href={gameHref(g.id, virtual ? g.store : undefined)} onClick={(e) => onLinkClick(e, () => onOpen(g))}>{g.title}</a>
                    <span className="row-meta">
                      <span className="row-platform">{g.platform}<span className="row-status"> · {STATUS_LABELS[g.progress ?? 'unset']}</span></span>
                      {virtual && <span className="steam-badge">{g.store}</span>}
                    </span>
                  </div>
                </div>
              </td>
              <td className="col-platform">{g.platform}{virtual && <small className="muted"> · {duration(g.minutes ?? null)}</small>}</td>
              <td className="col-status"><StatusChip status={g.progress ?? 'unset'} /></td>
              <td className="num col-rating"><Rating rating={g.rating} showNumber /></td>
              <td className="genres col-genres">{g.genres.join(', ')}</td>
              <td className="num col-released">{year(g.releaseDate)}</td>
              <td className="num col-added">{addedFmt(g.createdAt)}</td>
              <td className="col-actions">{(!virtual || g.store === 'Steam') && <QuickMenu virtual={!!virtual} game={g} onStatus={onStatus} onOpen={onOpen} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
