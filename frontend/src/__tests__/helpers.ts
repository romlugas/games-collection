import type { Console, Game } from '../types';

export function game(over: Partial<Game> = {}): Game {
  return {
    id: 1,
    title: 'Game',
    platform: 'PS5',
    status: 'owned',
    progress: null,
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

export function consoleFx(over: Partial<Console> = {}): Console {
  return {
    id: 1,
    platform: 'PS5',
    edition: null,
    model: null,
    modelLabel: null,
    status: 'owned',
    condition: null,
    purchaseDate: null,
    purchasePrice: null,
    estimatedValue: null,
    serialNumber: null,
    notes: null,
    accessories: [],
    imageUrl: null,
    imageSource: null,
    gameCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}
