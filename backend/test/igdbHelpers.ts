import { IgdbQueue } from '../src/igdb.js';
import { PNG_1PX } from './helpers.js';

export const CLIENT_ID = 'i'.repeat(26) + 'wxyz';
export const CLIENT_SECRET = 'S'.repeat(30);
export const ENV_ID = 'e'.repeat(26) + '1234';
export const ENV_SECRET = 'E'.repeat(30);

export const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });

export interface ApiCall {
  endpoint: string;
  body: string;
  token: string;
  clientId: string;
}

/** Fake id.twitch.tv + api.igdb.com. Accepts CLIENT_ID/CLIENT_SECRET and the ENV pair. */
export class FakeIgdb {
  tokens: string[] = [];
  tokenUrls: URL[] = [];
  calls: ApiCall[] = [];
  expiresIn = 3600 * 24 * 60;
  /** Statuses answered (once each) before the normal API answer. */
  apiStatuses: number[] = [];
  tokenStatus: number | undefined;
  games: (body: string) => unknown[] = () => [];
  platforms: (body: string) => unknown[] = () => [];

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.host === 'id.twitch.tv') {
      this.tokenUrls.push(url);
      if (this.tokenStatus) return json({ message: 'no' }, this.tokenStatus);
      const pair = `${url.searchParams.get('client_id')}:${url.searchParams.get('client_secret')}`;
      if (pair !== `${CLIENT_ID}:${CLIENT_SECRET}` && pair !== `${ENV_ID}:${ENV_SECRET}`) return json({}, 403);
      const token = `token-${this.tokens.length + 1}-secret`;
      this.tokens.push(token);
      return json({ access_token: token, expires_in: this.expiresIn, token_type: 'bearer' });
    }
    const headers = new Headers(init?.headers);
    const endpoint = url.pathname.replace('/v4/', '');
    const body = String(init?.body);
    this.calls.push({ endpoint, body, token: headers.get('authorization') ?? '', clientId: headers.get('client-id') ?? '' });
    const status = this.apiStatuses.shift();
    if (status) return json({}, status);
    return json(endpoint === 'games' ? this.games(body) : this.platforms(body));
  };
}

/** Serves a JPEG for .jpg URLs and a PNG for .png URLs, and records what was asked. */
export function fakeImages() {
  const urls: string[] = [];
  const state = { fail: undefined as undefined | (() => Promise<Response>) };
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (state.fail) return state.fail();
    return new Response(url.endsWith('.png') ? PNG_1PX : JPG, {
      headers: { 'content-type': url.endsWith('.png') ? 'image/png' : 'image/jpeg' },
    });
  };
  return { urls, state, fetchFn };
}

/** No throttling: the limits have their own tests. */
export const openQueue = () => new IgdbQueue({ perSecond: 1000, maxActive: 100, maxWaiting: 1000 });

export const rawGame = (id: number, name: string, platformIds: number[], imageId = `co${id}`) => ({
  id,
  name,
  first_release_date: 1_488_499_200,
  platforms: platformIds.map((p) => ({ id: p, name: `Platform ${p}`, abbreviation: `P${p}` })),
  cover: { id: 1, image_id: imageId },
});
