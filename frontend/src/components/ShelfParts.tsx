import { ratingFillPercent } from '../ratingModel';
import { useEffect, useRef, useState } from 'react';
import { usePlayOnChange } from '../useMotion';
import { STATUSES, STATUS_LABELS, type Game, type Status } from '../types';
import { Icon } from '../icons';

/** Cover art, centre-cropped (object-fit). Shows a plain "No cover" placeholder when there is no image or it fails. */
export function ShelfCover({ game, wide = false }: { game: Pick<Game, 'coverUrl' | 'title'>; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  // Fade the image in once it is ready (space is already reserved by the aspect ratio).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setFailed(false);
    setReady(false);
  }, [game.coverUrl]);
  const cls = `shelf-cover${wide ? ' wide' : ''}`;
  if (game.coverUrl && !failed) {
    return <img className={`${cls}${ready ? ' cover-in' : ''}`} src={game.coverUrl} alt="" loading="lazy" onLoad={() => setReady(true)} onError={() => setFailed(true)} />;
  }
  return (
    <div className={`${cls} missing`} aria-hidden="true">
      <span className="cover-none">No cover</span>
    </div>
  );
}

/** Status chip: dot or icon plus the label, never colour alone. */
export function StatusChip({ status }: { status: Status }) {
  const el = useRef<HTMLSpanElement>(null);
  usePlayOnChange(el, status, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], 180);
  return <span ref={el} className={`status ${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

/** Rating stored 1-10 shown as 5 stars with halves. */
export function Rating({ rating, showNumber = false }: { rating: number | null; showNumber?: boolean }) {
  const fg = useRef<HTMLSpanElement>(null);
  usePlayOnChange(fg, rating, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], 180);
  if (rating == null) return <span className="unrated">Not rated</span>;
  return (
    <>
      <span className="rstars" role="img" aria-label={`Rated ${rating} out of 10`}>
        <span className="rstars-bg" aria-hidden="true">★★★★★</span>
        <span ref={fg} className="rstars-fg" aria-hidden="true" style={{ width: `${ratingFillPercent(rating)}%` }}>★★★★★</span>
      </span>
      {showNumber && <span className="rating-num">{rating}/10</span>}
    </>
  );
}

export interface MenuItem {
  label: string;
  onClick: () => void;
}

/** "⋯" button with a menu of actions (arrow keys, Home/End, Esc). Shared by game and console cards. */
export function ActionMenu({ label, menuLabel, items }: { label: string; menuLabel: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const els = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const at = els.indexOf(document.activeElement as HTMLElement);
    const to =
      e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length;
    els[to]?.focus();
  };

  return (
    <div className="quick-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        className="icon-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div className="quick-menu" role="menu" aria-label={menuLabel}>
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                close(false);
                it.onClick();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Quick actions: change status or open the game. Delete stays in the detail dialog, which asks for confirmation. */
export function QuickMenu({
  game,
  onStatus,
  onOpen,
}: {
  game: Game;
  onStatus: (g: Game, s: Status) => void;
  onOpen: (g: Game) => void;
}) {
  return (
    <ActionMenu
      label={`Quick actions for ${game.title}`}
      menuLabel={`Actions for ${game.title}`}
      items={[
        ...STATUSES.filter((s) => s !== game.status).map((s) => ({
          label: `Mark as ${STATUS_LABELS[s].toLowerCase()}`,
          onClick: () => onStatus(game, s),
        })),
        { label: 'Edit or delete…', onClick: () => onOpen(game) },
      ]}
    />
  );
}

export function gameHref(id: number): string {
  return `?game=${id}`;
}

/** Plain left-click opens the dialog in place; modified clicks keep the browser's link behaviour. */
export function onLinkClick(e: React.MouseEvent, open: () => void) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  open();
}

export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const days = Math.floor((now - t) / 86_400_000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) {
    const w = Math.floor(days / 7);
    return w === 1 ? '1 week ago' : `${w} weeks ago`;
  }
  if (days < 365) {
    const m = Math.floor(days / 30);
    return m === 1 ? '1 month ago' : `${m} months ago`;
  }
  const y = Math.floor(days / 365);
  return y === 1 ? '1 year ago' : `${y} years ago`;
}
