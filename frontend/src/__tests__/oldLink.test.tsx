// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { game } from './helpers';

// ROM-112 / ROM-115: the whole app opened from a bookmark made before the rating filter was removed.
const items = [game({ id: 1, title: 'Fake Alpha', platform: 'Switch' }), game({ id: 2, title: 'Fake Beta', platform: 'PS5' })];
let requests: string[];

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  requests = [];
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      requests.push(url);
      const [path, query] = url.split('?');
      if (path === '/api/session') return Promise.resolve(json({protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false}));
      if (path === '/api/health') return Promise.resolve(json({ ok: true, metadataEnabled: false }));
      if (path === '/api/version') return Promise.resolve(json({ version: '0.0.0', updateCheck: false, updateAvailable: false, latest: null, url: null }));
      if (path === '/api/import/status') return Promise.resolve(json({ enabled: false }));
      if (path === '/api/consoles') return Promise.resolve(json({ items: [], total: 0 }));
      const platform = new URLSearchParams(query).get('platform');
      const found = items.filter((g) => !platform || g.platform === platform);
      return Promise.resolve(json({ items: found, total: found.length }));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('old link with ?minRating', () => {
  it('opens the filtered collection, drops the parameter and never sends it to the API', async () => {
    window.history.replaceState(null, '', '/?minRating=8&platform=Switch');
    render(<App />);
    await screen.findByRole('link', { name: /^Fake Alpha/ });
    expect(screen.queryByRole('link', { name: /^Fake Beta/ })).toBeNull();
    expect(window.location.search).toBe('?platform=Switch');
    expect(requests.some((url) => url.includes('minRating'))).toBe(false);
  });

  it('keeps the result count in a polite live region as filters change', async () => {
    window.history.replaceState(null, '', '/?minRating=8&platform=Switch');
    render(<App />);
    const live = (await screen.findByRole('heading', { name: 'Collection' })).parentElement!.querySelector('[aria-live="polite"]')!;
    await waitFor(() => expect(live.textContent).toBe('1 of 2 games match'));
    fireEvent.click(within(screen.getByRole('group', { name: 'Active filters' })).getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(live.textContent).toBe('2 games'));
    expect(window.location.search).toBe('');
  });
});
