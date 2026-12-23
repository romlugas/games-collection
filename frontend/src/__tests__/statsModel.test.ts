import { describe, expect, it } from 'vitest';
import { computeStats, gamesPerMonth, pct, ratingDistribution } from '../statsModel';
import { PROGRESS } from '../types';
import { game } from './helpers';

const now = new Date(2026, 10, 15);

describe('computeStats', () => {
  const games = [
    game({ id: 1, status: 'owned', platform: 'PS5', rating: 8, genres: ['RPG', 'Action'], createdAt: new Date(2026, 10, 2).toISOString() }),
    game({ id: 2, progress: 'completed', platform: 'PS5', rating: 9, genres: ['RPG'], createdAt: new Date(2026, 9, 2).toISOString() }),
    game({ id: 3, progress: 'playing', platform: 'Switch', rating: null, genres: [], createdAt: new Date(2026, 9, 5).toISOString() }),
    game({ id: 4, status: 'wishlist', platform: 'PC', rating: 10, genres: ['RPG'] }),
  ];
  const s = computeStats(games, now);

  it('counts collection and wishlist apart (ADR-11)', () => {
    expect(s.collection).toBe(3);
    expect(s.wishlist).toBe(1);
    expect(s.all).toBe(4);
    expect(s.backlog).toBe(0);
    expect(s.byStatus.find(r => r.status === 'unset')?.count).toBe(1);
  });

  it('distinguishes all eight progress values, including finished games being replayed', () => {
    const stats = computeStats(PROGRESS.map((progress, id) => game({ id, progress })));
    expect(stats.byStatus.filter(r => r.count === 1).map(r => r.status)).toEqual(PROGRESS);
    expect(stats.backlog).toBe(1);
    expect(stats.completed).toBe(3);
    expect(stats.playing.map(g => g.progress)).toEqual(['playing', 'replaying']);
  });

  it('computes completion and average rating on the collection only', () => {
    expect(s.completed).toBe(1);
    expect(s.completedPct).toBe(33);
    expect(s.rated).toBe(2);
    expect(s.avgRating).toBe(8.5);
  });

  it('tallies platforms and genres, most common first', () => {
    expect(s.platforms).toEqual([{ label: 'PS5', count: 2 }, { label: 'Switch', count: 1 }]);
    expect(s.genres).toEqual([{ label: 'RPG', count: 2 }, { label: 'Action', count: 1 }]);
  });

  it('handles an empty library', () => {
    const e = computeStats([], now);
    expect(e.completedPct).toBe(0);
    expect(e.avgRating).toBeNull();
    expect(e.perMonth).toHaveLength(12);
  });

  it('buckets games per month over a rolling year', () => {
    const m = gamesPerMonth(games.slice(0, 3), now);
    expect(m).toHaveLength(12);
    expect(m[11]).toEqual({ label: 'Nov 2026', count: 1 });
    expect(m[10]).toEqual({ label: 'Oct 2026', count: 2 });
    expect(m[0].label).toBe('Dec 2025');
  });

  it('merges ratings 1-3 into the first bucket', () => {
    const d = ratingDistribution([game({ rating: 1 }), game({ rating: 3 }), game({ rating: 4 }), game({ rating: 10 }), game({ rating: null })]);
    expect(d[0]).toEqual({ label: '≤3', count: 2 });
    expect(d[1]).toEqual({ label: '4', count: 1 });
    expect(d[7]).toEqual({ label: '10', count: 1 });
  });

  it('pct is safe on zero', () => {
    expect(pct(1, 0)).toBe(0);
    expect(pct(1, 3)).toBe(33);
  });
});
