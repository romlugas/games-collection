// @vitest-environment jsdom
import { bindIdentity } from '../identity';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsPage } from '../components/Settings';
import { Shell } from '../components/Shell';
import { ToastProvider } from '../components/Toast';
import { readUrl, type RoutePath } from '../url';
import type { RawgKeyStatus } from '../types';

const noop = () => {};
const KEY = 'abcdef0123456789abcdef0123456789';

const saved: RawgKeyStatus = { configured: true, source: 'saved', hint: 'ab12' };
const env: RawgKeyStatus = { configured: true, source: 'env', hint: 'cd34' };
const none: RawgKeyStatus = { configured: false, source: 'none', hint: null };

type Reply = { status?: number; body: unknown };
function api(replies: Partial<Record<'GET' | 'PUT' | 'DELETE', Reply>>) {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    const r = replies[(init?.method ?? 'GET') as 'GET' | 'PUT' | 'DELETE']!;
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  // The page also holds the IGDB and Steam cards. Their reads stay pending here, so `fetch` counts RAWG calls only.
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === '/api/admin/users' || url === '/api/settings/igdb' || url === '/api/steam/settings' ? new Promise<Response>(() => {}) : fetch(url, init)));
  return fetch;
}

const settings = (props: Partial<Parameters<typeof SettingsPage>[0]> = {}) => (
  <SettingsPage theme="dark" onTheme={noop} motion="reduced" onMotion={noop} onRawgChange={noop}
    igdbEnabled={false} onIgdbChange={noop} library={{ ready: true, games: [], consoles: [], onGame: noop, onConsole: noop, onDone: noop }} {...props} />
);
const page = (props: Partial<Parameters<typeof SettingsPage>[0]> = {}) =>
  render(<ToastProvider>{settings(props)}</ToastProvider>);
const field = () => document.getElementById('rawg-key') as HTMLInputElement;
const removeButton = () => screen.queryByRole('button', { name: 'Remove saved key' });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

beforeEach(()=>bindIdentity({protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false}));
afterEach(() => {
  bindIdentity();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute('data-motion');
  window.history.replaceState(null, '', '/');
});

describe('Settings: appearance (ROM-143)', () => {
  it('shows the display preferences as labelled radio groups with the current values', () => {
    api({ GET: { body: none } });
    const onTheme = vi.fn();
    const onMotion = vi.fn();
    page({ onTheme, onMotion });
    expect(screen.getByRole('group', { name: 'Theme' })).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Animations' })).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Navigation' })).not.toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    expect((screen.getByRole('radio', { name: 'Dark' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: 'Reduced' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(onTheme).toHaveBeenCalledWith('light');
    expect(onMotion).toHaveBeenCalledWith('off');
  });

  it('shares the navigation choice with the sidebar and the phone dock without resetting drafts', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const onNavigate = vi.fn();
    render(
      <Shell path="/settings" q="" onSearch={noop} onNavigate={onNavigate} onAdd={noop}>
        {settings()}
      </Shell>,
    );
    const halo = screen.getByRole<HTMLInputElement>('radio', { name: 'Halo' });
    const compact = screen.getByRole<HTMLInputElement>('radio', { name: 'Compact bar' });
    expect(halo.checked).toBe(true);
    type('unsaved draft');
    fireEvent.click(compact);
    expect(compact.checked).toBe(true);
    expect(document.querySelector('.sidebar .ss-compact')).not.toBeNull();
    expect(document.querySelector('.bottom-nav.compact')).not.toBeNull();
    expect(localStorage.getItem('atlas.demo.gc.sidebar')).toBe('compact');
    fireEvent.click(halo);
    expect(halo.checked).toBe(true);
    expect(document.querySelector('.sidebar .ss-dock.ss-vertical')).not.toBeNull();
    expect(document.querySelector('.bottom-nav.halo')).not.toBeNull();
    expect(document.querySelectorAll('.halo i')).toHaveLength(2);
    expect(localStorage.getItem('atlas.demo.gc.sidebar')).toBe('halo');
    expect(field().value).toBe('unsaved draft');
    expect(onNavigate).not.toHaveBeenCalled();
  });
});

describe('Settings: RAWG key (ROM-143)', () => {
  it.each([
    [saved, 'Saved in the app, ends with ab12.', true],
    [env, 'From RAWG_API_KEY, ends with cd34.', false],
    [{ ...env, hint: null }, 'From RAWG_API_KEY.', false],
    [none, 'Not configured. RAWG search is off; you can still add games by hand.', false],
  ])('renders the status of %o and offers removal only for a saved key', async (status, text, removable) => {
    api({ GET: { body: status } });
    page();
    await screen.findByText(text);
    expect(removeButton() !== null).toBe(removable);
    expect(field().type).toBe('password');
    expect(field().value).toBe('');
  });

  it('saves the key, clears the field, reports the change and keeps the key out of the URL and storage', async () => {
    const fetch = api({ GET: { body: none }, PUT: { body: saved } });
    const onRawgChange = vi.fn();
    page({ onRawgChange });
    await screen.findByText(/^Not configured/);
    type(`  ${KEY} `);
    save();
    await screen.findByText('Saved in the app, ends with ab12.');
    const put = fetch.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    expect(put[0]).toBe('/api/settings/rawg');
    expect(JSON.parse(put[1]!.body as string)).toEqual({ key: KEY });
    expect(field().value).toBe('');
    expect(onRawgChange).toHaveBeenCalledWith(true);
    expect(window.location.href).not.toContain(KEY);
    expect(JSON.stringify(window.localStorage)).not.toContain(KEY);
    expect(document.body.textContent).not.toContain(KEY);
  });

  it.each([
    [400, 'RAWG rejected this key'],
    [502, 'Cannot reach RAWG'],
    [429, 'Too many requests'],
  ])('shows the server message on a %i, without the key, and changes nothing', async (status, error) => {
    api({ GET: { body: env }, PUT: { status, body: { error } } });
    const onRawgChange = vi.fn();
    page({ onRawgChange });
    await screen.findByText(/^From RAWG_API_KEY/);
    type(KEY);
    save();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(error);
    expect(alert.textContent).not.toContain(KEY);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toContain('rawg-key-error');
    expect(screen.getByText(/^From RAWG_API_KEY/)).not.toBeNull();
    expect(onRawgChange).not.toHaveBeenCalled();
  });

  it('asks for a key before calling the server', async () => {
    const fetch = api({ GET: { body: none } });
    page();
    await screen.findByText(/^Not configured/);
    save();
    expect(screen.getByRole('alert').textContent).toBe('Paste a key first.');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('removes a saved key after confirmation and shows the fallback', async () => {
    const fetch = api({ GET: { body: saved }, DELETE: { body: env } });
    const onRawgChange = vi.fn();
    page({ onRawgChange });
    await screen.findByText(/^Saved in the app/);
    fireEvent.click(removeButton()!);
    expect(screen.getByRole('alertdialog').textContent).toContain('falls back to the RAWG_API_KEY environment variable');
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove key' }));
    await screen.findByText('From RAWG_API_KEY, ends with cd34.');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(removeButton()).toBeNull();
    expect(onRawgChange).toHaveBeenCalledWith(true);
    expect(document.activeElement?.id).toBe('set-rawg');
  });

  it('offers a retry when the status cannot be read', async () => {
    api({ GET: { status: 500, body: { error: 'Boom' } } });
    page();
    expect((await screen.findByRole('alert')).textContent).toContain('Boom');
    api({ GET: { body: saved } });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/^Saved in the app/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Settings: navigation (ROM-143)', () => {
  const shell = (path: RoutePath, onNavigate: (p: RoutePath) => void = noop) =>
    render(
      <Shell path={path} q="" onSearch={noop} onNavigate={onNavigate} onAdd={noop}>
        <p>x</p>
      </Shell>,
    );
  const links = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href="/settings"]'));

  it('/settings is a route', () => {
    window.history.replaceState(null, '', '/settings');
    expect(readUrl().path).toBe('/settings');
  });

  it('has a Settings link inside the main menu, marked current on the page, and no popover', () => {
    const onNavigate = vi.fn();
    shell('/settings', onNavigate);
    const [link] = links();
    expect(link.closest('.sidebar nav')).not.toBeNull();
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('button', { name: 'Display settings' })).toBeNull();
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });

  it('navigates directly to Settings from the phone dock', () => {
    const onNavigate = vi.fn();
    shell('/', onNavigate);
    const link = document.querySelector('.bottom-nav a[href="/settings"]')!;
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });

  it('prevents a second sign out while leaving', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const onSignOut = vi.fn();
    page({ onSignOut, leaving: true });
    fireEvent.click(screen.getByRole('button', { name: 'Signing out…' }));
    expect(onSignOut).not.toHaveBeenCalled();
  });
});

it('keeps global services and administrative queries out of member settings',async()=>{
  bindIdentity({...{protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false},protocol:20,authenticated:true,user:{name:'Bea',id:'b',role:'member'}});
  const fetch=vi.fn(()=>new Promise<Response>(()=>{}));
  vi.stubGlobal('fetch',fetch);
  render(settings());
  expect(screen.getByText('My account')).toBeTruthy();
  expect(screen.queryByText('Manage users')).toBeNull();
  expect(screen.queryByText('Server services')).toBeNull();
  expect(fetch.mock.calls.map(args=>(args as unknown[])[0])).toEqual(['/api/steam/settings']);
});
