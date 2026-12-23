import { useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import { genreOptions, platformOptions, sameGenre, toggleGenre, toggleStatus, type Facets } from '../filterModel';
import { COLLECTION_STATUSES, STATUS_LABELS, type Filters } from '../types';
import { SortMenu } from './SortMenu';
import { useListbox } from './useListbox';

interface Option {
  key: string;
  label: string;
  count: number;
  selected: boolean;
  /** Status colour token, shown as a dot next to the label. */
  dot?: string;
}

/** One trigger and its listbox. Multi-select menus stay open on a pick; single-select ones close. */
function FilterMenu({
  name,
  multi = false,
  selected,
  options,
  emptyText,
  onPick,
  onOpen,
}: {
  name: string;
  multi?: boolean;
  /** Labels of the selected values, for the trigger. */
  selected: string[];
  options: Option[];
  emptyText?: string;
  onPick: (key: string) => void;
  onOpen?: () => void;
}) {
  const pick = (i: number) => {
    const option = options[i];
    if (!option) return;
    onPick(option.key);
    if (!multi) menu.close(true);
  };
  const menu = useListbox({
    count: options.length,
    initial: () => options.findIndex((o) => o.selected),
    onPick: pick,
  });

  let label: ReactNode = <span className="fb-lbl">{name}</span>;
  if (selected.length === 1) {
    label = (
      <>
        <span className="fb-lbl">
          {name}
          <span className="fb-colon">: </span>
          <span className="fb-val" title={selected[0]}>{selected[0]}</span>
        </span>
        {/* Stands in for the value on narrow screens, where the value is only visually hidden. */}
        <span className="fb-n single" aria-hidden="true">1</span>
      </>
    );
  } else if (selected.length > 1) {
    label = (
      <>
        <span className="fb-lbl">{name}</span>
        <span className="fb-n" aria-hidden="true">{selected.length}</span>
        <span className="sr-only">, {selected.length} selected: {selected.join(', ')}</span>
      </>
    );
  }

  return (
    <div className="fb-pop" {...menu.rootProps}>
      <button
        {...menu.triggerProps}
        className={`btn fb-trig${selected.length ? ' on' : ''}`}
        onClick={() => {
          if (!menu.open) onOpen?.();
          menu.triggerProps.onClick();
        }}
        onKeyDown={(e) => {
          if (!menu.open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) onOpen?.();
          menu.triggerProps.onKeyDown(e);
        }}
      >
        {label}
        <Icon name="chevron-down" className="icon-sm fb-chev" />
      </button>
      <ul
        {...menu.listProps}
        id={menu.menuId}
        className={`fb-menu${menu.menuState.className}`}
        hidden={menu.menuState.hidden}
        aria-label={name}
        aria-multiselectable={multi || undefined}
      >
        {options.map((o, i) => (
          <li
            key={o.key}
            id={menu.optionId(i)}
            role="option"
            aria-selected={o.selected}
            className={`opt${i === menu.active ? ' active' : ''}`}
            onMouseEnter={() => menu.setActive(i)}
            onClick={() => {
              menu.setActive(i);
              pick(i);
            }}
          >
            {multi ? (
              <span className="box" aria-hidden="true">
                <Icon name="check" />
              </span>
            ) : (
              <span className="radio" aria-hidden="true">{o.selected && <Icon name="check" />}</span>
            )}
            {o.dot && <span className="dot" style={{ ['--dot' as string]: o.dot }} aria-hidden="true" />}
            <span className="fb-opt-label">{o.label}</span>
            <span className="n">{o.count}</span>
          </li>
        ))}
        {options.length === 0 && emptyText && (
          <li role="presentation" className="fb-empty">{emptyText}</li>
        )}
      </ul>
    </div>
  );
}

function GenreMenu({ filters, facets, onChange }: { filters: Filters; facets: Facets; onChange: (patch: Partial<Filters>) => void }) {
  // "Selected first" is decided when the menu opens, so options do not jump while you tick them.
  const [order, setOrder] = useState<string[]>([]);
  const current = genreOptions(facets.genres, filters.genre);
  const rank = (name: string) => {
    const i = order.findIndex((n) => sameGenre(n, name));
    return i < 0 ? order.length : i;
  };
  const sorted = [...current].sort((a, b) => rank(a.name) - rank(b.name));
  const isSelected = (name: string) => filters.genre.some((s) => sameGenre(s, name));

  return (
    <FilterMenu
      name="Genre"
      multi
      selected={filters.genre.map((s) => facets.genres.find((g) => sameGenre(g.name, s))?.name ?? s)}
      options={sorted.map((g) => ({ key: g.name, label: g.name, count: g.count, selected: isSelected(g.name) }))}
      emptyText="No genres yet"
      onOpen={() => setOrder(current.map((g) => g.name))}
      onPick={(name) => onChange({ genre: toggleGenre(filters.genre, name) })}
    />
  );
}

/**
 * ROM-112: the bar above the Collection results. Desktop: Status, Platform and Genre menus, then sort and
 * Grid / List. Phone: the "Filters" button (bottom sheet) and Grid / List.
 */
export function FilterBar({
  virtual = false,
  stores = [],
  filters,
  facets,
  total,
  activeCount,
  onChange,
  onOpenSheet,
}: {
  filters: Filters;
  facets: Facets;
  virtual?: boolean;
  stores?: Facets['platforms'];
  /** Games in the collection: the count next to "All platforms". */
  total: number;
  activeCount: number;
  onChange: (patch: Partial<Filters>) => void;
  onOpenSheet: () => void;
}) {
  return (
    <div className="fbar" role="group" aria-label="Filter and sort games">
      <button type="button" className="btn btn-sm mobile-only" aria-haspopup="dialog" onClick={onOpenSheet}>
        <Icon name="filter" className="icon-sm" />
        Filters &amp; sort{activeCount ? ` · ${activeCount}` : ''}
      </button>
      <FilterMenu
        name="Status"
        multi
        selected={filters.status.map((s) => STATUS_LABELS[s])}
        options={COLLECTION_STATUSES.map((s) => ({
          key: s,
          label: STATUS_LABELS[s],
          count: facets.status[s],
          selected: filters.status.includes(s),
          dot: `var(--${s})`,
        }))}
        onPick={(key) => onChange({ status: toggleStatus(filters.status, key as (typeof COLLECTION_STATUSES)[number]) })}
      />
      <FilterMenu
        name="Platform"
        selected={filters.platform ? [filters.platform] : []}
        options={[
          { key: '', label: 'All platforms', count: total, selected: !filters.platform },
          ...platformOptions(facets.platforms, filters.platform).map((p) => ({
            key: p.name,
            label: p.name,
            count: p.count,
            selected: filters.platform === p.name,
          })),
        ]}
        onPick={(platform) => onChange({ platform })}
      />
      {virtual && (
        <FilterMenu
          name="Store"
          selected={filters.store ? [filters.store] : []}
          options={[
            { key: '', label: 'All stores', count: total, selected: !filters.store },
            ...stores.map(({ name, count }) => ({ key: name, label: name, count, selected: filters.store === name })),
          ]}
          onPick={(store) => onChange({ store })}
        />
      )}
      <GenreMenu filters={filters} facets={facets} onChange={onChange} />
      <span className="fb-spacer" />
      <SortMenu virtual={virtual} sort={filters.sort} order={filters.order} onChange={onChange} />
      <div className="segmented view-switch" role="group" aria-label="View">
        <button type="button" aria-pressed={filters.view === 'grid'} onClick={() => onChange({ view: 'grid' })}>
          <Icon name="grid" className="icon-sm" />
          <span className="seg-text">Grid</span>
        </button>
        <button type="button" aria-pressed={filters.view === 'list'} onClick={() => onChange({ view: 'list' })}>
          <Icon name="list" className="icon-sm" />
          <span className="seg-text">List</span>
        </button>
      </div>
    </div>
  );
}
