import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../icons';
import { defaultOrder, SORT_MENU, sortSummary } from '../filterModel';
import type { Order, SortField } from '../types';

export function SortMenu({
  sort,
  order,
  onChange,
}: {
  sort: SortField;
  order: Order;
  onChange: (patch: { sort?: SortField; order?: Order }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  const openMenu = () => {
    setActive(Math.max(0, SORT_MENU.findIndex((o) => o.field === sort)));
    setOpen(true);
  };

  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  // Close when focus or a click leaves the menu.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (field: SortField) => {
    if (field !== sort) onChange({ sort: field, order: defaultOrder(field) });
    close(true);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = SORT_MENU.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => (i >= last ? 0 : i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => (i <= 0 ? last : i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') pick(SORT_MENU[active].field);
    else if (e.key === 'Escape') close(true);
    else if (e.key === 'Tab') setOpen(false);
    else return;
    if (e.key !== 'Tab') e.preventDefault();
  };

  return (
    <div className="sort-pop" ref={root}>
      <button
        ref={button}
        type="button"
        className="btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => (open ? close(false) : openMenu())}
      >
        <Icon name="sort" className="icon-sm" />
        <span className="sort-label">
          <span className="sr-only">Sort by: </span>
          {sortSummary(sort, order)}
        </span>
        <Icon name="chevron-down" className="icon-sm" />
      </button>
      {open && (
        <div className="menu" id={`${id}-menu`}>
          <ul
            ref={list}
            role="listbox"
            aria-label="Sort by"
            tabIndex={-1}
            aria-activedescendant={`${id}-o${active}`}
            onKeyDown={onKeyDown}
          >
            {SORT_MENU.map((o, i) => (
              <li
                key={o.field}
                id={`${id}-o${i}`}
                role="option"
                aria-selected={o.field === sort}
                className={i === active ? 'active' : undefined}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o.field)}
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
      )}
    </div>
  );
}
