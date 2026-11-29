import { useEffect, useState } from 'react';
import { useDebounced } from '../hooks';
import { SORT_FIELDS, SORT_LABELS, STATUSES, STATUS_LABELS, type Filters } from '../types';
import { DEFAULT_FILTERS } from '../url';

export function Toolbar({
  filters,
  platforms,
  onChange,
}: {
  filters: Filters;
  platforms: string[];
  onChange: (patch: Partial<Filters>) => void;
}) {
  const [q, setQ] = useState(filters.q);
  const debouncedQ = useDebounced(q, 300);
  const [open, setOpen] = useState(false);

  // Push the debounced search text into the filters.
  useEffect(() => {
    if (debouncedQ !== filters.q) onChange({ q: debouncedQ });
  }, [debouncedQ]);

  // Keep the input in sync when filters change externally (back/forward, reset).
  useEffect(() => {
    setQ((cur) => (cur === filters.q ? cur : filters.q));
  }, [filters.q]);

  const toggleStatus = (s: (typeof STATUSES)[number]) =>
    onChange({
      status: filters.status.includes(s) ? filters.status.filter((x) => x !== s) : [...filters.status, s],
    });

  const activeCount =
    (filters.platform ? 1 : 0) + (filters.status.length ? 1 : 0) + (filters.minRating != null ? 1 : 0);
  const platformOptions =
    filters.platform && !platforms.includes(filters.platform) ? [filters.platform, ...platforms] : platforms;

  return (
    <div className="toolbar">
      <div className="toolbar-row">
        <input
          className="search-input"
          type="search"
          placeholder="Search titles and notes…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search collection"
        />
        <button
          type="button"
          className={`btn filters-toggle ${activeCount ? 'has-active' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          Filters{activeCount ? ` (${activeCount})` : ''}
        </button>
        <div className="view-toggle" role="group" aria-label="View">
          <button
            type="button"
            className={`icon-btn ${filters.view === 'grid' ? 'active' : ''}`}
            onClick={() => onChange({ view: 'grid' })}
            aria-pressed={filters.view === 'grid'}
            title="Grid view"
          >
            ▦
          </button>
          <button
            type="button"
            className={`icon-btn ${filters.view === 'list' ? 'active' : ''}`}
            onClick={() => onChange({ view: 'list' })}
            aria-pressed={filters.view === 'list'}
            title="List view"
          >
            ☰
          </button>
        </div>
      </div>
      <div className={`toolbar-filters ${open ? 'open' : ''}`}>
        <label className="filter">
          <span>Platform</span>
          <select value={filters.platform} onChange={(e) => onChange({ platform: e.target.value })}>
            <option value="">All platforms</option>
            {platformOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <div className="filter">
          <span>Status</span>
          <div className="chips" role="group" aria-label="Status filter">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                className={`chip chip-${s} ${filters.status.includes(s) ? 'active' : ''}`}
                aria-pressed={filters.status.includes(s)}
                onClick={() => toggleStatus(s)}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
        <label className="filter">
          <span>Min rating</span>
          <select
            value={filters.minRating ?? ''}
            onChange={(e) => onChange({ minRating: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Any</option>
            {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
              <option key={n} value={n}>
                {n / 2}★ ({n}/10) & up
              </option>
            ))}
          </select>
        </label>
        <div className="filter">
          <span>Sort by</span>
          <div className="sort">
            <select
              value={filters.sort}
              onChange={(e) => onChange({ sort: e.target.value as Filters['sort'] })}
              aria-label="Sort field"
            >
              {SORT_FIELDS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABELS[s]}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              onClick={() => onChange({ order: filters.order === 'asc' ? 'desc' : 'asc' })}
              title={filters.order === 'asc' ? 'Ascending' : 'Descending'}
              aria-label={`Sort order: ${filters.order === 'asc' ? 'ascending' : 'descending'}`}
            >
              {filters.order === 'asc' ? '↑ Asc' : '↓ Desc'}
            </button>
          </div>
        </div>
        {(activeCount > 0 || filters.q) && (
          <button
            type="button"
            className="link-btn reset"
            onClick={() => {
              setQ('');
              onChange({
                q: '',
                platform: DEFAULT_FILTERS.platform,
                status: DEFAULT_FILTERS.status,
                minRating: DEFAULT_FILTERS.minRating,
              });
            }}
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
