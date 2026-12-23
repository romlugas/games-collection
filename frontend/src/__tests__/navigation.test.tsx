// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useNavigationSetting } from '../navigation';
import { Shell } from '../components/Shell';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  vi.useRealTimers();
});

function setup() {
  const onSearch = vi.fn();
  const onNavigate = vi.fn();
  const props = { onSearch, onNavigate, onAdd: vi.fn(), q: '', children: 'Content' };
  const rendered = render(<Shell {...props} path="/" />);
  return { ...rendered, props, onSearch, onNavigate };
}

it('identifies the develop image by its short revision only in preview builds', () => {
  vi.stubEnv('VITE_DEVELOP_SHA', '');
  const { rerender, props } = setup();
  expect(screen.queryByText(/^DEV ·/)).toBeNull();
  const sha = 'f1586c84b83d38d7d31c14e5748ae34cf62c7b02';
  vi.stubEnv('VITE_DEVELOP_SHA', sha);
  rerender(<Shell {...props} path="/" />);
  expect(screen.getByText('DEV · f1586c8').title).toBe(sha);
});

it.each([
  ['.nav','halo','ArrowDown','ArrowUp'], ['.bottom-nav','halo','ArrowRight','ArrowLeft'],
  ['.nav','compact','ArrowDown','ArrowUp'], ['.bottom-nav','compact','ArrowRight','ArrowLeft'],
])(
  'moves focus on %s in %s mode without changing native destinations', (nav, mode, next, prev) => {
    localStorage.setItem('gc.sidebar', mode);
    const { container, onNavigate } = setup();
    const links = container.querySelectorAll<HTMLAnchorElement>(nav+'.'+mode+' a');
    expect(Array.from(links, a=>a.getAttribute('href'))).toEqual(['/','/virtual','/consoles','/wishlist','/stats','/settings']);
    links[0].focus();
    for (const [key,index] of [[prev,5],[next,0],['End',5],['Home',0],[next,1]] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(document.activeElement).toBe(links[index]);
    }
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(links[1], { key: ' ' });
    expect(onNavigate).toHaveBeenCalledWith('/virtual');
    fireEvent.click(links[1]);
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

it('keeps the active link, focus and counts when another tab changes or clears the preference', () => {
  localStorage.setItem('gc.sidebar', 'expanded');
  const { props, rerender, container } = setup();
  rerender(<Shell {...props} path="/wishlist" counts={{ consoles: 8, wishlist: 5 }} />);
  const link = container.querySelector<HTMLAnchorElement>('.nav.halo a[aria-current]')!;
  link.focus();
  expect(link.getAttribute('href')).toBe('/wishlist');
  expect(link.parentElement!.style.getPropertyValue('--ss-index')).toBe('3');
  localStorage.setItem('gc.sidebar', 'compact');
  fireEvent(window, new StorageEvent('storage', { key: 'gc.sidebar' }));
  expect(container.querySelector('.nav.compact a[aria-current]')).toBe(link);
  expect(document.activeElement).toBe(link);
  expect(link.querySelector('.count')?.textContent).toBe('5');
  localStorage.clear();
  fireEvent(window, new StorageEvent('storage', { key: null }));
  expect(container.querySelector('.nav.halo a[aria-current]')).toBe(link);
});

it('can switch menus when device storage is unavailable', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  const { result } = renderHook(useNavigationSetting);
  expect(result.current.mode).toBe('halo');
  act(() => result.current.set('compact'));
  expect(result.current.mode).toBe('compact');
});

it('restores Classic on tablet and desktop after switching to the phone dock', () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal('matchMedia', matchMedia);
  localStorage.setItem('gc.sidebar', 'expanded');
  const {container} = setup();
  expect(container.querySelector('.nav.expanded')).not.toBeNull();
  expect(matchMedia).toHaveBeenCalledWith('(min-width: 761px)');
  media.matches = false;
  act(() => { media.dispatchEvent(new Event('change')); });
  expect(container.querySelector('.nav.halo')).not.toBeNull();
  expect(localStorage.getItem('gc.sidebar')).toBe('expanded');
  media.matches = true;
  act(() => { media.dispatchEvent(new Event('change')); });
  expect(container.querySelector('.nav.expanded')).not.toBeNull();
});

it('restores the compact rail with search first in the toolbar', () => {
  localStorage.setItem('gc.sidebar', 'compact');
  const { container } = setup();
  expect(container.querySelector('.nav.compact')).not.toBeNull();
  expect(container.querySelector('.topbar')?.firstElementChild).toBe(screen.getByRole('search'));
});

it('cancels a pending search on navigation or clear', () => {
  vi.useFakeTimers();
  const { props, rerender, onSearch } = setup();
  const type = () => fireEvent.change(screen.getByRole('searchbox'), {target:{value:'Mario'}});
  type();
  rerender(<Shell {...props} path="/consoles" searchNoun="consoles" />);
  act(() => vi.advanceTimersByTime(310));
  expect(onSearch).not.toHaveBeenCalled();
  type();
  fireEvent.click(screen.getByRole('button',{name:'Clear search'}));
  act(() => vi.advanceTimersByTime(310));
  expect(onSearch.mock.calls).toEqual([['']]);
  expect(document.activeElement).toBe(screen.getByRole('searchbox'));
});

it('searches from settings on submit and respects a modal focus trap', () => {
  const { props, rerender, onSearch } = setup();
  const submit = vi.fn();
  rerender(<Shell {...props} path="/settings" onSubmitSearch={submit} />);
  fireEvent.keyDown(window,{key:'/'});
  const field = screen.getByRole('searchbox');
  expect(document.activeElement).toBe(field);
  fireEvent.change(field,{target:{value:'  Zelda '}});
  fireEvent.click(screen.getByRole('button',{name:'Search collection'}));
  expect(submit).toHaveBeenCalledWith('Zelda');
  expect(onSearch).not.toHaveBeenCalled();
  rerender(<Shell {...props} path="/"><div role="dialog" aria-modal="true"><button>Close</button></div></Shell>);
  const close=screen.getByText('Close');
  close.focus();
  fireEvent.keyDown(close,{key:'/'});
  expect(document.activeElement).toBe(close);
});

it('keeps the Games Collection link named and the two Saturne masks independent', () => {
  const { props, rerender } = setup();
  rerender(<Shell {...props} path="/" version="0.12.0" />);
  const home = screen.getByRole('link', {name:'Games Collection'});
  fireEvent.click(screen.getByRole('button', {name:'More'}));
  const rail = home.querySelector('svg.product-mark')!;
  const menu = document.querySelector('#more-panel svg.product-mark')!;
  for (const mark of [rail,menu]) {
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    const id = mark.querySelector('mask')!.id;
    expect(mark.querySelector('g[mask]')!.getAttribute('mask')).toBe(`url(#${id})`);
  }
  expect(rail.querySelector('mask')!.id).not.toBe(menu.querySelector('mask')!.id);
});
