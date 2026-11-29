import { useId, useState } from 'react';
import { COLLECTION_STATUSES, STATUS_LABELS, type CollectionStatus, type Filters } from '../types';
import {
  RATING_OPTIONS,
  sameGenre,
  toggleGenre,
  visibleGenres,
  type Facets,
} from '../filterModel';

interface Props {
  filters: Filters;
  facets: Facets;
  total: number;
  onChange: (patch: Partial<Filters>) => void;
}

const toggleStatus = (f: Filters, s: CollectionStatus) =>
  f.status.includes(s) ? f.status.filter((x) => x !== s) : [...f.status, s];

function RatingControl({ filters, onChange }: Pick<Props, 'filters' | 'onChange'>) {
  // An unusual value from a hand-edited URL (e.g. 7) is shown as its own pressed option.
  const options = RATING_OPTIONS.some((o) => o.value === filters.minRating)
    ? RATING_OPTIONS
    : [...RATING_OPTIONS, { value: filters.minRating, label: `${filters.minRating}+` }];
  return (
    <div className="segmented" role="group" aria-label="Minimum rating">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          aria-pressed={filters.minRating === o.value}
          onClick={() => onChange({ minRating: o.value })}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Sidebar filters (desktop): checkboxes and radios, applied instantly. */
export function SidebarFilters({ filters, facets, total, onChange }: Props) {
  const name = useId();
  const [showAll, setShowAll] = useState(false);
  const genres = visibleGenres(facets.genres, filters.genre, showAll);
  const canExpand = facets.genres.length > genres.length || showAll;
  // A platform from the URL that is not in the collection stays visible so it can be unselected.
  const platforms =
    filters.platform && !facets.platforms.some((p) => p.name === filters.platform)
      ? [{ name: filters.platform, count: 0 }, ...facets.platforms]
      : facets.platforms;

  return (
    <>
      <fieldset className="filter-group">
        <legend>Status</legend>
        <div className="filter-list">
          {COLLECTION_STATUSES.map((s) => (
            <label className="check" key={s}>
              <input type="checkbox" checked={filters.status.includes(s)} onChange={() => onChange({ status: toggleStatus(filters, s) })} />
              <span className="dot" style={{ ['--dot' as string]: `var(--${s})` }} aria-hidden="true" />
              {STATUS_LABELS[s]}
              <span className="n">{facets.status[s]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {platforms.length > 0 && (
        <fieldset className="filter-group">
          <legend>Platform</legend>
          <div className="filter-list">
            <label className="check">
              <input type="radio" name={name} checked={!filters.platform} onChange={() => onChange({ platform: '' })} />
              All platforms<span className="n">{total}</span>
            </label>
            {platforms.map((p) => (
              <label className="check" key={p.name}>
                <input type="radio" name={name} checked={filters.platform === p.name} onChange={() => onChange({ platform: p.name })} />
                {p.name}
                <span className="n">{p.count}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="filter-group">
        <legend>Minimum rating</legend>
        <div className="filter-rating">
          <RatingControl filters={filters} onChange={onChange} />
        </div>
      </fieldset>
      {genres.length > 0 && (
        <fieldset className="filter-group">
          <legend>Genre</legend>
          <div className="filter-list">
            {genres.map((g) => (
              <label className="check" key={g.name}>
                <input
                  type="checkbox"
                  checked={filters.genre.some((s) => sameGenre(s, g.name))}
                  onChange={() => onChange({ genre: toggleGenre(filters.genre, g.name) })}
                />
                {g.name}
                <span className="n">{g.count}</span>
              </label>
            ))}
            {canExpand && (
              <button type="button" className="btn btn-ghost btn-sm filter-more" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer genres' : `Show all ${facets.genres.length} genres`}
              </button>
            )}
          </div>
        </fieldset>
      )}
    </>
  );
}

/** Phone filters (inside the bottom sheet): large toggle chips. */
export function SheetFilters({ filters, facets, total, onChange }: Props) {
  const [showAll, setShowAll] = useState(false);
  const genres = visibleGenres(facets.genres, filters.genre, showAll);
  const canExpand = facets.genres.length > genres.length || showAll;
  const platforms =
    filters.platform && !facets.platforms.some((p) => p.name === filters.platform)
      ? [{ name: filters.platform, count: 0 }, ...facets.platforms]
      : facets.platforms;

  return (
    <>
      <div className="grp" role="group" aria-label="Status">
        <span aria-hidden="true">Status</span>
        <div className="chips">
          {COLLECTION_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={filters.status.includes(s)}
              onClick={() => onChange({ status: toggleStatus(filters, s) })}
            >
              {STATUS_LABELS[s]}
              <span className="chip-n">{facets.status[s]}</span>
            </button>
          ))}
        </div>
      </div>
      {platforms.length > 0 && (
        <div className="grp" role="group" aria-label="Platform">
          <span aria-hidden="true">Platform</span>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={!filters.platform} onClick={() => onChange({ platform: '' })}>
              All<span className="chip-n">{total}</span>
            </button>
            {platforms.map((p) => (
              <button
                key={p.name}
                type="button"
                className="chip"
                aria-pressed={filters.platform === p.name}
                onClick={() => onChange({ platform: p.name })}
              >
                {p.name}
                <span className="chip-n">{p.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {facets.genres.length > 0 && (
        <div className="grp" role="group" aria-label="Genre">
          <span aria-hidden="true">Genre</span>
          <div className="chips">
            {genres.map((g) => (
              <button
                key={g.name}
                type="button"
                className="chip"
                aria-pressed={filters.genre.some((s) => sameGenre(s, g.name))}
                onClick={() => onChange({ genre: toggleGenre(filters.genre, g.name) })}
              >
                {g.name}
                <span className="chip-n">{g.count}</span>
              </button>
            ))}
            {canExpand && (
              <button type="button" className="chip" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Fewer genres' : `All ${facets.genres.length} genres…`}
              </button>
            )}
          </div>
        </div>
      )}
      <div className="grp">
        <span aria-hidden="true">Minimum rating</span>
        <RatingControl filters={filters} onChange={onChange} />
      </div>
    </>
  );
}
