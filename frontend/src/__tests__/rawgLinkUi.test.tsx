// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PhotoImport } from '../components/PhotoImport';
import { RawgSearch } from '../components/RawgSearch';
import { ToastProvider } from '../components/Toast';
import { GameDetail } from '../components/GameDetail';
import type { ImportCandidate, MetadataResult, RawgGamePreview } from '../types';
import { game } from './helpers';

const r = (rawgId: number, title: string, year = '2012'): MetadataResult => ({ rawgId, title, releaseDate: `${year}-08-28`, coverUrl: null, platforms: ['PlayStation 3', 'Xbox 360'] });
const preview = (over: Partial<RawgGamePreview> = {}): RawgGamePreview => ({ rawgId: 2, title: 'Persona 5 Royal', releaseDate: '2019-10-31', genres: ['RPG'], description: 'New text', coverUrl: null, ...over });

interface Route {
  status?: number;
  body?: unknown;
}
let routes: Record<string, Route | ((url: string, init?: RequestInit) => Route)>;
let calls: { url: string; init?: RequestInit }[];

function json(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  calls = [];
  routes = {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const key = Object.keys(routes).find((k) => url.startsWith(k));
      if (!key) return json(404, { error: `no route ${url}` });
      const route = routes[key];
      const out = typeof route === 'function' ? route(url, init) : route;
      return json(out.status ?? 200, out.body);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RawgSearch in a photo-import row', () => {
  it('searches once on open with the OCR text, then hands the pick back and closes', async () => {
    routes['/api/metadata/search'] = { body: { results: [r(1, 'Madden NFL 25', '2013'), r(2, 'Madden NFL 13')] } };
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(<RawgSearch target={{ kind: 'row', detectedText: 'MADDENNE', onPick }} initialQuery="MADDENNE" onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Search something else' })).toBeTruthy();
    await screen.findByText('2 results from RAWG');
    expect(calls.map((c) => c.url)).toEqual(['/api/metadata/search?q=MADDENNE']);
    // Typing does not search.
    fireEvent.change(screen.getByLabelText('Search RAWG'), { target: { value: 'madden 13' } });
    expect(calls).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Madden NFL 13, 2012, PS3, Xbox 360/ }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ rawgId: 2 }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows no results, RAWG down with Try again, and the 429 message', async () => {
    routes['/api/metadata/search'] = { body: { results: [] } };
    render(<RawgSearch target={{ kind: 'row', detectedText: 'FLPLAYERS', onPick: vi.fn() }} initialQuery="FLPLAYERS" onClose={vi.fn()} />);
    await screen.findByText('No game found for “FLPLAYERS”');
    cleanup();

    routes['/api/metadata/search'] = { status: 504, body: { error: 'timeout' } };
    render(<RawgSearch target={{ kind: 'row', detectedText: 'X', onPick: vi.fn() }} initialQuery="MADDEN" onClose={vi.fn()} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('RAWG is not responding');
    routes['/api/metadata/search'] = { body: { results: [r(1, 'Madden NFL 25')] } };
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByText('1 result from RAWG');
    cleanup();

    routes['/api/metadata/search'] = { status: 429, body: { error: 'slow down' } };
    render(<RawgSearch target={{ kind: 'row', detectedText: 'X', onPick: vi.fn() }} initialQuery="MADDEN" onClose={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Wait a few seconds');
  });
});

function candidate(over: Partial<ImportCandidate>): ImportCandidate {
  return { id: 1, detectedText: 'MADDENNE', confidence: 0.4, platformHint: 'PS3', preselected: false, matches: [], ...over };
}

async function toCheckStep(metadataEnabled: boolean) {
  routes['/api/import/photo'] = {
    body: {
      candidates: [
        candidate({ id: 1, detectedText: 'MADDENNE', matches: [{ rawgId: 1, title: 'Madden NFL 25', releaseDate: '2013-08-27', coverUrl: null, platforms: ['PS3'] }] }),
        candidate({ id: 2, detectedText: 'FLPLAYERS', matches: [] }),
      ],
    },
  };
  render(
    <ToastProvider>
      <PhotoImport games={[]} metadataEnabled={metadataEnabled} onClose={vi.fn()} onFinished={vi.fn()} onViewCollection={vi.fn()} />
    </ToastProvider>,
  );
  const file = new File(['x'], 'shelf.jpg', { type: 'image/jpeg' });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: /Analyse photo/ }));
  await screen.findByText('Check the suggestions');
}

describe('Photo import "Search something else"', () => {
  it('is on every row including "No match", and a pick updates and ticks the row', async () => {
    await toCheckStep(true);
    const buttons = screen.getAllByRole('button', { name: /Search something else/ });
    expect(buttons).toHaveLength(2);
    expect((screen.getByLabelText('Add Madden NFL 25') as HTMLInputElement).checked).toBe(false);
    // The "No match" row: pre-filled with the OCR text, then a pick.
    routes['/api/metadata/search'] = { body: { results: [r(7, 'FIFA 14', '2013')] } };
    fireEvent.click(buttons[1]);
    const dialog = await screen.findByRole('dialog', { name: 'Search something else' });
    expect((within(dialog).getByLabelText('Search RAWG') as HTMLInputElement).value).toBe('FLPLAYERS');
    fireEvent.click(await within(dialog).findByRole('button', { name: /FIFA 14/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search something else' })).toBeNull());
    const box = screen.getByLabelText('Add FIFA 14') as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(screen.getByText('Picked by you')).toBeTruthy();
    // Platform kept (from the spine hint).
    expect((document.querySelector('#pi-r2-p') as HTMLSelectElement).value).toBe('PS3');
  });

  it('Esc closes only the top dialog', async () => {
    await toCheckStep(true);
    routes['/api/metadata/search'] = { body: { results: [] } };
    fireEvent.click(screen.getAllByRole('button', { name: /Search something else/ })[0]);
    await screen.findByRole('dialog', { name: 'Search something else' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search something else' })).toBeNull());
    expect(screen.getByText('Check the suggestions')).toBeTruthy();
  });

  it('is hidden when RAWG search is off', async () => {
    await toCheckStep(false);
    expect(screen.queryByRole('button', { name: /Search something else/ })).toBeNull();
  });
});

function renderDetail(g = game({ id: 5, title: 'Zelda Collector', rawgId: null }), over: { metadataEnabled?: boolean; games?: ReturnType<typeof game>[] } = {}) {
  routes['/api/games/5'] = { body: g };
  const onChanged = vi.fn();
  render(
    <ToastProvider>
      <GameDetail id={5} initial={g} metadataEnabled={over.metadataEnabled ?? true} games={over.games ?? [g]} onClose={vi.fn()} onChanged={onChanged} onDeleted={vi.fn()} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Manage game' }));
  return { onChanged };
}

describe('Link / Fix RAWG link on the game sheet', () => {
  it('is labelled by rawgId and hidden without a key (with the Metadata line)', () => {
    renderDetail();
    expect(screen.getByRole('menuitem', { name: 'Link to RAWG' })).toBeTruthy();
    expect(screen.getByText('Not linked to RAWG')).toBeTruthy();
    cleanup();
    renderDetail(game({ id: 5, rawgId: 3 }));
    expect(screen.getByRole('menuitem', { name: 'Fix RAWG link' })).toBeTruthy();
    cleanup();
    renderDetail(game({ id: 5, rawgId: null }), { metadataEnabled: false });
    expect(screen.queryByRole('menuitem', { name: /Link to RAWG|Fix RAWG link/ })).toBeNull();
    expect(screen.getByText('Not linked · RAWG search is off on this server')).toBeTruthy();
  });

  it('Fix: current game is "Linked now" and not pickable; a duplicate gets a tag and a non-blocking note', async () => {
    const mine = game({ id: 5, title: 'Persona 5', rawgId: 1, coverSource: 'rawg', coverUrl: '/covers/5.jpg', genres: ['RPG'], description: 'Old', releaseDate: '2016-09-15' });
    const other = game({ id: 9, title: 'Persona 5 Royal', rawgId: 2, platform: 'PS4' });
    renderDetail(mine, { games: [mine, other] });
    routes['/api/metadata/search'] = { body: { results: [r(1, 'Persona 5', '2016'), r(2, 'Persona 5 Royal', '2019')] } };
    routes['/api/metadata/games/2'] = { body: preview() };
    fireEvent.click(screen.getByRole('menuitem', { name: 'Fix RAWG link' }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix RAWG link' });
    expect((within(dialog).getByLabelText('Search RAWG') as HTMLInputElement).value).toBe('Persona 5');
    const now = await within(dialog).findByRole('button', { name: /Persona 5, 2016.*linked now/ });
    expect(now.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(now);
    expect(screen.queryByRole('dialog', { name: /replace the game data/ })).toBeNull();
    expect(within(dialog).getByText('In your collection (PS4)')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Persona 5 Royal/ }));
    const confirm = await screen.findByRole('dialog', { name: 'Fix RAWG link: replace the game data?' });
    expect(within(confirm).getByText(/Already in your collection as “Persona 5 Royal” on PS4/)).toBeTruthy();
    expect(await within(confirm).findByRole('table')).toBeTruthy();
    expect(within(confirm).getByText(/Not changed: platform, status, rating, notes/)).toBeTruthy();
  });

  it('confirms, sends keepTitle, updates the sheet and shows the toast', async () => {
    const g = game({ id: 5, title: 'Zelda Collector', rawgId: null, coverSource: 'upload', coverUrl: '/covers/5.png' });
    const { onChanged } = renderDetail(g);
    routes['/api/metadata/search'] = { body: { results: [r(2, 'Persona 5 Royal', '2019')] } };
    routes['/api/metadata/games/2'] = { body: preview() };
    routes['/api/games/5/rawg-link'] = { body: { ...g, rawgId: 2, title: 'Zelda Collector', releaseDate: '2019-10-31' } };
    fireEvent.click(screen.getByRole('menuitem', { name: 'Link to RAWG' }));
    fireEvent.click(await screen.findByRole('button', { name: /Persona 5 Royal/ }));
    const confirm = await screen.findByRole('dialog', { name: 'Link to RAWG: replace the game data?' });
    await within(confirm).findByRole('table');
    expect(within(confirm).getByText('Your cover is kept')).toBeTruthy();
    const keep = within(confirm).getByLabelText('Keep my title') as HTMLInputElement;
    expect(keep.checked).toBe(false);
    fireEvent.click(keep);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    const post = calls.find((c) => c.url === '/api/games/5/rawg-link');
    expect(JSON.parse(String(post?.init?.body))).toEqual({ rawgId: 2, keepTitle: true });
    expect(await screen.findAllByText('Game data replaced from RAWG')).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Back keeps the query; a failed preview and a failed apply change nothing', async () => {
    renderDetail();
    routes['/api/metadata/search'] = { body: { results: [r(2, 'Persona 5 Royal', '2019')] } };
    routes['/api/metadata/games/2'] = { status: 504, body: { error: 'slow' } };
    fireEvent.click(screen.getByRole('menuitem', { name: 'Link to RAWG' }));
    fireEvent.change(await screen.findByLabelText('Search RAWG'), { target: { value: 'persona' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: /Persona 5 Royal/ }));
    const confirm = await screen.findByRole('dialog', { name: /replace the game data/ });
    expect((await within(confirm).findByRole('alert')).textContent).toContain('RAWG is not responding');
    expect(within(confirm).getByRole('button', { name: 'Replace' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Back to results' }));
    expect(((await screen.findByLabelText('Search RAWG')) as HTMLInputElement).value).toBe('persona');
    expect(calls.some((c) => c.url.endsWith('/rawg-link'))).toBe(false);
  });
});
