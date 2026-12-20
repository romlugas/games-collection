// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ConfirmDelete } from '../components/ConfirmDelete';
import { Modal } from '../components/Modal';
import { isolateDialog } from '../dialogFocus';
import { applyTheme } from '../theme';
import boot from '../../public/theme-init.js?raw';

const noop = () => {};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.querySelector('meta[name="theme-color"]')?.remove();
  document.documentElement.removeAttribute('data-obsidian');
  document.documentElement.removeAttribute('data-theme');
});

it('restores only the elements hidden by this layer', () => {
  const {container} = render(<div><main /><aside /><div role="dialog" /></div>);
  const previous = container.querySelector('aside')!;
  previous.setAttribute('inert','');
  const restore = isolateDialog(screen.getByRole('dialog'));
  expect(container.querySelector('main')!.hasAttribute('inert')).toBe(true);
  restore();
  expect(container.querySelector('main')!.hasAttribute('inert')).toBe(false);
  expect(previous.hasAttribute('inert')).toBe(true);
});

it('returns from a confirmation to the editor while keeping the page out of reach', () => {
  const stack = (depth: number) => <>
    <main>Collection</main>
    {depth >= 1 && <Modal title="Edit" onClose={noop}><button>Remove</button></Modal>}
    {depth === 2 && <ConfirmDelete title="Sample" busy={false} error={null} onCancel={noop} onConfirm={noop} />}
  </>;
  const {container,rerender} = render(stack(1));
  const remove = screen.getByText('Remove');
  remove.focus();
  rerender(stack(2));
  expect(remove.closest('[inert]')).toBeTruthy();
  expect(screen.getByRole('alertdialog').closest('[inert]')).toBeNull();
  rerender(stack(1));
  expect(remove.closest('[inert]')).toBeNull();
  expect(document.activeElement).toBe(remove);
  expect(container.querySelector('main')!.hasAttribute('inert')).toBe(true);
  rerender(stack(0));
  expect(container.querySelector('[inert]')).toBeNull();
});

it('keeps focus in the alert while deleting and restores Cancel after a failure', () => {
  const dialog = (busy: boolean) => <ConfirmDelete title="Sample" busy={busy} error={busy ? null : 'Retry'} onCancel={noop} onConfirm={noop} />;
  const {rerender} = render(dialog(false));
  rerender(dialog(true));
  expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
  rerender(dialog(false));
  expect(document.activeElement).toBe(screen.getByRole('button',{name:'Cancel'}));
});

it('uses the active palette for the browser bar at startup and after a preference change', () => {
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  document.head.appendChild(meta);
  localStorage.setItem('gc-theme','dark');
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  new Function(boot)();
  expect(meta.content).toBe('#100f0f');
  applyTheme('system');
  expect(meta.content).toBe('#f6f3ee');
  applyTheme('dark');
  expect(meta.content).toBe('#100f0f');
});
