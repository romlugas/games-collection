// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SteamSettings } from '../components/SteamSettings';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
it('requires a personal key on an existing Steam link and never replays it on preference changes', async () => {
  const requests: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(
      init.method === 'PUT'
        ? { count: 4 }
        : { steamId: '76561198000000000', hours: 0, configured: false, free: 0 },
    );
  });
  render(<SteamSettings />);
  const input = (await screen.findByLabelText('Personal Steam Web API key')) as HTMLInputElement;
  const save = screen.getByText('Test and save') as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect(input.type).toBe('password');
  const secret = 'A'.repeat(32);
  fireEvent.change(input, { target: { value: secret } });
  fireEvent.click(save);
  await screen.findByText('Personal key saved.');
  expect(JSON.parse(String(requests[1].init.body)).apiKey).toBe(secret);
  expect(input.value).toBe('');
  expect(JSON.stringify(localStorage)).not.toContain(secret);
  fireEvent.click(save);
  await screen.findByText('Test and save');
  expect(JSON.parse(String(requests[2].init.body))).not.toHaveProperty('apiKey');
  fireEvent.click(screen.getByText('Remove personal key'));
  fireEvent.click(screen.getByText('Confirm removal'));
  await screen.findByText(/Personal key removed/);
  expect(requests[3].init.method).toBe('DELETE');
  expect(requests.every((r) => !r.url.includes(secret))).toBe(true);
});
