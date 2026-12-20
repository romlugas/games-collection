// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Shell } from '../components/Shell';

afterEach(() => {
  cleanup();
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

it.each([['.nav.halo','ArrowDown','ArrowUp'],['.bottom-nav','ArrowRight','ArrowLeft']])(
  'moves focus on %s without changing native destinations', (nav, next, prev) => {
    const { container, onNavigate } = setup();
    const links = container.querySelectorAll<HTMLAnchorElement>(nav+' a');
    expect(Array.from(links, a=>a.getAttribute('href'))).toEqual(['/','/consoles','/wishlist','/stats']);
    links[0].focus();
    for (const [key,index] of [[prev,3],[next,0],['End',3],['Home',0],[next,1]] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(document.activeElement).toBe(links[index]);
    }
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.click(links[1]);
    expect(onNavigate).toHaveBeenCalledWith('/consoles');
  });

it('restores the compact rail preference', () => {
  const { unmount } = setup();
  const toggle = () => screen.getByRole('button', { name: 'Compact sidebar' });
  fireEvent.click(toggle());
  unmount();
  setup();
  expect(toggle().getAttribute('aria-pressed')).toBe('true');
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
