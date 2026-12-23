import { useScrollLock } from '../useScrollLock';
import { isolateDialog } from '../dialogFocus';
import { useEffect, useRef } from 'react';
import { Icon } from '../icons';
import { VIRTUAL_SORT_MENU, SORT_MENU, defaultOrder } from '../filterModel';
import type { Filters } from '../types';
import { SheetFilters } from './FilterPanel';
import type { Facets } from '../filterModel';
import { useExit } from '../useMotion';

/** Phone filters: a bottom sheet with filters and sort. Changes apply as you tap; "Show N games" just closes it. */
export function FilterSheet({
  virtual = false,
  stores = [],
  filters,
  facets,
  allTotal,
  matching,
  onChange,
  onReset,
  onClose: closeNow,
}: {
  filters: Filters;
  facets: Facets;
  virtual?: boolean;
  stores?: Facets['platforms'];
  allTotal: number;
  /** Games matching right now; null while loading. */
  matching: number | null;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const choices = virtual ? VIRTUAL_SORT_MENU : SORT_MENU;
  const ref = useRef<HTMLDivElement>(null);
  const { closing, close: onClose } = useExit(closeNow);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useScrollLock();
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    const restore = isolateDialog(ref.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      // Keep Tab inside the sheet.
      if (e.key === 'Tab' && ref.current) {
        const items = [...ref.current.querySelectorAll<HTMLElement>('button, [href], input, select')].filter((el) => !el.hasAttribute('disabled'));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const viewport = window.matchMedia?.('(min-width: 761px)');
    const onResize = () => { if (viewport?.matches) closeRef.current(); };
    viewport?.addEventListener?.('change', onResize);
    document.addEventListener('keydown', onKey);
    return () => {
      restore();
      viewport?.removeEventListener?.('change', onResize);
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, []);

  return (
    <>
      <div className={`sheet-scrim${closing ? ' is-closing' : ''}`} onClick={onClose} />
      <div className={`sheet${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label="Filters and sort" tabIndex={-1} ref={ref}>
        <span className="grab" aria-hidden="true" />
        <h2>
          Filters &amp; sort
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </h2>
        <div className="grp" role="group" aria-label="Sort by">
          <span aria-hidden="true">Sort by</span>
          <div className="chips">
            {choices.map((o) => (
              <button
                key={o.field}
                type="button"
                className="chip"
                aria-pressed={filters.sort === o.field}
                onClick={() => onChange({ sort: o.field, order: filters.sort === o.field ? filters.order : defaultOrder(o.field) })}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Order">
            <button type="button" aria-pressed={filters.order === 'asc'} onClick={() => onChange({ order: 'asc' })}>
              <Icon name="arrow-up" className="icon-sm" />
              Ascending
            </button>
            <button type="button" aria-pressed={filters.order === 'desc'} onClick={() => onChange({ order: 'desc' })}>
              <Icon name="arrow-down" className="icon-sm" />
              Descending
            </button>
          </div>
        </div>
        {virtual && (
          <div className="grp" role="group" aria-label="Store">
            <span aria-hidden="true">Store</span>
            <div className="chips">
              {stores.map(({ name }) => (
                <button key={name} type="button" className="chip" aria-pressed={filters.store === name}
                  onClick={() => onChange({ store: filters.store === name ? '' : name })}>{name}</button>
              ))}
            </div>
          </div>
        )}
        <SheetFilters filters={filters} facets={facets} total={allTotal} onChange={onChange} />
        <div className="foot">
          <button type="button" className="btn" onClick={onReset}>
            Reset
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {matching == null ? 'Show games' : `Show ${matching} ${matching === 1 ? 'game' : 'games'}`}
          </button>
        </div>
      </div>
    </>
  );
}
