// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Collection } from '../components/Collection';
import { NowPlaying } from '../components/NowPlaying';
import { ShelfCover } from '../components/ShelfParts';
import { SkeletonGrid } from '../components/States';
import { game } from './helpers';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function mount(view: 'grid' | 'list') {
  const item = game({ title: 'Summit', rating: 7 });
  const actions = { onOpen: vi.fn(), onStatus: vi.fn(), onSort: vi.fn() };
  const { container } = render(
    <Collection games={[item]} view={view} sort="rating" order="desc" {...actions} />
  );
  return { item, container, ...actions };
}

it.each(['grid', 'list'] as const)('supports keyboard quick actions outside the %s scroll container', view => {
  const { item, container, onStatus, onOpen } = mount(view);
  const trigger = screen.getByRole('button', { name: 'Quick actions for Summit' });
  fireEvent.click(trigger);
  expect(container.contains(screen.getByRole('menu'))).toBe(false);
  const items = screen.getAllByRole('menuitem');
  expect(document.activeElement).toBe(items[0]);
  fireEvent.keyDown(items[0], { key: 'ArrowUp' });
  expect(document.activeElement).toBe(items[items.length - 1]);
  fireEvent.keyDown(items[items.length - 1], { key: 'Escape' });
  expect(document.activeElement).toBe(trigger);
  expect(screen.queryByRole('menu')).toBeNull();
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as playing' }));
  expect(onStatus).toHaveBeenCalledWith(item, 'playing');
  expect(onOpen).not.toHaveBeenCalled();
  expect(screen.queryByRole('menu')).toBeNull();
});

it('announces the list sort order and lets the user reverse it', () => {
  const { onSort } = mount('list');
  expect(screen.getByRole('columnheader', { name: 'Rating' }).getAttribute('aria-sort')).toBe('descending');
  fireEvent.click(screen.getByRole('button', { name: 'Rating' }));
  expect(onSort).toHaveBeenCalledWith('rating');
});

it('retries the image when a broken cover is replaced', () => {
  const { container, rerender } = render(<ShelfCover game={game({ coverUrl: '/missing.png' })} />);
  fireEvent.error(container.querySelector('img')!);
  expect(screen.getByText('No cover')).toBeTruthy();
  rerender(<ShelfCover game={game({ coverUrl: '/fixed.png' })} />);
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/fixed.png');
  expect(screen.queryByText('No cover')).toBeNull();
});

it('remembers the collapsed playing row without losing the completion action', () => {
  const current = game({ progress: 'playing' });
  const props = { games: [current], onDone: vi.fn(), onOpen: vi.fn() };
  const { unmount } = render(<NowPlaying {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  unmount();
  render(<NowPlaying {...props} />);
  expect(screen.queryByRole('list')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done · Mark Game as completed' }));
  expect(props.onDone).toHaveBeenCalledWith(current);
});

it.each(['grid', 'list'] as const)('announces one loading status in %s view', view => {
  render(<SkeletonGrid view={view} label="Loading your collection" />);
  const status = screen.getByRole('status', { name: 'Loading your collection' });
  expect(status.dataset.view).toBe(view);
  expect(status.getAttribute('aria-busy')).toBe('true');
});
