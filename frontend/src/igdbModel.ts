// ADR-19: client-side logic of the IGDB settings card and the two pickers.
import { ApiError } from './api';
import { PLATFORM_GROUPS } from './platformList';
import type { IgdbGameResult, IgdbLogoResult, IgdbStatus } from './types';

export const IGDB_README = 'https://github.com/romlugas/games-collection#igdb-images';
export const MAX_IGDB_QUERY = 100;
const CREDENTIAL = /^[A-Za-z0-9]{20,64}$/;

/** Format check made before asking the server, one message per field. The typed value is never repeated. */
export function checkCredential(value: string, label: 'Client ID' | 'Client Secret'): string | null {
  const v = value.trim();
  if (!v) return `Paste the ${label} first.`;
  return CREDENTIAL.test(v) ? null : `That does not look like a ${label} (20 to 64 letters or digits).`;
}

export function igdbStatusText(s: IgdbStatus): string {
  const end = s.hint ? `, Client ID ends with ${s.hint}` : '';
  if (s.source === 'saved') return `Saved in the app${end}.`;
  if (s.source === 'env') return `From IGDB_CLIENT_ID and IGDB_CLIENT_SECRET${end}.`;
  return 'Not configured. IGDB images are off: covers come from RAWG or your uploads, consoles keep their generated tiles.';
}

/** What to say when saving credentials fails. Nothing was saved in any of these cases. */
export function saveFailure(e: unknown): { title: string; detail: string } {
  const status = e instanceof ApiError ? e.status : -1;
  if (status === 400)
    return { title: 'Twitch rejected this Client ID and Secret.', detail: 'Check both values, and that the Twitch application is of type “Confidential”. Nothing was saved.' };
  if (status === 429) return { title: 'Too many tries.', detail: 'Wait a minute, then try again.' };
  if (status === 502 || status === 504) return { title: 'Can’t reach Twitch to check them.', detail: 'Nothing was saved. Try again in a moment.' };
  if (status === 0) return { title: 'Can’t reach the server.', detail: 'Check that the container is running on the NAS. Nothing was saved.' };
  return { title: 'Couldn’t save the credentials.', detail: `${e instanceof Error ? e.message : 'Request failed'}. Try again.` };
}

export interface IgdbProblem {
  kind: 'down' | 'busy' | 'off';
  title: string;
  detail: string;
}

/** A failed search or pick. `null` for 401: the login screen takes over. */
export function describeIgdbProblem(e: unknown, action: 'search' | 'pick' = 'search'): IgdbProblem | null {
  const status = e instanceof ApiError ? e.status : -1;
  switch (status) {
    case 401:
      return null;
    case 429:
      return { kind: 'busy', title: 'Too many requests to IGDB', detail: 'Wait a few seconds, then try again. Nothing was changed.' };
    case 503:
      return { kind: 'off', title: 'IGDB is not configured on this server', detail: 'Add the credentials in Settings. Nothing was changed.' };
    case 404:
      return { kind: 'off', title: 'This item no longer exists', detail: 'It may have been deleted on another device. Nothing was changed.' };
    case 0:
      return { kind: 'down', title: 'Can’t reach the server', detail: 'Check that the container is running on the NAS, then try again.' };
    default:
      return action === 'pick'
        ? { kind: 'down', title: 'The image could not be downloaded from IGDB', detail: 'Nothing was changed. Try again in a moment.' }
        : { kind: 'down', title: 'IGDB is not responding', detail: 'The search took too long or IGDB is down. Nothing was changed. Try again in a moment.' };
  }
}

/** "PS4, PS5, Switch +2": at most three IGDB abbreviations. */
export function igdbPlatformLine(platforms: readonly string[], max = 3): string {
  const shown = platforms.slice(0, max).join(', ');
  return platforms.length > max ? `${shown} +${platforms.length - max}` : shown;
}

export const coverDetail = (r: IgdbGameResult) => [r.year, igdbPlatformLine(r.platforms)].filter(Boolean).join(' · ') || 'Unknown year';
export const logoDetail = (r: IgdbLogoResult) => (r.version ? `Version: ${r.version}` : 'Platform logo');

/** Emulation and Hack have no IGDB platform (ADR-19): searching them searches every platform. */
export const IGDB_PLATFORM_OPTIONS: string[] = PLATFORM_GROUPS.flatMap((g) => g.platforms).filter((p) => p !== 'Emulation' && p !== 'Hack');
export const hasIgdbPlatform = (platform: string) => IGDB_PLATFORM_OPTIONS.includes(platform);
