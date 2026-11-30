import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import type { ThemeMode } from '../theme';
import type { RoutePath } from '../url';
import type { UpdateBadge as Badge } from '../updateModel';
import { UpdateBadge } from './UpdateBadge';

const NAV: { path: RoutePath; label: string; short: string; icon: IconName }[] = [
  { path: '/', label: 'Collection', short: 'Collection', icon: 'library' },
  { path: '/wishlist', label: 'Wishlist', short: 'Wishlist', icon: 'heart' },
  { path: '/stats', label: 'Statistics', short: 'Stats', icon: 'chart' },
];

const THEME_LABEL: Record<ThemeMode, string> = { system: 'System', light: 'Light', dark: 'Dark' };
const THEME_ICON: Record<ThemeMode, IconName> = { system: 'monitor', light: 'sun', dark: 'moon' };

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

function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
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
        Search games
      </label>
      <input
        ref={input}
        id="global-search"
        className="input"
        type="search"
        placeholder="Search your games…"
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
function MoreMenu({ theme, onCycleTheme, onSignOut, version, badge, onDismissUpdate }: {
  theme: ThemeMode;
  onCycleTheme: () => void;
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
    wrap.current?.querySelector<HTMLElement>('.more-panel a, .more-panel button')?.focus();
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
          <button type="button" onClick={onCycleTheme}>
            <Icon name={THEME_ICON[theme]} />
            Theme
            <span className="val">{THEME_LABEL[theme]}</span>
          </button>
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

export function Shell({
  path,
  q,
  onSearch,
  onNavigate,
  theme,
  onCycleTheme,
  onAdd,
  onSignOut,
  filters,
  version,
  badge,
  onDismissUpdate,
  children,
}: {
  path: RoutePath | null;
  q: string;
  onSearch: (q: string) => void;
  onNavigate: (path: RoutePath) => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onAdd: () => void;
  /** Set only when APP_PASSWORD is configured: shows "Sign out". */
  onSignOut?: () => void;
  /** Rendered in the sidebar below the navigation (desktop only). */
  filters?: ReactNode;
  /** Running app version from GET /api/version; null when unknown (request failed or not loaded yet). */
  version?: string | null;
  /** Update badge to show, or null (check off, up to date, dismissed). */
  badge?: Badge | null;
  onDismissUpdate?: () => void;
  children: ReactNode;
}) {
  const dismiss = onDismissUpdate ?? (() => {});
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
          <SearchBox value={q} onChange={onSearch} />
          <span className="spacer" />
          <button
            type="button"
            className="icon-btn desktop-only"
            onClick={onCycleTheme}
            aria-label={`Theme: ${THEME_LABEL[theme]}. Activate to change.`}
            title={`${THEME_LABEL[theme]} theme`}
          >
            <Icon name={THEME_ICON[theme]} />
          </button>
          <MoreMenu
            theme={theme}
            onCycleTheme={onCycleTheme}
            onSignOut={onSignOut}
            version={version ?? null}
            badge={badge ?? null}
            onDismissUpdate={dismiss}
          />
          <button type="button" className="btn btn-primary desktop-only" onClick={onAdd}>
            <Icon name="plus" />
            Add game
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
      <button type="button" className="fab" onClick={onAdd} aria-label="Add game">
        <Icon name="plus" />
      </button>
    </div>
  );
}
