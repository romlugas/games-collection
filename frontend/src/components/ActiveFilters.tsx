import { Icon } from '../icons';
import { clearFilters, activeChips } from '../filterModel';
import { STATUS_LABELS, type Filters } from '../types';

export function ActiveFilters({ filters, onChange }: { filters: Filters; onChange: (patch: Partial<Filters>) => void }) {
  const chips = activeChips(filters, STATUS_LABELS);
  if (!chips.length) return null;
  return (
    <div className="active-filters" role="group" aria-label="Active filters">
      <span className="label" aria-hidden="true">Filters:</span>
      {chips.map((c) => (
        <button key={c.key} type="button" className="chip" aria-pressed="true" aria-label={c.removeLabel} onClick={() => {
            onChange(c.patch);
            // The pressed chip is removed; keep keyboard focus on the page.
            document.getElementById('main')?.focus({ preventScroll: true });
          }}>
          {c.label}
          <Icon name="x" className="icon-sm x" />
        </button>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
          onChange(clearFilters(filters));
          document.getElementById('main')?.focus({ preventScroll: true });
        }}>
        Clear all
      </button>
    </div>
  );
}
