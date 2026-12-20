import type { ReactNode } from 'react';
import { Icon, type IconName } from '../icons';

/** Inline notice (design/assets/app.css .banner). `alert` interrupts screen readers, `status` does not. */
export function Banner({
  icon,
  warn = false,
  role,
  className = '',
  children,
}: {
  icon: IconName;
  warn?: boolean;
  role?: 'alert' | 'status';
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`banner${warn ? ' warn' : ''} ${className}`} role={role}>
      <Icon name={icon} />
      <div>{children}</div>
    </div>
  );
}

/** "Can't reach the server" with a retry button (design/empty-states.html, state 8). */
export function ServerBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <Banner icon="alert" warn role="alert">
      <b>Can’t reach the server.</b> Check that the container is running on the NAS.{' '}
      <button type="button" className="btn btn-sm banner-btn" onClick={onRetry}>
        Retry
      </button>
    </Banner>
  );
}

/** Centered empty state: art, heading, one paragraph and one or two actions. */
export function EmptyState({
  art,
  title,
  children,
  actions,
  headingId,
}: {
  art: 'shelf' | IconName;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  headingId?: string;
}) {
  return (
    <div className="empty">
      {art === 'shelf' ? (
        <div className="shelf-art" aria-hidden="true">
          <span />
          <span>
            <Icon name="plus" className="icon-lg" />
          </span>
          <span />
        </div>
      ) : (
        <div className="ico-circle" aria-hidden="true">
          <Icon name={art} className="icon-lg" />
        </div>
      )}
      <h2 id={headingId} tabIndex={headingId ? -1 : undefined}>
        {title}
      </h2>
      {children && <p>{children}</p>}
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

/** Placeholder cards while the list loads. The wrapper announces one label; the cards are decoration. */
export function SkeletonGrid({ label, count = 8, view = 'grid' }: { label: string; count?: number; view?: 'grid' | 'list' }) {
  return (
    <div className="shelf-grid skel-grid" data-view={view} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div className="skel-card" key={i} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}
