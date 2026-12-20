import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ThemeMode } from '../theme';
import { Icon, type IconName } from '../icons';
import { AddMenu, type AddKind } from './AddMenu';
import type { RoutePath } from '../url';
import type { UpdateBadge as Badge } from '../updateModel';
import { ProductMark } from './ProductMark';
import { UpdateBadge } from './UpdateBadge';
import { useCardHalo } from '../useCardHalo';

const NAV: { path: RoutePath; label: string; short: string; icon: IconName }[] = [
  { path: '/', label: 'Collection', short: 'Collection', icon: 'library' },
  { path: '/consoles', label: 'Consoles', short: 'Consoles', icon: 'console' },
  { path: '/wishlist', label: 'Wishlist', short: 'Wishlist', icon: 'favorite' },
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

type Counts = { consoles: number; wishlist: number };

function Destinations({ path, onNavigate, counts, mobile = false }: {
  path: RoutePath | null;
  onNavigate: (path: RoutePath) => void;
  counts?: Counts | null;
  mobile?: boolean;
}) {
  const active = NAV.findIndex(item => item.path === path);
  return (
    <nav
      className={mobile ? 'bottom-nav halo' : 'nav halo'}
      aria-label="Main"
      data-active={active}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing) return;
        const links = Array.from(e.currentTarget.querySelectorAll('a'));
        const i = links.findIndex(a => a === e.target);
        if (i < 0) return;
        const next = mobile ? 'ArrowRight' : 'ArrowDown';
        const prev = mobile ? 'ArrowLeft' : 'ArrowUp';
        const index = e.key === 'Home' ? 0 : e.key === 'End' ? links.length - 1
          : e.key === next ? (i + 1) % links.length : e.key === prev ? (i + links.length - 1) % links.length : -1;
        if (index >= 0) {
          e.preventDefault();
          links[index].focus();
        }
      }}
    >
      {NAV.map(n => (
        <NavLink key={n.path} path={n.path} current={path} onNavigate={onNavigate}>
          <Icon name={n.icon} />
          <span>{mobile ? n.short : n.label}</span>
          {counts && n.path === '/consoles' && <span className="count">{counts.consoles}</span>}
          {counts && n.path === '/wishlist' && <span className="count">{counts.wishlist}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function SearchBox({ value, onChange, onSubmit, noun }: {
  value: string;
  onChange: (q: string) => void;
  onSubmit?: (q: string) => void;
  noun: 'games' | 'consoles';
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();
  const cancel = () => window.clearTimeout(timer.current);

  // Only edits schedule a search. Back, reset and navigation cancel pending edits.
  useEffect(() => {
    setText(value);
    return cancel;
  }, [value]);

  const clear = () => {
    cancel();
    setText('');
    if (!onSubmit) onChange('');
    input.current?.focus();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"], .fab-menu, .more-panel, .quick-floating')) return;
      const el = document.activeElement;
      if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <form className="search" role="search" onSubmit={(e) => {
      e.preventDefault();
      cancel();
      if (onSubmit) onSubmit(text.trim());
      else onChange(text);
    }}>
      <Icon name="search" />
      <label className="sr-only" htmlFor="global-search">Search {noun}</label>
      <input
        ref={input}
        id="global-search"
        className="input"
        type="search"
        enterKeyHint="search"
        aria-keyshortcuts="/"
        placeholder={`Search ${noun}`}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          cancel();
          if (!onSubmit) timer.current = window.setTimeout(() => onChange(next), 300);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (text) clear();
          else input.current?.blur();
        }}
      />
      {text ? (
        <button type={onSubmit ? 'submit' : 'button'} className="icon-btn search-action"
          aria-label={onSubmit ? 'Search collection' : 'Clear search'} onClick={onSubmit ? undefined : clear}>
          <Icon name={onSubmit ? 'arrow-right' : 'x'} className="icon-sm" />
        </button>
      ) : <kbd aria-hidden="true">/</kbd>}
    </form>
  );
}

/** Phone only. A disclosure (not role="menu") so it can hold the update link, its Dismiss button and the version text. */
function MoreMenu({ path, onNavigate, onSignOut, leaving, version, badge, onDismissUpdate }: {
  path: RoutePath | null;
  onNavigate: (path: RoutePath) => void;
  onSignOut?: () => void;
  leaving?: boolean;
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
          <NavLink
            path="/settings"
            current={path}
            className="more-link"
            onNavigate={(to) => {
              setOpen(false);
              onNavigate(to);
            }}
          >
            <Icon name="settings" />
            Settings
          </NavLink>
          {onSignOut && (
            <button
              type="button"
              disabled={leaving}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                onSignOut();
              }}
            >
              <Icon name="logout" />
              {leaving ? 'Signing out…' : 'Sign out'}
            </button>
          )}
          {version && (
            <>
              <hr />
              <p className="app-version" tabIndex={-1}>
                <ProductMark size={28} />
                <span><span className="sr-only">App version </span>Games Collection v{version}</span>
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
  onSubmitSearch,
  theme,
  onCycleTheme,
  onNavigate,
  onAdd,
  onSignOut,
  leaving,
  version,
  badge,
  onDismissUpdate,
  counts,
  searchNoun = 'games',
  children,
}: {
  path: RoutePath | null;
  q: string;
  onSearch: (q: string) => void;
  onSubmitSearch?: (q: string) => void;
  theme?: ThemeMode;
  onCycleTheme?: () => void;
  onNavigate: (path: RoutePath) => void;
  /** A choice of the + menu. On the Wishlist page both choices add to the wishlist. */
  onAdd: (kind: AddKind) => void;
  /** Set only when APP_PASSWORD is configured: shows "Sign out". */
  onSignOut?: () => void;
  leaving?: boolean;
  /** Running app version from GET /api/version; null when unknown (request failed or not loaded yet). */
  version?: string | null;
  /** Update badge to show, or null (check off, up to date, dismissed). */
  badge?: Badge | null;
  onDismissUpdate?: () => void;
  /** Navigation counts: owned consoles, and wished games plus wished consoles (ADR-16). Hidden until loaded. */
  counts?: Counts | null;
  searchNoun?: 'games' | 'consoles';
  children: ReactNode;
}) {
  const main = useCardHalo();
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem('gc.sidebar') === 'compact'; } catch { return false; }
  });
  const toggleSidebar = () => {
    setCompact(!compact);
    try { localStorage.setItem('gc.sidebar', compact ? 'expanded' : 'compact'); } catch { /* session only */ }
  };
  const dismiss = onDismissUpdate ?? (() => {});
  return (
    <div className="app" data-compact={compact}>
      {/* Polite live region: gets the text when the badge first appears, empty after Dismiss. */}
      <div className="sr-only" role="status">
        {leaving ? 'Signing out…' : badge ? `Update ${badge.latest} available.` : ''}
      </div>
      <a className="skip-link" href="#main" onClick={(event) => {
        // The wishlist uses the hash for its active tab.
        event.preventDefault();
        document.getElementById('main')?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }}>
        Skip to content
      </a>
      <aside id="sidebar" className="sidebar" aria-label="Navigation">
        <NavLink path="/" current={null} onNavigate={onNavigate} className="brand">
          <ProductMark size={38} />
          <span className="brand-title">Games Collection</span>
        </NavLink>
        <Destinations path={path} onNavigate={onNavigate} counts={counts} />
        <div className="sidebar-foot vfoot">
          {badge && <UpdateBadge badge={badge} onDismiss={dismiss} />}
          <div className="nav">
            <NavLink path="/settings" current={path} onNavigate={onNavigate}>
              <Icon name="settings" />
              Settings
            </NavLink>
          </div>
          {onSignOut && (
            <button type="button" className="nav-btn" disabled={leaving} onClick={onSignOut}>
              <Icon name="logout" />
              {leaving ? 'Signing out…' : 'Sign out'}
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
          <button type="button" className="icon-btn rail-toggle" aria-controls="sidebar"
            aria-label="Compact sidebar" title={compact ? 'Expand sidebar' : 'Compact sidebar'}
            aria-pressed={compact} onClick={toggleSidebar}>
            <Icon name="sidebar" />
          </button>
          <SearchBox key={String(path) + (onSubmitSearch ? '-global' : '')}
            value={onSubmitSearch ? '' : q} onChange={onSearch} onSubmit={onSubmitSearch}
            noun={onSubmitSearch ? 'games' : searchNoun} />
          <span className="spacer" />
          {theme && onCycleTheme && (
            <button type="button" className="icon-btn theme-cycle" onClick={onCycleTheme}
              title={`Theme: ${theme}. Activate to change.`} aria-label={`Theme: ${theme}. Activate to change.`}>
              <Icon name={theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon'} />
            </button>
          )}
          <MoreMenu
            key={'more-' + path}
            path={path}
            onNavigate={onNavigate}
            onSignOut={onSignOut}
            leaving={leaving}
            version={version ?? null}
            badge={badge ?? null}
            onDismissUpdate={dismiss}
          />
        </header>
        <main className="content" id="main" tabIndex={-1} ref={main}>
          {children}
        </main>
      </div>
      <Destinations path={path} onNavigate={onNavigate} mobile />
      {/* A new page starts with the menu closed. */}
      <AddMenu key={path ?? ''} wishlist={path === '/wishlist'} onAdd={onAdd} />
    </div>
  );
}
