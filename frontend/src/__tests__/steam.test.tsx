// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SteamPreview } from '../components/SteamPreview';
import { VirtualCollection } from '../components/VirtualCollection';
import { duration, summary, type VirtualGame } from '../steam';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const game = { appId: 1, title: 'Summit', minutes: 90, owned: false, excluded: false, matches: [] };
it('keeps unknown playtime separate from zero', () => {
  const games = [null, 0, 90].map((minutes) => ({ minutes }) as VirtualGame);
  expect(summary(games)).toEqual({ minutes: 90, unplayed: 1, unknown: 1 });
  expect(duration(90)).toBe('1 h 30 min');
  expect(duration(0)).toBe('0 min');
  expect(duration(null)).toBe('Unknown');
});
it('distinguishes exclusions, skip once and games already in the virtual collection', async () => {
  const request = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ added: 1, updated: 0, skipped: 3, errors: 0, message: '' }),
  );
  vi.stubGlobal('fetch', request);
  const games = [
    game,
    { ...game, title: 'Skip', appId: 2 },
    { ...game, title: 'Exclude', appId: 3 },
    { ...game, title: 'Owned', appId: 4, owned: true },
  ];
  render(
    <SteamPreview
      igdb={false}
      preview={{ games, token: 'preview', invalid: 0, duplicates: 0, warning: false, sync: false }}
      done={() => {}}
      cancel={() => {}}
    />,
  );
  expect(screen.queryByLabelText('Action for Owned')).toBeNull();
  fireEvent.change(screen.getByLabelText('Action for Skip'), { target: { value: 'skip' } });
  fireEvent.change(screen.getByLabelText('Action for Exclude'), { target: { value: 'exclude' } });
  fireEvent.click(screen.getByText('Import into Virtual collection (1)'));
  expect(request.mock.calls[0][0]).toBe('/api/steam/import');
  expect(JSON.parse(String(request.mock.calls[0][1].body))).toEqual({
    token: 'preview',
    include: [1],
    exclude: [3],
    matches: {},
  });
});
it('filters virtual games without calling the physical API', async () => {
  const request = vi.fn(async (_url: string) =>
    Response.json({ games: [game], exclusions: [], history: [], configured: false }),
  );
  vi.stubGlobal('fetch', request);
  const clear = vi.fn();
  const { rerender } = render(<VirtualCollection q="unrelated" clear={clear} />);
  fireEvent.click(await screen.findByText('Clear filters'));
  expect(clear).toHaveBeenCalled();
  rerender(<VirtualCollection q="summ" clear={clear} />);
  expect(screen.getByRole('button', { name: /Summit/ })).toBeTruthy();
  expect(request.mock.calls.map((c) => c[0])).toEqual(['/api/steam/library']);
});
