import type { Game } from './types';

/** ADR-1: games with progress playing or replaying, most recently updated first. */
export function selectNowPlaying(games: Game[]): Game[] {
  return games
    .filter((g) => g.status === 'owned' && (g.progress === 'playing' || g.progress === 'replaying'))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
