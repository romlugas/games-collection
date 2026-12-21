// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AddGame } from '../components/AddGame';
import { GameDetail } from '../components/GameDetail';
import { game } from './helpers';

const button = (name: string) => screen.getByRole('button', { name });
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const detail = (platform = 'PS5') => render(
  <GameDetail id={1} initial={game({platform})} consolesLoaded metadataEnabled={false}
    onChanged={vi.fn()} onClose={vi.fn()} onDeleted={vi.fn()} />
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('preserves manual fields when changing tabs and requires confirmation before closing', async () => {
  const close = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({results:[]})));
  render(<AddGame games={[]} metadataEnabled initialTab="manual" onClose={close} onCreated={vi.fn()} />);
  change(screen.getByLabelText('Platform'), 'PS5');
  change(screen.getByLabelText('Notes'), 'Keep these notes');
  change(screen.getByLabelText('Genres'), 'Puzzle');
  fireEvent.keyDown(screen.getByLabelText('Genres'), { key: 'Enter' });
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
  tab('Search RAWG');
  change(screen.getByLabelText('Search game database'), 'Summit');
  tab('Manual entry');
  expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Summit');
  expect((screen.getByLabelText('Platform') as HTMLSelectElement).value).toBe('PS5');
  expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('10');
  expect(button('Remove Puzzle')).toBeTruthy();
  fireEvent.click(button('Cancel'));
  expect(document.activeElement).toBe(button('Keep editing'));
  fireEvent.click(button('Keep editing'));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('Keep these notes');
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(button('Close'));
  fireEvent.click(button('Discard changes'));
  expect(close).toHaveBeenCalledOnce();
});

it('keeps the manual path when external services are disabled', () => {
  render(<AddGame games={[]} metadataEnabled={false} onClose={vi.fn()} onCreated={vi.fn()} />);
  expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')).toBe('true');
  expect(screen.queryByRole('tab', { name: /photo/i })).toBeNull();
  expect(screen.getByLabelText('Title')).toBeTruthy();
});

it('blocks closing and switching while saving, then preserves the fields on error', async () => {
  const close = vi.fn();
  let resolve!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(done => { resolve = done; })));
  render(<AddGame games={[]} metadataEnabled initialTab="manual" onClose={close} onCreated={vi.fn()} />);
  change(screen.getByLabelText('Title'), 'Summit');
  change(screen.getByLabelText('Platform'), 'PS5');
  fireEvent.click(button('Add to collection'));
  tab('Search RAWG');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByRole('tab', {name:'Manual entry'}).getAttribute('aria-selected')).toBe('true');
  resolve(json({error:'Unavailable'},503));
  await screen.findByRole('alert');
  expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Summit');
  expect((button('Add to collection') as HTMLButtonElement).disabled).toBe(false);
});

it('reopens the notes editor with unsaved text on a failed write', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(game())).mockResolvedValueOnce(json({error:'Retry'},503)));
  detail();
  fireEvent.click(button('Add notes'));
  change(screen.getByLabelText('Notes', {selector:'textarea'}), 'Do not lose this');
  fireEvent.click(button('Save notes'));
  expect(await screen.findByDisplayValue('Do not lose this')).toBeTruthy();
});

it('ignores a stale initial response after the rating was updated', async () => {
  let resolve!: (value: Response) => void;
  const first = new Promise<Response>(done => { resolve = done; });
  vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(json(game({rating:10}))));
  detail();
  await act(async () => { fireEvent.keyDown(screen.getByRole('slider'), {key:'End'}); });
  await act(async () => resolve(json(game({rating:2}))));
  expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('10');
});

it('keeps a legacy PC label without asking for a matching console', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(game({platform:'PC'}))));
  await act(async () => { detail('PC'); });
  expect(screen.getByText('PC')).toBeTruthy();
  expect(screen.queryByText('Add a console')).toBeNull();
});

it('keeps the game identity and status choices consistent in Edit without saving a draft', async () => {
  const item = game({ title: 'Summit', rawgId: 123, progress: 'playing', coverSource: 'igdb', rating: 7 });
  const fetch = vi.fn(async () => json(item));
  vi.stubGlobal('fetch', fetch);
  await act(async () => {
    render(<GameDetail id={1} initial={item} consolesLoaded metadataEnabled
      onChanged={vi.fn()} onClose={vi.fn()} onDeleted={vi.fn()} />);
  });
  const order = Array.from(document.querySelectorAll('.detail-block .segmented button'), el => el.textContent);
  fireEvent.click(button('Edit'));
  const dialog = within(screen.getByRole('dialog', { name: 'Edit — Summit' }));
  expect(dialog.getByRole('heading', { name: 'Summit' })).toBeTruthy();
  expect(dialog.getAllByRole('radio').map(el => el.closest('label')?.textContent)).toEqual(order);
  expect(dialog.getByText(/Your IGDB cover is kept/)).toBeTruthy();
  expect(dialog.getByRole('button', { name: 'Refresh metadata' })).toBeTruthy();
  const save = dialog.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(dialog.getByRole('radio', { name: 'Completed' }));
  expect(save.disabled).toBe(false);
  fireEvent.click(dialog.getByRole('radio', { name: 'Playing' }));
  expect(save.disabled).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});

it('hides progress on the wishlist and submits the selected collection', async () => {
  const created = vi.fn();
  const request = vi.fn(async (_url: string, init?: RequestInit) => json(JSON.parse(String(init?.body)), 201));
  vi.stubGlobal('fetch', request);
  render(<AddGame games={[]} metadataEnabled={false} initialTab="manual" onClose={vi.fn()} onCreated={created} />);
  change(screen.getByLabelText('Title'), 'Summit');
  change(screen.getByLabelText('Platform'), 'PS5');
  fireEvent.click(screen.getByRole('radio', { name: 'Playing' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Wishlist' }));
  expect(screen.queryByRole('radio', { name: 'Playing' })).toBeNull();
  fireEvent.click(button('Add to wishlist'));
  await waitFor(() => expect(created).toHaveBeenCalledWith(expect.objectContaining({ status: 'wishlist', progress: null })));
});
