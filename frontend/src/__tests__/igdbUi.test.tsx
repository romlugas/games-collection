// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AddGame } from '../components/AddGame';
import { ConsoleDetail } from '../components/ConsoleDetail';
import { ConsoleGrid } from '../components/Consoles';
import { GameDetail } from '../components/GameDetail';
import { IgdbBatch } from '../components/IgdbBatch';
import { IgdbCoverPicker } from '../components/IgdbPickers';
import { IgdbSettingsCard, type ImageLibrary } from '../components/IgdbSettingsCard';
import { diffGame } from '../rawgLinkModel';
import { consoleFx, game } from './helpers';

const noop = () => {};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const cover = (n: number) => ({ igdbId: n, title: `Cover ${n}`, year: 2020, platforms: ['PS5'], imageId: `co${n}`, previewUrl: `https://images.igdb.com/co${n}.jpg` });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sheet = (props: { igdbEnabled: boolean; imageUrl?: string | null }) =>
  renderToStaticMarkup(
    <ConsoleDetail
      console={consoleFx({ imageUrl: props.imageUrl ?? null, imageSource: props.imageUrl ? 'igdb' : null })}
      loaded error={null} games={[]} backLabel="Back" igdbEnabled={props.igdbEnabled}
      onClose={noop} onEdit={noop} onDelete={noop} onPatch={async () => {}} onOpenGame={noop} onShowGames={noop} onAddGame={noop} onRetry={noop}
    />,
  );
const gameSheet = (igdbEnabled: boolean) =>
  renderToStaticMarkup(<GameDetail id={1} initial={game()} metadataEnabled={false} igdbEnabled={igdbEnabled} onClose={noop} onChanged={noop} onDeleted={noop} />);
const library: ImageLibrary = { ready: true, games: [game()], consoles: [consoleFx()], onGame: noop, onConsole: noop, onDone: noop };

describe('without IGDB every IGDB action is hidden (ADR-19)', () => {
  it('on the game sheet, also inside the empty cover', () => {
    expect(gameSheet(false)).not.toContain('IGDB');
    expect(gameSheet(true)).toContain('aria-label="Choose cover (IGDB)"');
  });

  it('on the console sheet, but a logo can still be removed', () => {
    expect(sheet({ igdbEnabled: false })).not.toContain('IGDB');
    expect(sheet({ igdbEnabled: true })).toContain('Choose logo (IGDB)');
    const withLogo = sheet({ igdbEnabled: false, imageUrl: '/covers/console-1.png' });
    expect(withLogo).toContain('Remove logo');
    expect(withLogo).not.toContain('Choose logo');
  });

  it('in Settings: no batch entry, only the credentials card', () => {
    const card = (enabled: boolean) => renderToStaticMarkup(<IgdbSettingsCard enabled={enabled} library={library} onChange={noop} />);
    expect(card(false)).not.toContain('Find missing images');
    expect(card(true)).toContain('Find missing images');
    expect(card(false)).toContain('IGDB.com');
  });
});

describe('console logos', () => {
  const grid = (imageUrl: string | null) =>
    renderToStaticMarkup(<ConsoleGrid items={[consoleFx({ platform: 'Custom', imageUrl })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} onAddAnother={noop} grouped={false} />);
  it('shows the logo on a plate, and the generated tile when there is none', () => {
    expect(grid('/covers/console-1.png')).toContain('class="cplate light"');
    expect(grid('/covers/console-1.png')).toContain('src="/covers/console-1.png"');
    expect(grid('/covers/console-1.png')).not.toContain('ctile');
    expect(grid(null)).toContain('ctile');
    expect(grid(null)).not.toContain('cplate');
  });
});

describe('RAWG never replaces an IGDB cover', () => {
  it('shows it as kept in the before / after table', () => {
    const g = game({ coverUrl: '/covers/i.jpg', coverSource: 'igdb' });
    expect(diffGame(g, { rawgId: 1, title: 'x', releaseDate: null, genres: [], description: null, coverUrl: null }, false).cover).toBe('kept');
  });
});

describe('IGDB settings card', () => {
  it('checks the format first, never prefills, and clears the secret after saving', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      calls.push(init?.method ?? 'GET');
      return json(init?.method === 'PUT' ? { configured: true, source: 'saved', hint: 'wxyz' } : { configured: false, source: 'none', hint: null });
    });
    render(<IgdbSettingsCard enabled={false} library={library} onChange={noop} />);
    await screen.findByText(/Not configured/);
    const id = screen.getByLabelText('Client ID') as HTMLInputElement;
    const secret = screen.getByLabelText('Client Secret') as HTMLInputElement;
    expect([id.value, secret.value, secret.type]).toEqual(['', '', 'password']);
    fireEvent.change(id, { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('That does not look like a Client ID (20 to 64 letters or digits).')).toBeTruthy();
    expect(screen.getByText('Paste the Client Secret first.')).toBeTruthy();
    expect(calls).toEqual(['GET']);
    fireEvent.change(id, { target: { value: 'a'.repeat(30) } });
    fireEvent.change(secret, { target: { value: 'b'.repeat(30) } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    await screen.findByText('Saved in the app, Client ID ends with wxyz.');
    expect((screen.getByLabelText('New Client Secret') as HTMLInputElement).value).toBe('');
  });
});

describe('IGDB covers while adding from RAWG', () => {
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  async function open(enabled = true) {
    const rawg = { rawgId: 7, title: 'Summit', releaseDate: null, platforms: ['PS5'], coverUrl: '/rawg.jpg' };
    const created = vi.fn();
    const posts: Record<string, unknown>[] = [];
    const searches: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/metadata/search')) return json({ results: [rawg] });
      if (url.startsWith('/api/igdb/games')) {
        searches.push(url);
        return json({ results: [cover(1), cover(2)] });
      }
      if (url !== '/api/games' || init?.method !== 'POST') throw new Error(url);
      const body = JSON.parse(String(init.body));
      posts.push(body);
      if (body.igdbImageId === 'co2') return json({ error: 'Download failed' }, 502);
      return json(game({ ...body, coverSource: body.igdbImageId ? 'igdb' : 'rawg' }), 201);
    });
    render(<AddGame games={[]} metadataEnabled igdbEnabled={enabled} initialQuery="Summit" onClose={noop} onCreated={created} />);
    fireEvent.click(await screen.findByText('Summit'));
    return { created, posts, searches };
  }

  async function choose(index = 0) {
    click('Choose cover (IGDB)');
    const group = await screen.findByRole('radiogroup', { name: 'Covers from IGDB' });
    fireEvent.click(within(group).getAllByRole('radio')[index]);
    click('Use this cover');
  }

  it('uses the edited fields, previews the choice across tabs and saves only the image id with the RAWG game', async () => {
    const { created, posts, searches } = await open();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Summit HD' } });
    fireEvent.change(screen.getByLabelText('Platform'), { target: { value: 'Switch' } });
    await choose();
    expect(searches).toEqual(['/api/igdb/games?q=Summit+HD&platform=Switch']);
    fireEvent.click(screen.getByRole('tab', { name: 'Manual entry' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Search RAWG' }));
    expect(screen.getByAltText('Summit cover').getAttribute('src')).toBe(cover(1).previewUrl);
    expect(posts).toEqual([]);
    click('Add to collection');
    await waitFor(() => expect(created).toHaveBeenCalledWith(expect.objectContaining({ coverSource: 'igdb' })));
    expect(posts).toEqual([{ title: 'Summit HD', platform: 'Switch', rawgId: 7, igdbImageId: 'co1', status: 'owned', progress: null, rating: null, notes: null }]);
  });

  it('treats a cover alone as a draft and clears it when picking another result', async () => {
    const { posts } = await open();
    await choose();
    click('Pick a different game');
    click('Discard changes');
    fireEvent.click(await screen.findByText('Summit'));
    expect(screen.getByAltText('Summit cover').getAttribute('src')).toBe('/rawg.jpg');
    expect(posts).toEqual([]);
  });

  it('keeps the form after an image error and can revert to RAWG', async () => {
    const { posts, created } = await open();
    await choose(1);
    click('Add to collection');
    expect((await screen.findByRole('alert')).textContent).toContain('IGDB cover');
    expect(created).not.toHaveBeenCalled();
    click('Use RAWG cover');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByAltText('Summit cover').getAttribute('src')).toBe('/rawg.jpg');
    click('Add to collection');
    await waitFor(() => expect(created).toHaveBeenCalledOnce());
    expect(posts[1]).not.toHaveProperty('igdbImageId');
  });

  it('keeps the original workflow when IGDB is disabled', async () => {
    const { searches, posts, created } = await open(false);
    expect(screen.queryByText(/IGDB/)).toBeNull();
    click('Add to collection');
    await waitFor(() => expect(created).toHaveBeenCalledOnce());
    expect(searches).toEqual([]);
    expect(posts[0]).not.toHaveProperty('igdbImageId');
  });
});

describe('Choose cover (IGDB)', () => {
  it('searches once on open, applies only on "Use this cover", and asks before replacing an upload', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return json({ results: [cover(1), cover(2)] });
    });
    const apply = vi.fn();
    render(<IgdbCoverPicker title="Okami HD" platform="Switch" uploadedCover="/covers/u.jpg" onApply={apply} onClose={noop} />);
    const radio = await screen.findByRole('radio', { name: 'Cover 2, 2020 · PS5' });
    expect(urls).toEqual(['/api/igdb/games?q=Okami+HD&platform=Switch']);
    fireEvent.click(radio);
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Use this cover' }));
    expect(screen.getByRole('dialog', { name: 'Replace your uploaded cover?' })).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Replace cover' })));
    expect(apply).toHaveBeenCalledWith(cover(2));
  });
});

describe('batch dialog', () => {
  it('finds, writes nothing before Save, saves the ticked rows and summarises', async () => {
    const posts: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(`${url} ${init.body}`);
        return url.includes('/3/') ? json({ error: 'exists' }, 409) : json(game({ id: 1, coverUrl: '/covers/1.jpg', coverSource: 'igdb' }));
      }
      if (url.startsWith('/api/games/2/')) return json({ error: 'down' }, 502);
      return json({ candidates: [cover(7)], confident: true });
    });
    const closed = vi.fn();
    const games = [game({ id: 1, title: 'A' }), game({ id: 2, title: 'B' }), game({ id: 3, title: 'C' }), game({ id: 4, title: 'Has one', coverUrl: '/covers/x.jpg' })];
    render(<IgdbBatch games={games} consoles={[]} onGame={noop} onConsole={noop} onClose={closed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Find images for 3 items' }));
    const save = await screen.findByRole('button', { name: 'Save 2 images' });
    expect(posts).toEqual([]);
    expect(screen.queryByText('Has one')).toBeNull();
    expect((screen.getByRole('checkbox', { name: 'Save a cover for B' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(save);
    await screen.findByText('1 image saved');
    expect(posts).toEqual(['/api/games/1/igdb-cover {"imageId":"co7","onlyIfEmpty":true}', '/api/games/3/igdb-cover {"imageId":"co7","onlyIfEmpty":true}']);
    expect(within(screen.getByRole('dialog')).getByText(/Not changed \(1\): 1 failed search/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(closed).toHaveBeenCalledWith(1));
  });
});
