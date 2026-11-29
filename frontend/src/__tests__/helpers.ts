import type { Game } from '../types';

export function game(over: Partial<Game> = {}): Game {
  return {
    id: 1,
    title: 'Game',
    platform: 'PS5',
    status: 'owned',
    rating: null,
    notes: null,
    coverUrl: null,
    coverSource: null,
    rawgId: null,
    releaseDate: null,
    genres: [],
    description: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}
