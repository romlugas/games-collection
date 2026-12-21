// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddGame } from '../components/AddGame';
import { ToastProvider } from '../components/Toast';

let resolveAnalysis: ((v: Response) => void) | null;
let aborted: boolean;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  resolveAnalysis = null;
  aborted = false;
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url.startsWith('/api/import/photo')) {
        return new Promise<Response>((res, rej) => {
          resolveAnalysis = res;
          init?.signal?.addEventListener('abort', () => {
            aborted = true;
            rej(new DOMException('aborted', 'AbortError'));
          });
        });
      }
      return Promise.resolve(json(200, { results: [] }));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const candidates = {
  candidates: [
    { id: 1, detectedText: 'MADDENNE', confidence: 0.9, platformHint: 'PS3', preselected: true, matches: [{ rawgId: 1, title: 'Madden NFL 25', releaseDate: '2013-08-27', coverUrl: null, platforms: ['PS3'] }] },
    { id: 2, detectedText: 'FIFA', confidence: 0.9, platformHint: 'PS3', preselected: true, matches: [{ rawgId: 2, title: 'FIFA 14', releaseDate: '2013-09-24', coverUrl: null, platforms: ['PS3'] }] },
  ],
};

const open = (over: Partial<React.ComponentProps<typeof AddGame>> = {}) => {
  const onClose = vi.fn();
  const { unmount } = render(
    <ToastProvider>
      <AddGame metadataEnabled importEnabled games={[]} onClose={onClose} onCreated={vi.fn()} {...over} />
    </ToastProvider>,
  );
  return { onClose, unmount };
};

async function analyse() {
  const file = new File(['x'], 'shelf.jpg', { type: 'image/jpeg' });
  fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: /Analyse photo/ }));
}

describe('Add a game tabs', () => {
  it('opens on From photo when the import is on', () => {
    open();
    expect(screen.getByRole('tab', { name: /From photo/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('has no photo tab at all when the import is off, and opens on Search RAWG', () => {
    open({ importEnabled: false });
    expect(screen.queryByRole('tab', { name: /From photo/ })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-selected')).toBe('true');
  });

  it('opens on the requested tab', () => {
    open({ initialTab: 'search' });
    expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-selected')).toBe('true');
  });

  it('lets the user review and edit an offline correction beside the original reading', async () => {
    open({ metadataEnabled: false });
    await analyse();
    resolveAnalysis!(json(200, { candidates: [{
      id: 1, detectedText: 'Morning Rally', originalText: 'MORNINC RALLY', confidence: 0.96,
      platformHint: 'PS3', preselected: false, matches: [],
    }] }));
    await screen.findByText('Check the suggestions');
    expect(screen.getByText('MORNINC RALLY')).toBeTruthy();
    expect(screen.getByText('Morning Rally')).toBeTruthy();
    const title = screen.getByDisplayValue('Morning Rally');
    fireEvent.change(title, { target: { value: 'Rally' } });
    expect(screen.getByDisplayValue('Rally')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Add Rally' }) as HTMLInputElement).checked).toBe(false);
  });

  it('labels visual suggestions without inventing an OCR reading and lets the user edit them', async () => {
    open({ metadataEnabled: false });
    await analyse();
    resolveAnalysis!(json(200, { candidates: [{
      id: 1, detectedText: 'Night Rally', visualMatch: true, confidence: 0.85,
      platformHint: 'PS3', preselected: false, matches: [],
    }] }));
    const label = await screen.findByText(/Visual suggestion/);
    expect(label.textContent).not.toContain('Read:');
    expect(screen.getByDisplayValue('Night Rally')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Add Night Rally' }) as HTMLInputElement).checked).toBe(false);
  });

  it('keeps the analysis and the results when switching tabs, and never switches by itself', async () => {
    open();
    await analyse();
    fireEvent.click(screen.getByRole('tab', { name: 'Manual entry' }));
    expect(screen.getByRole('tab', { name: /From photo, analysing/ })).toBeTruthy();
    resolveAnalysis!(json(200, candidates));
    expect(await screen.findByText(/2 suggestions are ready/)).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Manual entry' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Check them' }));
    expect(await screen.findByText('Check the suggestions')).toBeTruthy();
  });

  it('closing during the analysis aborts it without a question', async () => {
    const { onClose, unmount } = open();
    await analyse();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    unmount(); // the app unmounts the dialog when onClose runs
    expect(aborted).toBe(true);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('asks "Discard N suggestions?" when rows are ticked, focus on Keep checking', async () => {
    const { onClose } = open();
    await analyse();
    resolveAnalysis!(json(200, candidates));
    await screen.findByText('Check the suggestions');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg.textContent).toContain('Discard 2 suggestions?');
    expect(document.activeElement?.textContent).toBe('Keep checking');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep checking' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('disables the other tabs and hides × while games are being added', async () => {
    open();
    await analyse();
    resolveAnalysis!(json(200, candidates));
    await screen.findByText('Check the suggestions');
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    fireEvent.click(screen.getByRole('button', { name: /^Add \d/ }));
    await screen.findByText('Adding games');
    expect(screen.getByRole('tab', { name: 'Manual entry' }).getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('reports the added games when closing on the Done step', async () => {
    const onImported = vi.fn();
    open({ onImported });
    await analyse();
    resolveAnalysis!(json(200, candidates));
    await screen.findByText('Check the suggestions');
    let id = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init?: RequestInit) =>
        Promise.resolve(init?.method === 'POST' ? json(201, { id: ++id, title: 'G', platform: 'PS3', status: 'owned' }) : json(200, { results: [] })),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Add \d/ }));
    await screen.findByText('Done');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(2));
  });

  it('explains an off RAWG key in the upload step and disables Search RAWG', () => {
    open({ metadataEnabled: false });
    expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(/RAWG search is off on this server/)).toBeTruthy();
  });
  it('focuses the selected tab on open', () => {
    open();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /From photo/ }));
  });

  it('moves the selection with the arrows, Home and End, and focus stays on the tablist', () => {
    open();
    const sel = () => screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')!;
    const key = (k: string) => fireEvent.keyDown(document.activeElement as Element, { key: k });
    key('ArrowRight');
    expect(sel().textContent).toContain('Search RAWG');
    expect(document.activeElement).toBe(sel());
    key('ArrowRight');
    expect(sel().textContent).toContain('Manual entry');
    key('ArrowRight'); // wraps
    expect(sel().textContent).toContain('From photo');
    key('ArrowLeft'); // wraps back
    expect(sel().textContent).toContain('Manual entry');
    key('Home');
    expect(sel().textContent).toContain('From photo');
    key('End');
    expect(sel().textContent).toContain('Manual entry');
    expect(document.activeElement).toBe(sel());
    expect(document.activeElement?.getAttribute('role')).toBe('tab');
  });

  it('opens on Search RAWG with the query (Wishlist, and "Add “query”" from an empty search)', () => {
    open({ initialTab: 'search', initialQuery: 'Zelda', initialStatus: 'wishlist' });
    expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-selected')).toBe('true');
    expect((screen.getByLabelText('Search game database') as HTMLInputElement).value).toBe('Zelda');
  });

  it('keeps the import tabs fixed when the import status arrives after the dialog opened', () => {
    const onClose = vi.fn();
    const ui = (importEnabled: boolean) => (
      <ToastProvider>
        <AddGame metadataEnabled importEnabled={importEnabled} games={[]} onClose={onClose} onCreated={vi.fn()} />
      </ToastProvider>
    );
    const { rerender } = render(ui(false));
    expect(screen.queryByRole('tab', { name: /From photo/ })).toBeNull();
    rerender(ui(true)); // the status request resolved late
    expect(screen.queryByRole('tab', { name: /From photo/ })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-selected')).toBe('true');
  });

  describe('closing on the Done step', () => {
    async function toDone(hang = false) {
      const onImported = vi.fn();
      open({ onImported });
      await analyse();
      resolveAnalysis!(json(200, candidates));
      await screen.findByText('Check the suggestions');
      let id = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn((_u: string, init?: RequestInit) =>
          hang
            ? new Promise<Response>(() => {})
            : Promise.resolve(init?.method === 'POST' ? json(201, { id: ++id, title: 'G', platform: 'PS3', status: 'owned' }) : json(200, { results: [] })),
        ),
      );
      fireEvent.click(screen.getByRole('button', { name: /^Add \d/ }));
      return onImported;
    }

    it.each([
      ['the backdrop', () => fireEvent.mouseDown(document.querySelector('.modal-backdrop') as Element)],
      ['the × button', () => fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])],
      ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ])('reports the added games when closed by %s', async (_n, close) => {
      const onImported = await toDone();
      await screen.findByText('Done');
      close();
      await waitFor(() => expect(onImported).toHaveBeenCalledWith(2));
    });

    it('reports the added games when closed by the Close button', async () => {
      const onImported = await toDone();
      await screen.findByText('Done');
      const btns = screen.getAllByRole('button', { name: 'Close' });
      fireEvent.click(btns[btns.length - 1]);
      await waitFor(() => expect(onImported).toHaveBeenCalledWith(2));
    });

    it('ignores Escape while games are being added', async () => {
      const onImported = await toDone(true);
      await screen.findByText('Adding games');
      fireEvent.keyDown(document, { key: 'Escape' });
      await new Promise((r) => setTimeout(r, 400));
      expect(onImported).not.toHaveBeenCalled();
      expect(screen.getByText('Adding games')).toBeTruthy();
    });
  });

  it('uses the same dialog frame on the three tabs, and widens it only for the photo check list', async () => {
    open();
    const frame = () => [...screen.getByRole('dialog', { name: 'Add a game' }).classList].join(' ');
    const go = (name: RegExp | string) => fireEvent.click(screen.getByRole('tab', { name }));
    expect(frame()).toBe('modal add-narrow');
    go('Search RAWG');
    expect(frame()).toBe('modal add-narrow');
    go('Manual entry');
    expect(frame()).toBe('modal add-narrow');
    go(/From photo/);
    await analyse();
    resolveAnalysis!(json(200, candidates));
    await screen.findByText('Check the suggestions');
    expect(frame()).toBe('modal add-wide');
    go('Search RAWG');
    expect(frame()).toBe('modal add-narrow');
    go('Manual entry');
    expect(frame()).toBe('modal add-narrow');
    go(/From photo/);
    expect(frame()).toBe('modal add-wide');
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    fireEvent.click(screen.getByRole('button', { name: /^Add \d/ }));
    await screen.findByText('Adding games');
    expect(frame()).toBe('modal add-wide');
  });

  it('keeps a Manual title typed by hand across tab switches, and prefills only an empty one', () => {
    open({ importEnabled: false, initialTab: 'search', initialQuery: 'zel' });
    const title = () => screen.getByLabelText(/^Title/) as HTMLInputElement;
    fireEvent.click(screen.getByRole('tab', { name: 'Manual entry' }));
    expect(title().value).toBe('zel'); // untouched: prefilled from the query
    fireEvent.change(title(), { target: { value: 'My own title' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Search RAWG' }));
    fireEvent.change(screen.getByLabelText('Search game database'), { target: { value: 'other query' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Manual entry' }));
    expect(title().value).toBe('My own title');
    fireEvent.change(title(), { target: { value: '' } }); // emptied: prefill again
    fireEvent.click(screen.getByRole('tab', { name: 'Search RAWG' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Manual entry' }));
    expect(title().value).toBe('other query');
  });
});
