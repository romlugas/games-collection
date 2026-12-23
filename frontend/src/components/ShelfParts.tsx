import { useReadOnly } from '../offline/device';
import { StarRow } from './Stars';
import { createPortal } from 'react-dom';
import { ratingFillPercent } from '../ratingModel';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePlayOnChange } from '../useMotion';
import { PROGRESS, type Progress, STATUS_LABELS, type Game, type Status } from '../types';
import { Icon } from '../icons';

/** Cover art, centre-cropped (object-fit). Shows a plain "No cover" placeholder when there is no image or it fails. */
export function ShelfCover({ game, wide = false }: { game: Pick<Game, 'coverUrl' | 'title'>; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  // The shared poster already has its own entrance during a game transition.
  const [animateIn, setAnimateIn] = useState(false);
  useEffect(() => {
    setFailed(false);
    setAnimateIn(false);
  }, [game.coverUrl]);
  const cls = `shelf-cover${wide ? ' wide' : ''}`;
  if (game.coverUrl && !failed) {
    return <img className={`${cls}${animateIn ? ' cover-in' : ''}`} src={game.coverUrl} alt="" loading="lazy"
      onLoad={e => setAnimateIn(!e.currentTarget.closest('main[data-unfold]'))} onError={() => setFailed(true)} />;
  }
  return (
    <div className={`${cls} missing`} aria-hidden="true">
      <Icon name="gamepad" className="missing-symbol" />
      <span className="cover-none">No cover</span>
    </div>
  );
}

export function StatusChoice({ status }: { status: Status }) {
  return <span className={`status ${status}`}><StatusLabel status={status} /></span>;
}

const statusIcons = {
  owned: null, wishlist: 'heart', unset: null, unplayed: null, backlog: null,
  playing: 'play', 'on-hold': null, completed: 'check', 'completed-100': 'check', dropped: null, replaying: 'play',
} as const;

export function StatusLabel({ status }: { status: Status }) {
  return (
    <>
      {statusIcons[status] && <Icon name={statusIcons[status]} />}
      {STATUS_LABELS[status] ?? status}
    </>
  );
}

/** Status chip: dot or icon plus the label, never colour alone. */
export function StatusChip({ status }: { status: Status }) {
  const el = useRef<HTMLSpanElement>(null);
  usePlayOnChange(el, status, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], 180);
  return <span ref={el} className={`status ${status}`}><StatusLabel status={status} /></span>;
}

/** Rating stored 1-10 shown as 5 stars with halves. */
export function Rating({ rating, showNumber = false }: { rating: number | null; showNumber?: boolean }) {
  const fg = useRef<HTMLSpanElement>(null);
  usePlayOnChange(fg, rating, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], 180);
  if (rating == null) return <span className="unrated">Not rated</span>;
  return (
    <>
      <span className="rstars" role="img" aria-label={`Rated ${rating} out of 10`}>
        <span className="rstars-bg" aria-hidden="true"><StarRow /></span>
        <span ref={fg} className="rstars-fg" aria-hidden="true" style={{ width: `${ratingFillPercent(rating)}%` }}><StarRow /></span>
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
export function ActionMenu({ label, menuLabel, items, disabled = false }: { label: string; menuLabel: string; items: MenuItem[]; disabled?: boolean }) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // A table scroll container or a moving card would clip a local menu.
  useLayoutEffect(() => {
    const panel = menu.current;
    const button = trigger.current;
    if (!open || !panel || !button) return;
    const position = () => {
      const anchor = button.getBoundingClientRect();
      if (anchor.top >= innerHeight || anchor.bottom < 0) {
        setOpen(false);
        return;
      }
      const dock = document.querySelector('.bottom-nav')?.getBoundingClientRect();
      const bottom = (dock?.height ? dock.top : innerHeight) - 8;
      panel.style.maxHeight = Math.max(0, bottom - 8) + 'px';
      const below = anchor.bottom + 6;
      const above = anchor.top - panel.offsetHeight - 6;
      const top = below + panel.offsetHeight <= bottom ? below : above;
      panel.style.top = Math.max(8, Math.min(top, bottom - panel.offsetHeight)) + 'px';
      panel.style.left = Math.max(8, Math.min(innerWidth - 8, anchor.right) - panel.offsetWidth) + 'px';
    };
    position();
    panel.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node) && !panel.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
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
      close(true);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const els = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const at = els.indexOf(document.activeElement as HTMLElement);
    const to =
      e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length;
    els[to]?.focus();
  };

  if (readOnly) return null;
  return (
    <div className="quick-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        disabled={disabled}
        type="button"
        className="icon-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && createPortal(
        <div ref={menu} className="quick-menu quick-floating" role="menu" aria-label={menuLabel}>
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                close(true);
                it.onClick();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>, document.body
      )}
    </div>
  );
}

/** Quick actions: change status or open the game. Delete stays in the detail dialog, which asks for confirmation. */
export function QuickMenu({
  virtual,
  game,
  onStatus,
  onOpen,
}: {
  virtual?: boolean;
  game: Game;
  onStatus: (g: Game, s: Progress | 'wishlist') => void;
  onOpen: (g: Game) => void;
}) {
  return (
    <ActionMenu
      label={`Quick actions for ${game.title}`}
      menuLabel={`Actions for ${game.title}`}
      items={[
        ...PROGRESS.filter((s) => s !== game.progress).map((s) => ({
          label: `Mark as ${STATUS_LABELS[s].toLowerCase()}`,
          onClick: () => onStatus(game, s),
        })),
        ...(virtual ? [] : [{ label: 'Move to wishlist', onClick: () => onStatus(game, 'wishlist') }]),
        { label: 'Edit or delete…', onClick: () => onOpen(game) },
      ]}
    />
  );
}

export { gameHref } from '../url';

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
