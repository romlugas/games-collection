import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import type { ThemeMode } from '../theme';
import type { MotionLevel } from '../motion';
import { useExit } from '../useMotion';
import { DisplayGroups, DisplayPopover } from './DisplaySettings';
import type { RoutePath } from '../url';
import type { UpdateBadge as Badge } from '../updateModel';
import { UpdateBadge } from './UpdateBadge';

const NAV: { path: RoutePath; label: string; short: string; icon: IconName }[] = [
  { path: '/', label: 'Collection', short: 'Collection', icon: 'library' },
  { path: '/consoles', label: 'Consoles', short: 'Consoles', icon: 'console' },
  { path: '/wishlist', label: 'Wishlist', short: 'Wishlist', icon: 'heart' },
  { path: '/stats', label: 'Statistics', short: 'Stats', icon: 'chart' },
];

function NavLink({ path, current, onNavigate, className, children }: {
  path: RoutePath;
  current: RoutePath | null;
  onNavigate: (path: RoutePath) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={path}
      className={className}
      aria-current={current === path ? 'page' : undefined}
      onClick={(e) => {
        // Let the browser handle modified clicks (new tab, etc.).
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onNavigate(path);
      }}
    >
      {children}
    </a>
  );
}

function SearchBox({ value, onChange, noun }: { value: string; onChange: (q: string) => void; noun: 'games' | 'consoles' }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const first = useRef(true);

  // Debounce typing into the URL.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // Follow external changes (back/forward, reset).
  useEffect(() => setText(value), [value]);

  // "/" focuses the search box, like the mockup's key hint.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="search" role="search">
      <Icon name="search" />
      <label className="sr-only" htmlFor="global-search">
        Search {noun}
      </label>
      <input
        ref={input}
        id="global-search"
        className="input"
        type="search"
        placeholder={`Search your ${noun}…`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          if (text) {
            setText('');
            onChange('');
          } else {
            input.current?.blur();
          }
        }}
      />
      <kbd aria-hidden="true">/</kbd>
    </div>
  );
}

/** Phone only. A disclosure (not role="menu") so it can hold the update link, its Dismiss button and the version text. */
function MoreMenu({ theme, onTheme, motion, onMotion, onSignOut, version, badge, onDismissUpdate }: {
  theme: ThemeMode;
  onTheme: (m: ThemeMode) => void;
  motion: MotionLevel;
  onMotion: (m: MotionLevel) => void;
  onSignOut?: () => void;
  version: string | null;
  badge: Badge | null;
  onDismissUpdate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('.more-panel a, .more-panel button, .more-panel input:checked')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }
  };

  return (
    <div
      className="more-wrap"
      ref={wrap}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`icon-btn more-btn${badge ? ' has-update' : ''}`}
        aria-label={badge ? 'More, update available' : 'More'}
        aria-expanded={open}
        aria-controls="more-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
        {badge && <span className="upd-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="more-menu more-panel" id="more-panel">
          {badge && <UpdateBadge badge={badge} onDismiss={onDismissUpdate} />}
          <div className="more-display">
            <DisplayGroups theme={theme} onTheme={onTheme} motion={motion} onMotion={onMotion} prefix="mm" />
            <p className="disp-note">Saved on this device only.</p>
          </div>
          {onSignOut && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <Icon name="logout" />
              Sign out
            </button>
          )}
          {version && (
            <>
              <hr />
              <p className="app-version" tabIndex={-1}>
                <span className="sr-only">App version </span>Games Collection v{version}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Phone: the + button opens this two-option sheet when "Add from photo" is available (design/photo-import.html). */
function AddChoice({ onClose: closeNow, onAdd, onAddPhoto }: { onClose: () => void; onAdd: () => void; onAddPhoto: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { closing, close: onClose } = useExit(closeNow);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    box.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab') {
      const items = Array.from(box.current?.querySelectorAll<HTMLElement>('button') ?? []);
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  return (
    <>
      <div className={`pi-scrim${closing ? ' is-closing' : ''}`} onClick={onClose} aria-hidden="true" />
      <div ref={box} className={`pi-sheet${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pi-sheet-h" onKeyDown={onKeyDown}>
        <span className="pi-grab" aria-hidden="true" />
        <h2 id="pi-sheet-h">Add games</h2>
        <button type="button" className="pi-opt" onClick={onAdd}>
          <span className="ic"><Icon name="search" /></span>
          <span>
            <b>Add game</b>
            <span>Search RAWG or type a title</span>
          </span>
        </button>
        <button type="button" className="pi-opt" onClick={onAddPhoto}>
          <span className="ic"><Icon name="camera" /></span>
          <span>
            <b>Add from photo</b>
            <span>Photograph a shelf of game spines</span>
          </span>
        </button>
      </div>
    </>
  );
}

export function Shell({
  path,
  q,
  onSearch,
  onNavigate,
  theme,
  onTheme,
  motion,
  onMotion,
  onAdd,
  onAddPhoto,
  onSignOut,
  filters,
  version,
  badge,
  onDismissUpdate,
  counts,
  addKind = 'game',
  searchNoun = 'games',
  children,
}: {
  path: RoutePath | null;
  q: string;
  onSearch: (q: string) => void;
  onNavigate: (path: RoutePath) => void;
  theme: ThemeMode;
  onTheme: (m: ThemeMode) => void;
  motion: MotionLevel;
  onMotion: (m: MotionLevel) => void;
  onAdd: () => void;
  /** ADR-15: set only when GET /api/import/status says enabled. Adds the "Add from photo" entry. */
  onAddPhoto?: () => void;
  /** Set only when APP_PASSWORD is configured: shows "Sign out". */
  onSignOut?: () => void;
  /** Rendered in the sidebar below the navigation (desktop only). */
  filters?: ReactNode;
  /** Running app version from GET /api/version; null when unknown (request failed or not loaded yet). */
  version?: string | null;
  /** Update badge to show, or null (check off, up to date, dismissed). */
  badge?: Badge | null;
  onDismissUpdate?: () => void;
  /** Navigation counts: owned consoles, and wished games plus wished consoles (ADR-16). Hidden until loaded. */
  counts?: { consoles: number; wishlist: number } | null;
  /** The + button adds a console on the Consoles page and a game everywhere else. */
  addKind?: 'game' | 'console';
  searchNoun?: 'games' | 'consoles';
  children: ReactNode;
}) {
  const dismiss = onDismissUpdate ?? (() => {});
  const [choose, setChoose] = useState(false);
  return (
    <div className="app">
      {/* Polite live region: gets the text when the badge first appears, empty after Dismiss. */}
      <div className="sr-only" role="status">
        {badge ? `Update ${badge.latest} available.` : ''}
      </div>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Navigation and filters">
        <NavLink path="/" current={null} onNavigate={onNavigate} className="brand">
          <span className="logo">
            <Icon name="gamepad" />
          </span>
          Games Collection
        </NavLink>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.path} path={n.path} current={path} onNavigate={onNavigate}>
              <Icon name={n.icon} />
              {n.label}
              {counts && n.path === '/consoles' && <span className="count">{counts.consoles}</span>}
              {counts && n.path === '/wishlist' && <span className="count">{counts.wishlist}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-slot">{filters}</div>
        <div className="sidebar-foot vfoot">
          {badge && <UpdateBadge badge={badge} onDismiss={dismiss} />}
          {onSignOut && (
            <button type="button" className="nav-btn" onClick={onSignOut}>
              <Icon name="logout" />
              Sign out
            </button>
          )}
          {version && (
            <p className="app-version" tabIndex={-1}>
              <span className="sr-only">App version </span>v{version}
            </p>
          )}
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <SearchBox value={q} onChange={onSearch} noun={searchNoun} />
          <span className="spacer" />
          <DisplayPopover theme={theme} onTheme={onTheme} motion={motion} onMotion={onMotion} />
          <MoreMenu
            theme={theme}
            onTheme={onTheme}
            motion={motion}
            onMotion={onMotion}
            onSignOut={onSignOut}
            version={version ?? null}
            badge={badge ?? null}
            onDismissUpdate={dismiss}
          />
          {onAddPhoto && addKind === 'game' && (
            <button type="button" className="btn desktop-only" onClick={onAddPhoto}>
              <Icon name="camera" />
              Add from photo
            </button>
          )}
          <button type="button" className="btn btn-primary desktop-only" onClick={onAdd}>
            <Icon name="plus" />
            {addKind === 'console' ? 'Add console' : 'Add game'}
          </button>
        </header>
        <main className="content" id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.path} path={n.path} current={path} onNavigate={onNavigate}>
            <Icon name={n.icon} />
            {n.short}
          </NavLink>
        ))}
      </nav>
      <button
        type="button"
        className="fab"
        onClick={onAddPhoto && addKind === 'game' ? () => setChoose(true) : onAdd}
        aria-label={addKind === 'console' ? 'Add console' : onAddPhoto ? 'Add games' : 'Add game'}
        aria-haspopup={onAddPhoto && addKind === 'game' ? 'dialog' : undefined}
      >
        <Icon name="plus" />
      </button>
      {choose && onAddPhoto && (
        <AddChoice
          onClose={() => setChoose(false)}
          onAdd={() => {
            setChoose(false);
            onAdd();
          }}
          onAddPhoto={() => {
            setChoose(false);
            onAddPhoto();
          }}
        />
      )}
    </div>
  );
}
