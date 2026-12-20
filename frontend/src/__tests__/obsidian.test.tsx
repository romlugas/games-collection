// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useTheme } from '../theme';
import { Icon } from '../icons';
import { iconNames } from '@shradsoft/ui';
import { Rating, StatusChip } from '../components/ShelfParts';
import boot from '../../public/theme-init.js?raw';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute('data-obsidian');
  document.documentElement.removeAttribute('data-theme');
});

describe('Obsidian integration', () => {
  it.each([
    ['system', true, 'dark'],
    ['system', false, 'light'],
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    ['unknown', true, 'dark'],
  ] as const)('resolves %s before and after mount (OS dark %s)', (mode, matches, expected) => {
    vi.stubGlobal('matchMedia', () => ({ matches }));
    localStorage.setItem('gc-theme', mode);
    new Function(boot)();
    const root = document.documentElement;
    expect(root.dataset.obsidian).toBe(expected);
    renderHook(useTheme);
    expect(root.dataset.obsidian).toBe(expected);
    expect(root.dataset.theme).toBe(['light','dark'].includes(mode) ? mode : undefined);
  });

  it('only follows live system changes in automatic mode, including storage resets', () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', () => media);
    const { result } = renderHook(useTheme);
    const root = document.documentElement;
    const change = () => {
      media.matches = !media.matches;
      media.dispatchEvent(new Event('change'));
    };
    act(change);
    expect(root.dataset.obsidian).toBe('dark');
    act(() => result.current.set('dark'));
    act(change);
    expect(root.dataset.obsidian).toBe('dark');
    localStorage.clear();
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null })); });
    expect(root.dataset.obsidian).toBe('light');
    expect(root.dataset.theme).toBeUndefined();
  });

  it('renders all Prisme names and aliases as decorative two-tone SVGs', () => {
    const names = [...iconNames, 'library', 'plus', 'x', 'alert', 'grid'] as const;
    const { container } = render(<>{names.map(name => <Icon key={name} name={name} />)}</>);
    const svgs = container.querySelectorAll('.icon.prisme svg[aria-hidden="true"]');
    expect(svgs.length).toBe(names.length);
    for (const svg of svgs) {
      expect(svg.querySelector('path[fill]')).not.toBeNull();
      expect(svg.querySelector('path:not([fill])')).not.toBeNull();
    }
  });

  it('keeps half stars precise and statuses readable without the pictograms', () => {
    const { container } = render(<><Rating rating={7} /><StatusChip status="completed" /></>);
    expect(container.querySelector('.rstars-fg')?.getAttribute('style')).toContain('70%');
    expect(container.querySelectorAll('.rstars-fg svg')).toHaveLength(5);
    expect(container.querySelector('.status')?.textContent).toBe('Completed');
    expect(container.querySelector('.status .prisme')).toBeTruthy();
  });

  it('keeps sizing hooks for the collection and console glyphs', () => {
    const { container, rerender } = render(<Icon name="library" className="icon-sm" />);
    expect(container.querySelector('.icon-sm svg[aria-hidden=true] path[fill]')).toBeTruthy();
    rerender(<Icon name="console" />);
    expect(container.querySelector('.icon.prisme svg[aria-hidden=true]')).toBeTruthy();
  });
});
