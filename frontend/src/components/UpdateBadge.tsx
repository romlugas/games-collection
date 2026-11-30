import { Icon } from '../icons';
import type { UpdateBadge as Badge } from '../updateModel';

/** "Update X.Y.Z available" link with a Dismiss button (ADR-14). Dismiss moves focus to the version text next to it. */
export function UpdateBadge({ badge, onDismiss }: { badge: Badge; onDismiss: () => void }) {
  return (
    <div className="update-badge">
      <Icon name="arrow-up-circle" className="icon-sm" />
      <a className="update-link" href={badge.url} target="_blank" rel="noopener noreferrer">
        Update {badge.latest}{' '}
        <span className="nw">
          available
          <Icon name="external" />
        </span>
        <span className="sr-only"> (release notes, opens in a new tab)</span>
      </a>
      <button
        type="button"
        className="icon-btn update-x"
        aria-label={`Dismiss update ${badge.latest}`}
        onClick={(e) => {
          const box = e.currentTarget.closest('.vfoot, .more-panel');
          onDismiss();
          // The badge unmounts; keep keyboard focus in the same place.
          box?.querySelector<HTMLElement>('.app-version')?.focus();
        }}
      >
        <Icon name="x" className="icon-sm" />
      </button>
    </div>
  );
}
