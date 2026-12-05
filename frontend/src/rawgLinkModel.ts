// ADR-17: client-side logic of "Search something else" and "Link / Fix RAWG link".
import { ApiError } from './api';
import { shortPlatforms } from './platformNames';
import type { Game, RawgGamePreview } from './types';

export const MAX_PLATFORMS = 4;

/** "PS4, PS3, Xbox One, Xbox 360 +1": short names, at most four. */
export function platformLine(platforms: readonly string[]): string {
  const short = shortPlatforms([...platforms]);
  const shown = short.slice(0, MAX_PLATFORMS).join(', ');
  return short.length > MAX_PLATFORMS ? `${shown} +${short.length - MAX_PLATFORMS}` : shown;
}

export interface SearchProblem {
  kind: 'down' | 'busy' | 'off';
  title: string;
  detail: string;
}

/** What to tell the user when a search or preview request fails. Nothing was changed in any of these cases. */
export function describeProblem(e: unknown): SearchProblem | null {
  if (!(e instanceof ApiError)) return { kind: 'down', title: 'RAWG is not responding', detail: 'Something went wrong. Nothing was changed. Try again in a moment.' };
  switch (e.status) {
    case 401:
      return null; // the login screen takes over
    case 429:
      return { kind: 'busy', title: 'Too many searches', detail: 'RAWG is limited to 30 requests a minute. Wait a few seconds, then try again.' };
    case 503:
      return { kind: 'off', title: 'RAWG search is off on this server', detail: 'The server has no RAWG API key. Nothing was changed.' };
    case 404:
      return { kind: 'down', title: 'RAWG does not know this game', detail: 'Go back and pick another result. Nothing was changed.' };
    default:
      return { kind: 'down', title: 'RAWG is not responding', detail: 'The request took too long or RAWG is down. Nothing was changed. Try again in a moment.' };
  }
}

/** Another game of the collection that already has this RAWG id (never blocks; the same game on two platforms is normal). */
export function inCollection(games: readonly Pick<Game, 'id' | 'rawgId' | 'platform' | 'title'>[], rawgId: number, exceptId?: number) {
  return games.find((g) => g.rawgId === rawgId && g.id !== exceptId) ?? null;
}

export type Change = 'replaced' | 'added' | 'cleared' | 'same' | 'kept';

export const CHANGE_LABELS: Record<Change, string> = {
  replaced: 'Replaced',
  added: 'Added',
  cleared: 'Cleared',
  same: 'No change',
  kept: 'Kept',
};

function change(now: string | null, after: string | null): Change {
  if ((now ?? '') === (after ?? '')) return 'same';
  if (!now) return 'added';
  if (!after) return 'cleared';
  return 'replaced';
}

/** ADR-19: covers RAWG never replaces or removes. */
export const keptCover = (g: Pick<Game, 'coverSource'>) => g.coverSource === 'upload' || g.coverSource === 'igdb';

export const COVER_SOURCE_LABELS = { rawg: 'From RAWG', igdb: 'From IGDB', upload: 'Uploaded by you' } as const;

export interface Diff {
  title: Change;
  cover: Change;
  releaseDate: Change;
  genres: Change;
  description: Change;
}

/**
 * What "Replace" would do, field by field. A cover the user uploaded or picked on IGDB is never replaced (ADR-19). The title stays when
 * `keepTitle` is ticked. A RAWG game without a date, genres, description or cover clears those fields.
 */
export function diffGame(game: Game, p: RawgGamePreview, keepTitle: boolean): Diff {
  const list = (a: readonly string[]) => (a.length > 0 ? a.join('\n') : null);
  return {
    title: keepTitle ? 'kept' : change(game.title, p.title.trim()),
    cover: keptCover(game) ? 'kept' : p.coverUrl ? (game.coverUrl ? 'replaced' : 'added') : game.coverUrl ? 'cleared' : 'same',
    releaseDate: change(game.releaseDate, p.releaseDate),
    genres: change(list(game.genres), list(p.genres)),
    description: change(game.description, p.description),
  };
}
