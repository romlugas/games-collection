import { describe, expect, it } from 'vitest';
import { shortPlatform, shortPlatforms } from '../platformNames';

describe('platform names', () => {
  it('shortens known RAWG names', () => {
    expect(shortPlatform('PlayStation 5')).toBe('PS5');
    expect(shortPlatform('Nintendo Switch')).toBe('Switch');
    expect(shortPlatform('Xbox Series S/X')).toBe('Xbox Series X');
    expect(shortPlatform('PlayStation')).toBe('PS1');
  });

  it('keeps unknown names as they are', () => {
    expect(shortPlatform('PC')).toBe('PC');
    expect(shortPlatform('Atari 2600')).toBe('Atari 2600');
  });

  it('de-duplicates after shortening', () => {
    expect(shortPlatforms(['PlayStation 5', 'PS5', 'PC'])).toEqual(['PS5', 'PC']);
  });
});
