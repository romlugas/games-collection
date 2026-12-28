// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BootScreen, Login } from '../components/Login';
import App from '../App';
import { announceChange } from '../identity';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('ignores a delayed session broadcast from this tab and locks on a different tab’s message', async () => {
  const deliver: Array<() => void> = [];
  const channels = new Set<TestChannel>();
  class TestChannel {
    onmessage?: (message: MessageEvent) => void;
    constructor(public name: string) { channels.add(this); }
    postMessage(data: unknown) {
      for (const other of channels) {
        if (other !== this && other.name === this.name)
          deliver.push(() => other.onmessage?.(new MessageEvent('message', { data })));
      }
    }
    close() { channels.delete(this); }
  }
  vi.stubGlobal('BroadcastChannel', TestChannel);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/session') return Response.json({
      protocol: 20, authenticated: true, user: { id: 'member', name: 'Bea', role: 'member' },
      collectionId: 'private', contextId: 'new-session', csrfToken: 'test', validation: false,
    });
    return new Promise<Response>(() => {});
  }));
  render(<App />);
  announceChange();
  expect(await screen.findByRole('heading', { name: 'Collection' })).toBeTruthy();
  act(() => deliver.splice(0).forEach(send => send()));
  expect(screen.queryByLabelText('Password')).toBeNull();
  const other = new TestChannel('atlas.session.change');
  other.postMessage('changed');
  act(() => deliver.splice(0).forEach(send => send()));
  expect(await screen.findByLabelText('Password')).toBeTruthy();
  other.close();
});

function mountLogin() {
  const signedIn = vi.fn();
  render(<Login theme="system" notice={null} onCycleTheme={() => {}} onSignedIn={signedIn} />);
  fireEvent.change(screen.getByLabelText('Username'),{target:{value:'Alex'}});
  const field = screen.getByLabelText('Password') as HTMLInputElement;
  const submit = screen.getByRole('button', { name: 'Sign in' });
  return { field, submit, signedIn };
}

it('keeps an empty password local and associates the error with the field', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { field, submit } = mountLogin();
  fireEvent.click(submit);
  expect(fetch).not.toHaveBeenCalled();
  expect(field.getAttribute('aria-describedby')).toBe('login-err');
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: 'sample' } });
  expect(field.hasAttribute('aria-invalid')).toBe(false);
});

it('masks a revealed password during submission and submits only once', async () => {
  let finish!: (response: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal('fetch', fetch);
  const { field, submit, signedIn } = mountLogin();
  fireEvent.change(field, { target: { value: 'sample' } });
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(field.type).toBe('text');
  fireEvent.click(submit);
  expect(field.type).toBe('password');
  expect(field.readOnly).toBe(true);
  fireEvent.submit(field.form!);
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async () => finish(new Response(null, {status:204})));
  expect(signedIn).toHaveBeenCalledTimes(1);
});

it('recalculates the server delay after the tab returns to the foreground', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {status:429,headers:{'Retry-After':'75'}})));
  const { field, submit } = mountLogin();
  fireEvent.change(field, { target: { value: 'sample' } });
  await act(async () => { fireEvent.click(submit); });
  expect(submit.textContent).toContain('1:15');
  expect(submit.getAttribute('aria-disabled')).toBe('true');
  vi.setSystemTime(Date.now()+80000);
  fireEvent(document, new Event('visibilitychange'));
  expect(submit.textContent).toContain('Sign in');
  expect(submit.getAttribute('aria-disabled')).not.toBe('true');
});

it('recovers from a stalled session check and retries on request', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockImplementationOnce((_url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('timeout')));
  })).mockResolvedValueOnce(Response.json({protocol:20,authenticated:false}));
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  expect(screen.getByRole('status').textContent).toContain('Checking');
  await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
  const button = screen.getByRole('button', { name: 'Try again' });
  await act(async () => { fireEvent.click(button); });
  expect(screen.getByLabelText('Password')).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([{protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false}])(
  'opens the active account (%o)', async session => {
    vi.stubGlobal('fetch', vi.fn(async (url:string) => {
      if (url === '/api/session') return Response.json(session);
      return new Promise<Response>(()=>{});
    }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Collection' })).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    fireEvent.click(document.querySelector('.sidebar nav a[href="/settings"]')!);
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(Boolean(screen.queryByRole('button',{name:'Sign out'}))).toBe(true);
  },
);

it('uses the same decorative mark on startup, retry and sign-in', () => {
  const { container, rerender } = render(<BootScreen failed={false} onRetry={vi.fn()} />);
  const mark = () => container.querySelector('svg.product-mark[aria-hidden="true"]');
  const paths = () => Array.from(mark()!.querySelectorAll('path'), path => path.getAttribute('d'));
  const startup = paths();
  expect(screen.getByRole('heading', { name: 'Atlas' })).toBeTruthy();
  expect(startup.length).toBeGreaterThan(0);
  rerender(<BootScreen failed onRetry={vi.fn()} />);
  expect(paths()).toEqual(startup);
  rerender(<Login theme="system" notice={null} onCycleTheme={vi.fn()} onSignedIn={vi.fn()} />);
  expect(paths()).toEqual(startup);
  expect(container.querySelector('.login-brand .product-mark ~ .atlas-wordmark[aria-hidden="true"]')).toBeTruthy();
  expect(screen.getByText('Atlas')).toBeTruthy();
});

it('blocks access before fetching a session when local storage is unavailable',async()=>{
  const fetch=vi.fn();
  vi.stubGlobal('fetch',fetch);
  const blocked=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('denied');});
  try {
    render(<App/>);
    expect(await screen.findByText('Device storage locked')).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  } finally {blocked.mockRestore();}
});
