import { HttpError } from './errors.js';

export interface Candidate {
  appId: number;
  title: string;
  minutes: number | null;
}

export interface LibraryProvider {
  library(steamId: string, free: boolean): Promise<{ games: Candidate[]; invalid: number; duplicates: number }>;
}

export function validateId(id: string) {
  if (typeof id !== 'string' || !/^\d{17}$/.test(id)) throw new HttpError(400, 'Enter a 17-digit SteamID64.');
}

export class SteamClient implements LibraryProvider {
  constructor(
    private key = '',
    private fetchFn = fetch,
  ) {}

  async library(steamId: string, free: boolean) {
    validateId(steamId);
    if (!this.key) throw new HttpError(400, 'Enter your personal Steam Web API key in Settings.');
    const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/');
    url.search = new URLSearchParams({
      key: this.key,
      steamid: steamId,
      include_appinfo: '1',
      include_played_free_games: free ? '1' : '0',
    }).toString();
    // Never propagate request errors containing a URL or a response body.
    const res = await this.fetchFn(url, { signal: AbortSignal.timeout(15000), redirect: 'error' }).catch(() => {
      throw new HttpError(503, 'Steam is unavailable or timed out. Try again later.');
    });
    if ([401, 403].includes(res.status))
      throw new HttpError(400, 'Steam refused access. Check the API key and profile.');
    if (res.status === 429) throw new HttpError(429, 'Steam request limit reached. Try later.');
    if (!res.ok) throw new HttpError(502, 'Steam request failed.');
    const payload = (await res.json().catch(() => null))?.response;
    const rows = payload?.game_count === 0 && payload.games === undefined ? [] : payload?.games;
    if (!Array.isArray(rows) || !Number.isInteger(payload.game_count) || payload.game_count !== rows.length) {
      throw new HttpError(422, 'Incomplete Steam response. Check your SteamID and Game details privacy.');
    }
    const games = new Map<number, Candidate>();
    let invalid = 0,
      duplicates = 0;
    for (const row of rows) {
      const appId = row?.appid;
      const title = typeof row?.name === 'string' ? row.name.trim() : '';
      if (!Number.isSafeInteger(appId) || appId <= 0 || !title) {
        invalid++;
        continue;
      }
      if (games.has(appId)) {
        duplicates++;
        continue;
      }
      const m = row.playtime_forever;
      games.set(appId, { appId, title, minutes: Number.isSafeInteger(m) && m >= 0 ? m : null });
    }
    return { games: [...games.values()], invalid, duplicates };
  }
}
