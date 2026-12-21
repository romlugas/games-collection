// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveFilters } from '../components/ActiveFilters';
import { FilterBar } from '../components/FilterBar';
import { FilterSheet } from '../components/FilterSheet';
import { activeFilterCount, computeFacets } from '../filterModel';
import { applyMotion } from '../motion';
import type { Filters } from '../types';
import { DEFAULT_FILTERS } from '../url';
import { game } from './helpers';

const games = [
  game({ id: 1, platform: 'Switch', status: 'owned', genres: ['Action', 'RPG'] }),
  game({ id: 2, platform: 'Switch', progress: 'completed', genres: ['Action'] }),
  game({ id: 3, platform: 'PS5', progress: 'playing', genres: ['Puzzle'] }),
  game({ id: 4, platform: 'PC', status: 'wishlist', genres: ['Horror'] }),
];
const facets = computeFacets(games);
const changes = vi.fn();

function Bar({ initial = {} }: { initial?: Partial<Filters> }) {
  const [filters, setFilters] = useState<Filters>({ ...DEFAULT_FILTERS, ...initial });
  const change = (patch: Partial<Filters>) => {
    changes(patch);
    setFilters((f) => ({ ...f, ...patch }));
  };
  return (
    <>
      <FilterBar filters={filters} facets={facets} total={3} activeCount={activeFilterCount(filters)} onChange={change} onOpenSheet={() => {}} />
      <ActiveFilters filters={filters} onChange={change} />
    </>
  );
}

const trigger = (name: RegExp) => within(screen.getByRole('group', { name: 'Filter and sort games' })).getByRole('button', { name });
const options = (list: string) => within(screen.getByRole('listbox', { name: list })).getAllByRole('option').map((o) => o.textContent);
const key = (k: string, extra = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...extra });

beforeEach(() => applyMotion('off'));
afterEach(() => {
  cleanup();
  changes.mockClear();
  applyMotion('full');
  vi.useRealTimers();
});

describe('filter bar triggers', () => {
  it('are listbox buttons that point at their menu', () => {
    render(<Bar />);
    for (const name of [/^Status/, /^Platform/, /^Genre/, /^Sort by/]) {
      const b = trigger(name);
      expect(b.getAttribute('aria-haspopup')).toBe('listbox');
      expect(b.getAttribute('aria-expanded')).toBe('false');
      expect(document.getElementById(b.getAttribute('aria-controls')!)?.getAttribute('role')).toBe('listbox');
    }
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('show one value by name and several as a count', () => {
    render(<Bar initial={{ status: ['unplayed', 'completed'], platform: 'Switch' }} />);
    expect(trigger(/^Platform/).textContent).toBe('Platform: Switch1');
    expect(trigger(/^Status/).textContent).toContain(', 2 selected: Unplayed, Completed');
    expect(trigger(/^Genre/).textContent).toBe('Genre');
  });
});

describe('filter bar menus', () => {
  it('opens with focus in the list and Esc returns focus to the trigger', () => {
    render(<Bar />);
    const b = trigger(/^Status/);
    fireEvent.click(b);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('listbox', { name: 'Status' }));
    key('Escape');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(b);
  });

  it('opens from the keyboard with an arrow key', () => {
    render(<Bar />);
    trigger(/^Platform/).focus();
    key('ArrowDown');
    expect(screen.getByRole('listbox', { name: 'Platform' })).toBeTruthy();
  });

  it('closes on an outside click and when the trigger is clicked again', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Status/));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(trigger(/^Status/));
    fireEvent.click(trigger(/^Status/));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes on Tab, leaving from the trigger', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Genre/));
    key('Tab');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger(/^Genre/));
  });

  it('Status is multi-select with counts and stays open', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Status/));
    const list = screen.getByRole('listbox', { name: 'Status' });
    expect(list.getAttribute('aria-multiselectable')).toBe('true');
    expect(options('Status')).toEqual(['Unplayed0', 'Backlog0', 'Playing1', 'On Hold0', 'Completed1', '100% Completed0', 'Dropped0', 'Replaying0', 'Not set1']);
    key(' ');
    key('ArrowDown');
    key('Enter');
    expect(changes.mock.calls.map((c) => c[0])).toEqual([{ status: ['unplayed'] }, { status: ['unplayed', 'backlog'] }]);
    expect(within(list).getAllByRole('option').map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'true', ...Array(7).fill('false')]);
    expect(list.getAttribute('aria-activedescendant')).toBe(within(list).getAllByRole('option')[1].id);
    expect(trigger(/^Status/).getAttribute('aria-expanded')).toBe('true');
  });

  it('Platform is single-select with counts and closes on a pick', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Platform/));
    expect(screen.getByRole('listbox', { name: 'Platform' }).hasAttribute('aria-multiselectable')).toBe(false);
    expect(options('Platform')).toEqual(['All platforms3', 'Switch2', 'PS51']);
    key('End');
    key('Enter');
    expect(changes).toHaveBeenCalledWith({ platform: 'PS5' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger(/^Platform/));
  });

  it('keeps a platform from the URL that is not in the collection, so it can be cleared', () => {
    render(<Bar initial={{ platform: 'Saturn' }} />);
    fireEvent.click(trigger(/^Platform/));
    expect(options('Platform')).toEqual(['All platforms3', 'Saturn0', 'Switch2', 'PS51']);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /All platforms/ }));
    expect(changes).toHaveBeenCalledWith({ platform: '' });
  });

  it('Genre lists every genre, selected first, and keeps the order while open', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Genre/));
    const before = ['Action2', 'Puzzle1', 'RPG1'];
    expect(screen.getByRole('listbox', { name: 'Genre' }).getAttribute('aria-multiselectable')).toBe('true');
    expect(options('Genre')).toEqual(before);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /RPG/ }));
    expect(changes).toHaveBeenCalledWith({ genre: ['RPG'] });
    expect(options('Genre')).toEqual(before);
    key('Escape');
    fireEvent.click(trigger(/^Genre/));
    expect(options('Genre')).toEqual(['RPG1', 'Action2', 'Puzzle1']);
  });

  it('opens one menu at a time', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Status/));
    fireEvent.mouseDown(trigger(/^Genre/));
    fireEvent.click(trigger(/^Genre/));
    expect(screen.getAllByRole('listbox')).toHaveLength(1);
  });

  it('stays visible while it fades out, and is hidden afterwards', () => {
    applyMotion('full');
    vi.useFakeTimers();
    render(<Bar />);
    const b = trigger(/^Status/);
    fireEvent.click(b);
    const list = document.getElementById(b.getAttribute('aria-controls')!)!;
    key('Escape');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(list.hidden).toBe(false);
    expect(list.classList.contains('is-closing')).toBe(true);
    act(() => void vi.runAllTimers());
    expect(list.hidden).toBe(true);
  });
});

describe('leaving a menu', () => {
  it('closes on Shift+Tab, leaving from the trigger', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Platform/));
    key('Tab', { shiftKey: true });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger(/^Platform/));
  });

  it('closes when focus moves to a control outside it', () => {
    render(<Bar />);
    fireEvent.click(trigger(/^Status/));
    act(() => screen.getByRole('button', { name: 'List' }).focus());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'List' }));
  });
});

describe('chips under the bar', () => {
  it('Clear all removes every filter and resets the triggers', () => {
    render(<Bar initial={{ status: ['unplayed'], platform: 'PS5', genre: ['RPG'] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(changes).toHaveBeenCalledWith({ q: '', platform: '', status: [], genre: [] });
    expect(screen.queryByRole('group', { name: 'Active filters' })).toBeNull();
    for (const name of ['Status', 'Platform', 'Genre']) expect(trigger(new RegExp(`^${name}`)).textContent).toBe(name);
  });
});

describe('phone Filters button', () => {
  it('shows the number of selected values and opens the sheet', () => {
    const open = vi.fn();
    const filters: Filters = { ...DEFAULT_FILTERS, q: 'x', status: ['unplayed', 'playing'], platform: 'PS5', genre: ['RPG'] };
    render(<FilterBar filters={filters} facets={facets} total={3} activeCount={activeFilterCount(filters)} onChange={changes} onOpenSheet={open} />);
    fireEvent.click(trigger(/^Filters & sort · 4$/));
    expect(open).toHaveBeenCalledOnce();
  });
});

describe('empty collection', () => {
  it('has an empty Genre menu with a message and only "All platforms"', () => {
    render(<FilterBar filters={DEFAULT_FILTERS} facets={computeFacets([])} total={0} activeCount={0} onChange={changes} onOpenSheet={() => {}} />);
    fireEvent.click(trigger(/^Genre/));
    expect(screen.getByText('No genres yet')).toBeTruthy();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    key('ArrowDown');
    key('Enter');
    expect(changes).not.toHaveBeenCalled();
    key('Escape');
    fireEvent.click(trigger(/^Platform/));
    expect(options('Platform')).toEqual(['All platforms0']);
  });
});

describe('sort menu', () => {
  it('lets Tab reach the order buttons and closes on Esc from there', () => {
    render(<Bar />);
    const b = trigger(/^Sort by/);
    fireEvent.click(b);
    key('Tab');
    expect(b.getAttribute('aria-expanded')).toBe('true');
    screen.getByRole('button', { name: 'Desc' }).focus();
    key('Escape');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(b);
  });
});

describe('no minimum rating', () => {
  it('has no rating control or chip in the bar', () => {
    render(<Bar initial={{ status: ['unplayed'], platform: 'PS5', genre: ['RPG'] }} />);
    expect(screen.queryByText(/minimum rating/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove filter Rating/ })).toBeNull();
  });

  it('has no rating group in the phone sheet', () => {
    render(<FilterSheet filters={DEFAULT_FILTERS} facets={facets} allTotal={3} matching={3} onChange={() => {}} onReset={() => {}} onClose={() => {}} />);
    expect(screen.queryByText(/minimum rating/i)).toBeNull();
    expect(screen.getByRole('group', { name: 'Genre' })).toBeTruthy();
  });
});
