import { useState } from 'react';
import { COLLECTION_STATUSES, STATUS_LABELS, type Filters } from '../types';
import { platformOptions, sameGenre, toggleGenre, toggleStatus, visibleGenres, type Facets } from '../filterModel';

interface Props {
  filters: Filters;
  facets: Facets;
  total: number;
  onChange: (patch: Partial<Filters>) => void;
}

/** Phone filters (inside the bottom sheet): large toggle chips. */
export function SheetFilters({ filters, facets, total, onChange }: Props) {
  const [showAll, setShowAll] = useState(false);
  const genres = visibleGenres(facets.genres, filters.genre, showAll);
  const canExpand = facets.genres.length > genres.length || showAll;
  const platforms = platformOptions(facets.platforms, filters.platform);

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
              onClick={() => onChange({ status: toggleStatus(filters.status, s) })}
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
    </>
  );
}
