// APP_PASSWORD: 401, login, cookie, sign out, 429 (from ROM-115 ux.mjs, ROM-135 explore.mjs).
import { AUTH, PASSWORD, api, equals, expect, nextIp, page, query, record, section } from '../lib.mjs';

export default async function auth() {
  await section('login', async () => {
    await equals('games without a session answer 401', async () => (await api(AUTH, '/api/games')).status, 401);
    await equals('health stays public', async () => (await api(AUTH, '/api/health')).status, 200);
    const p = await page({ base: AUTH, url: '/?platform=Switch' });
    const field = p.locator('input[type=password]');
    await equals('login screen is shown', () => field.count(), 1);
    await field.fill('fake-wrong'); await p.keyboard.press('Enter');
    await expect('a wrong password shows a message', () => p.getByText(/wrong|incorrect/i).count(), (n) => n > 0);
    await field.fill(PASSWORD); await p.keyboard.press('Enter');
    await equals('the collection opens after login', () => p.getByRole('heading', { name: 'Collection' }).count(), 1);
    await equals('the address is kept through login', () => query(p), '?platform=Switch');
    await expect('the session cookie is HttpOnly', async () => (await p.context().cookies()).some((c) => c.httpOnly));
    await p.getByRole('link', { name: 'Settings' }).click();
    await p.getByRole('button', { name: /sign out/i }).filter({ visible: true }).first().click();
    await equals('sign out returns to the login screen', () => field.count(), 1);
    await equals('the session is dead after sign out', async () => (await p.context().request.get(`${AUTH}/api/games`)).status(), 401);
  });
  await section('lockout', async () => {
    const headers = { 'x-forwarded-for': nextIp() };
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await api(AUTH, '/api/login', { method: 'POST', headers, body: { password: 'fake-wrong' } })).status);
    record('repeated wrong passwords: 401, then 429', codes[0] === 401 && codes.at(-1) === 429, codes.join());
  });
}
