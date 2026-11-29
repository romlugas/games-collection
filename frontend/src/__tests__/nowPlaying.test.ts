import { describe, expect, it } from 'vitest';
import { selectNowPlaying } from '../nowPlaying';
import { game } from './helpers';

describe('selectNowPlaying', () => {
  it('keeps only playing games, most recently updated first', () => {
    const list = [
      game({ id: 1, status: 'playing', updatedAt: '2026-02-01T00:00:00Z' }),
      game({ id: 2, status: 'owned', updatedAt: '2026-05-01T00:00:00Z' }),
      game({ id: 3, status: 'playing', updatedAt: '2026-03-01T00:00:00Z' }),
      game({ id: 4, status: 'completed' }),
    ];
    expect(selectNowPlaying(list).map((g) => g.id)).toEqual([3, 1]);
  });

  it('does not mutate its input and returns [] when nothing is playing', () => {
    const list = [game({ id: 1, status: 'owned' })];
    expect(selectNowPlaying(list)).toEqual([]);
    expect(list).toHaveLength(1);
  });
});
