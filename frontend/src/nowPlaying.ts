import type { Game } from './types';

/** ADR-1: games with status playing, most recently updated first. */
export function selectNowPlaying(games: Game[]): Game[] {
  return games.filter((g) => g.status === 'playing').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
