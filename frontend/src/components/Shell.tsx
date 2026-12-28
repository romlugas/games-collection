import { currentIdentity } from '../identity';
import { OfflineStatus } from './OfflineSettings';
import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { NavigationContext, useNavigationSetting } from '../navigation';
import type { ThemeMode } from '../theme';
import { Icon, type IconName } from '../icons';
import { AddMenu, type AddKind } from './AddMenu';
import type { RoutePath } from '../url';
import type { UpdateBadge as Badge } from '../updateModel';
import { AppMark, AtlasWordmark } from './Brand';
import { UpdateBadge } from './UpdateBadge';
import { useCardHalo } from '../useCardHalo';

const NAV: { path: RoutePath; label: string; short: string; icon: IconName }[] = [
  { path: '/', label: 'Collection', short: 'Collection', icon: 'library' },
  { path: '/virtual', label: 'Virtual collection', short: 'Virtual', icon: 'monitor' },
  { path: '/consoles', label: 'Consoles', short: 'Consoles', icon: 'console' },
  { path: '/wishlist', label: 'Wishlist', short: 'Wishlist', icon: 'favorite' },
  { path: '/stats', label: 'Statistics', short: 'Stats', icon: 'chart' },
  { path: '/settings', label: 'Settings', short: 'Settings', icon: 'settings' },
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

// On tablets a trackpad can move over the last tapped link without a new pointerover.
function trackSidebarPointer(event: React.PointerEvent<HTMLElement>) {
  event.currentTarget.toggleAttribute('data-touch', event.pointerType === 'touch');
}

function Destinations({ path, onNavigate, counts, mobile = false }: {
  path: RoutePath | null;
  onNavigate: (path: RoutePath) => void;
  counts?: Counts | null;
  mobile?: boolean;
}) {
  const { mode } = useContext(NavigationContext);
  const active = NAV.findIndex(item => item.path === path);
  // Use Obsidian's dock and bar surfaces with real links for open-in-new-tab and counts.
  const surface = mobile ? 'bottom-nav ss-dock ss-horizontal'
    : mode === 'halo' ? 'nav ss-dock ss-vertical' : mode === 'compact' ? 'nav ss-compact' : 'nav';
  return (
    <nav
      className={`${surface} ${mode}`}
      aria-label="Main"
      style={{ '--ss-index': active, '--nav-size': NAV.length } as CSSProperties}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing) return;
        const links = Array.from(e.currentTarget.querySelectorAll('a'));
        const i = links.findIndex(a => a === e.target);
        if (i < 0) return;
        if (e.key === ' ') {
          e.preventDefault();
          if (!e.repeat) links[i].click();
          return;
        }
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
      {mode === 'halo' && active >= 0 && <i aria-hidden="true" />}
      {NAV.map(n => (
        <NavLink key={n.path} path={n.path} current={path} onNavigate={onNavigate}>
          <Icon name={n.icon} />
          <span className="nav-label">{mobile ? n.short : n.label}</span>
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
function MoreMenu({ version, badge, onDismissUpdate }: {
  version: string | null;
  badge: Badge | null;
  onDismissUpdate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('.more-panel a, .more-panel button, .more-panel .app-version')?.focus();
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
          {version && (
            <>
              {badge && <hr />}
              <p className="app-version" tabIndex={-1}>
                <AppMark size={28} />
                <span><span className="sr-only">App version </span><AtlasWordmark height={10} /> v{version}</span>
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
  detailOpen = false,
  hideAdd = false,
  q,
  onSearch,
  onSubmitSearch,
  theme,
  onCycleTheme,
  onNavigate,
  onAdd,
  leaving,
  version,
  badge,
  onDismissUpdate,
  counts,
  searchNoun = 'games',
  children,
}: {
  path: RoutePath | null;
  detailOpen?: boolean;
  hideAdd?: boolean;
  q: string;
  onSearch: (q: string) => void;
  onSubmitSearch?: (q: string) => void;
  theme?: ThemeMode;
  onCycleTheme?: () => void;
  onNavigate: (path: RoutePath) => void;
  /** A choice of the + menu. On the Wishlist page both choices add to the wishlist. */
  onAdd: (kind: AddKind) => void;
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
  const main = useCardHalo(!detailOpen);
  const navigation = useNavigationSetting();
  const dismiss = onDismissUpdate ?? (() => {});
  return <NavigationContext.Provider value={navigation}>
    <div className="app" data-navigation={navigation.mode}>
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
      <aside className="sidebar" aria-label="Navigation"
        onPointerOver={trackSidebarPointer} onPointerMove={trackSidebarPointer}>
        <NavLink path="/" current={null} onNavigate={onNavigate} className="brand">
          <AppMark size={38} />
          <span className="brand-title nav-label"><AtlasWordmark height={13} /></span>
        </NavLink>
        <Destinations path={path} onNavigate={onNavigate} counts={counts} />
        <div className="sidebar-foot vfoot">
          {badge && <UpdateBadge badge={badge} onDismiss={dismiss} />}
          {version && (
            <p className="app-version" tabIndex={-1}>
              <span className="sr-only">App version </span>v{version}
            </p>
          )}
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <SearchBox key={String(path) + (onSubmitSearch ? '-global' : '')}
            value={onSubmitSearch ? '' : q} onChange={onSearch} onSubmit={onSubmitSearch}
            noun={onSubmitSearch ? 'games' : searchNoun} />
          <span className="spacer" />
          {currentIdentity() && <button className="account-link" onClick={()=>onNavigate('/settings')}
            aria-label={'My account · '+currentIdentity()?.user.name} title={currentIdentity()?.user.name}>
            <b aria-hidden="true">{currentIdentity()?.user.name.slice(0,1).toUpperCase()}</b>
            <span>{currentIdentity()?.user.name}</span></button>}
          <OfflineStatus onOpen={() => {
            if (path !== '/settings') onNavigate('/settings');
            requestAnimationFrame(() => document.getElementById('offline-heading')?.focus());
          }} />
          {import.meta.env.VITE_DEVELOP_SHA && (
            <span className="develop-badge" title={import.meta.env.VITE_DEVELOP_SHA}>
              DEV · {import.meta.env.VITE_DEVELOP_SHA.slice(0, 7)}
            </span>
          )}
          {theme && onCycleTheme && (
            <button type="button" className="icon-btn theme-cycle" onClick={onCycleTheme}
              title={`Theme: ${theme}. Activate to change.`} aria-label={`Theme: ${theme}. Activate to change.`}>
              <Icon name={theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon'} />
            </button>
          )}
          {(version || badge) && <MoreMenu
            key={'more-' + path}
            version={version ?? null}
            badge={badge ?? null}
            onDismissUpdate={dismiss}
          />}
        </header>
        <main className="content" id="main" tabIndex={-1} ref={main}>
          {children}
        </main>
      </div>
      <Destinations path={path} onNavigate={onNavigate} mobile />
      {/* A new page starts with the menu closed. */}
      {!hideAdd && <AddMenu key={path ?? ''} wishlist={path === '/wishlist'} onAdd={onAdd} />}
    </div>
  </NavigationContext.Provider>;
}
