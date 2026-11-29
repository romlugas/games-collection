import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import type { ThemeMode } from '../theme';
import type { RoutePath } from '../url';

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

export function Shell({
  path,
  q,
  onSearch,
  onNavigate,
  theme,
  onCycleTheme,
  onAdd,
  filters,
  children,
}: {
  path: RoutePath | null;
  q: string;
  onSearch: (q: string) => void;
  onNavigate: (path: RoutePath) => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onAdd: () => void;
  /** Rendered in the sidebar below the navigation (desktop only). */
  filters?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="app">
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
      </aside>
      <div className="main">
        <header className="topbar">
          <SearchBox value={q} onChange={onSearch} />
          <span className="spacer" />
          <button
            type="button"
            className="icon-btn"
            onClick={onCycleTheme}
            aria-label={`Theme: ${THEME_LABEL[theme]}. Activate to change.`}
            title={`${THEME_LABEL[theme]} theme`}
          >
            <Icon name={THEME_ICON[theme]} />
          </button>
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
