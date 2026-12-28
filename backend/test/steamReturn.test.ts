/** V20-01 feasibility check only. No listener or mock verifier is shipped with Atlas.
 * The callback must work without the SameSite=Strict cookie. Only an authenticated,
 * same-origin confirmation can complete the link. V20-10 must use a real OpenID verifier.
 */
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { expect, it } from 'vitest';

it('round trips a Steam return through HTTPS without a session cookie and requires the original session', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'atlas-https-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1',
      '-keyout', 'key.pem', '-out', 'cert.pem'], { cwd: temp, stdio: 'ignore' });
    const ca = readFileSync(join(temp, 'cert.pem'));
    let origin = '';
    const challenge = randomUUID();
    const callback = () => origin + '/return?state=' + challenge;
    const session = 'atlas=test-session-A';
    let state: 'pending' | 'verified' | 'consumed' = 'pending';
    const server = createServer({ cert: ca, key: readFileSync(join(temp, 'key.pem')) }, (req, res) => {
      const url = new URL(req.url!, origin);
      const authenticated = req.method === 'POST' && req.headers.cookie === session && req.headers.origin === origin;
      if (url.pathname === '/start' && authenticated && state === 'pending') {
        const redirect = new URL('https://steamcommunity.com/openid/login');
        redirect.search = new URLSearchParams({
          'openid.ns': 'http://specs.openid.net/auth/2.0',
          'openid.mode': 'checkid_setup', 'openid.realm': origin + '/', 'openid.return_to': callback(),
          'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
          'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
        }).toString();
        res.writeHead(303, { location: redirect.href });
      } else if (req.method === 'GET' && url.pathname === '/return' && state === 'pending'
        && url.searchParams.get('state') === challenge && url.searchParams.get('openid.return_to') === callback()
        && url.searchParams.get('mock-provider-result') === 'verified') {
        state = 'verified';
        res.writeHead(303, { location: '/settings', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
      } else if (url.pathname === '/confirm' && authenticated && state === 'verified') {
        state = 'consumed';
        res.writeHead(204);
      } else res.writeHead(403);
      res.end();
    });
    server.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Local TLS listener unavailable');
      origin = 'https://127.0.0.1:' + address.port;
      function visit(path: string, cookie?: string) {
        return new Promise<{ code: number; location?: string }>((resolve, reject) => {
          const req = request(origin + path, { ca, agent: false, method: cookie ? 'POST' : 'GET',
            headers: cookie ? { origin, cookie } : {} }, res => {
            res.resume();
            resolve({ code: res.statusCode!, location: res.headers.location });
          });
          req.on('error', reject);
          req.end();
        });
      }
      const start = await visit('/start', session);
      expect(start.code).toBe(303);
      const redirect = new URL(start.location!);
      expect(redirect.origin).toBe('https://steamcommunity.com');
      const target = new URL(redirect.searchParams.get('openid.return_to')!);
      expect(target.href).toBe(callback());
      target.searchParams.set('openid.return_to', callback());
      target.searchParams.set('mock-provider-result', 'verified');
      const path = target.pathname + target.search;
      expect((await visit('/confirm', session)).code).toBe(403);
      expect((await visit(path.replace(challenge, 'invalid'))).code).toBe(403);
      expect((await visit(path.replace('verified', 'invalid'))).code).toBe(403);
      expect(await visit(path)).toEqual({ code: 303, location: '/settings' });
      expect((await visit(path)).code).toBe(403);
      expect((await visit('/confirm', 'atlas=test-session-B')).code).toBe(403);
      expect((await visit('/confirm', session)).code).toBe(204);
      expect((await visit('/confirm', session)).code).toBe(403);
    } finally {
      server.close();
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}, 15000);
