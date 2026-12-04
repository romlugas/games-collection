import { Icon } from '../icons';
import { defaultOrder, SORT_MENU, sortSummary } from '../filterModel';
import type { Order, SortField } from '../types';
import { useListbox } from './useListbox';

export function SortMenu({
  sort,
  order,
  onChange,
}: {
  sort: SortField;
  order: Order;
  onChange: (patch: { sort?: SortField; order?: Order }) => void;
}) {
  const pick = (i: number) => {
    const { field } = SORT_MENU[i];
    if (field !== sort) onChange({ sort: field, order: defaultOrder(field) });
    menu.close(true);
  };
  // The Asc / Desc buttons follow the list, so Tab moves on to them instead of closing.
  const menu = useListbox({
    count: SORT_MENU.length,
    initial: () => SORT_MENU.findIndex((o) => o.field === sort),
    onPick: pick,
    tabLeaves: false,
  });

  return (
    <div className="sort-pop" {...menu.rootProps}>
      <button {...menu.triggerProps} className="btn">
        <Icon name="sort" className="icon-sm" />
        <span className="sort-label">
          <span className="sr-only">Sort by: </span>
          {sortSummary(sort, order)}
        </span>
        <Icon name="chevron-down" className="icon-sm fb-chev" />
      </button>
      <div
        className={`menu${menu.menuState.className}`}
        hidden={menu.menuState.hidden}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          menu.close(true);
        }}
      >
        <ul {...menu.listProps} id={menu.menuId} aria-label="Sort by">
          {SORT_MENU.map((o, i) => (
            <li
              key={o.field}
              id={menu.optionId(i)}
              role="option"
              aria-selected={o.field === sort}
              className={i === menu.active ? 'active' : undefined}
              onMouseEnter={() => menu.setActive(i)}
              onClick={() => pick(i)}
            >
              {o.field === sort ? <Icon name="check" className="icon-sm" /> : <span className="gap" />}
              {o.label}
            </li>
          ))}
        </ul>
        <div className="order">
          <div className="segmented" role="group" aria-label="Order">
            <button type="button" aria-pressed={order === 'asc'} onClick={() => onChange({ order: 'asc' })}>
              <Icon name="arrow-up" className="icon-sm" />
              Asc
            </button>
            <button type="button" aria-pressed={order === 'desc'} onClick={() => onChange({ order: 'desc' })}>
              <Icon name="arrow-down" className="icon-sm" />
              Desc
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
