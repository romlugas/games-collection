// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ConsoleDetail, SerialNumber } from '../components/ConsoleDetail';
import { ConsoleDialog } from '../components/ConsoleDialog';
import { ConsoleMedia } from '../components/ConsoleMedia';
import { WishlistTabs } from '../components/Wishlist';
import { consoleFx } from './helpers';

const noop = () => {};
const item = consoleFx({ serialNumber: 'sample-serial', notes: 'First note' });
const editor = { console: item, countGames: () => 0, onClose: noop, onSaved: noop };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function background() {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('falls back from personal photo to model, family and logo, then retries on a model change', () => {
  const c = consoleFx({ platform: 'PS2', model: 'ps2-slim', imageUrl: '/covers/logo.png', photoUrl: '/covers/unit.jpg' });
  const view = render(<ConsoleMedia console={c} />);
  const img = () => view.container.querySelector('img')!;
  for (const url of ['/covers/unit.jpg', '/consoles/ps2-slim.webp', '/consoles/ps2-original.webp']) {
    expect(img().getAttribute('src')).toBe(url);
    fireEvent.error(img());
  }
  expect(img().getAttribute('src')).toBe('/covers/logo.png');
  view.rerender(<ConsoleMedia console={{ ...c, model: 'ps2-original', photoUrl: null }} />);
  expect(img().getAttribute('src')).toBe('/consoles/ps2-original.webp');
});

it('only lets the owner copy a revealed serial and hides it on leaving the tab', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const announce = vi.fn();
  render(<SerialNumber serial="sample-serial" onAnnounce={announce} />);
  click('Show serial number');
  click('Copy serial number');
  await waitFor(() => expect(announce).toHaveBeenCalledWith('Serial number copied'));
  expect(writeText).toHaveBeenCalledWith('sample-serial');
  background();
  expect(screen.queryByText('sample-serial')).toBeNull();
  expect(screen.queryByLabelText('Copy serial number')).toBeNull();
});

it('masks the serial after a status change or when the editor goes into the background', () => {
  render(<ConsoleDialog {...editor} />);
  const field = () => screen.getByLabelText('Serial number') as HTMLInputElement;
  expect(field().type).toBe('password');
  click('Show serial number');
  expect(field().type).toBe('text');
  background();
  expect(field().type).toBe('password');
  click('Show serial number');
  fireEvent.click(screen.getByRole('radio', { name: 'Wishlist' }));
  expect(screen.queryByLabelText('Serial number')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: 'Owned' }));
  expect(field().type).toBe('password');
  expect(field().value).toBe(item.serialNumber);
});

it('keeps focus on the safe choice and releases the scroll lock when both dialogs close', () => {
  const close = vi.fn();
  const before = document.body.style.overflow;
  const { unmount } = render(<ConsoleDialog {...editor} onClose={close} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Unsaved' } });
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep editing' }));
  expect(close).not.toHaveBeenCalled();
  click('Discard changes');
  expect(close).toHaveBeenCalledOnce();
  unmount();
  expect(document.body.style.overflow).toBe(before);
});

it('retains the console note for retry when the update fails', async () => {
  const patch = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<ConsoleDetail console={item} loaded error={null} games={[]} backLabel="Back"
    onClose={noop} onEdit={noop} onDelete={noop} onPatch={patch} onOpenGame={noop}
    onShowGames={noop} onAddGame={noop} onRetry={noop} />);
  click('Edit notes');
  const field = screen.getByRole('textbox') as HTMLTextAreaElement;
  fireEvent.change(field, { target: { value: 'Revised' } });
  await act(async () => { click('Save notes'); });
  expect(screen.getByRole('textbox')).toBe(field);
  expect(field.value).toBe('Revised');
  await act(async () => { click('Save notes'); });
  expect(patch).toHaveBeenCalledTimes(2);
  expect(patch).toHaveBeenLastCalledWith(item, { notes: 'Revised' });
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('supports End and Home across the two wishlist tabs', async () => {
  const change = vi.fn();
  render(<WishlistTabs tab="games" games={3} consoles={2} onChange={change} />);
  const [games, consoles] = screen.getAllByRole('tab');
  fireEvent.keyDown(games, { key: 'End' });
  expect(change).toHaveBeenLastCalledWith('consoles');
  await waitFor(() => expect(document.activeElement).toBe(consoles));
  fireEvent.keyDown(consoles, { key: 'Home' });
  expect(change).toHaveBeenLastCalledWith('games');
  await waitFor(() => expect(document.activeElement).toBe(games));
});

it('shows the original console identity and only enables saving when the draft differs', () => {
  render(<ConsoleDialog {...editor} console={{ ...item, edition: 'Slim' }} />);
  expect(screen.getByRole('heading', { name: 'PS5 · Slim' })).toBeTruthy();
  const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  const edition = screen.getByLabelText('Edition / colour');
  fireEvent.change(edition, { target: { value: 'Pro' } });
  expect(save.disabled).toBe(false);
  expect(screen.getByRole('heading', { name: 'PS5 · Slim' })).toBeTruthy();
  fireEvent.change(edition, { target: { value: 'Slim' } });
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByRole('radio', { name: 'Wishlist' }));
  expect(screen.getByLabelText('Expected price')).toBeTruthy();
  expect(save.disabled).toBe(false);
});
