import { describe, expect, it } from 'vitest';
import { PLATFORMS } from '../platformList';
import { hasLongWord, shortPlatform, shortPlatforms } from '../platformNames';

describe('platform names', () => {
  it('shortens known RAWG names', () => {
    expect(shortPlatform('PlayStation 5')).toBe('PS5');
    expect(shortPlatform('Nintendo Switch')).toBe('Switch');
    expect(shortPlatform('Xbox Series S/X')).toBe('Xbox Series X|S');
    expect(shortPlatform('PlayStation')).toBe('PS1');
  });

  it('maps every Xbox and Sega RAWG name to a listed label (ADR-21)', () => {
    const rawg = ['Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series S/X', 'SEGA Master System', 'Genesis', 'SEGA CD', 'SEGA 32X', 'SEGA Saturn', 'Dreamcast', 'Game Gear'];
    expect(rawg.map(shortPlatform)).toEqual([
      'Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S', 'Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast', 'Game Gear',
    ]);
    for (const p of rawg.map(shortPlatform)) expect(PLATFORMS).toContain(p);
  });

  it('keeps unknown names as they are', () => {
    expect(shortPlatform('PC')).toBe('PC');
    expect(shortPlatform('Atari 2600')).toBe('Atari 2600');
  });

  it('de-duplicates after shortening', () => {
    expect(shortPlatforms(['PlayStation 5', 'PS5', 'PC'])).toEqual(['PS5', 'PC']);
  });

  it('lets only names with a very long word break inside a card', () => {
    expect(hasLongWord('SegaMegaDriveGenesisJapanModel')).toBe(true);
    expect(hasLongWord('Sega SomeVeryObscureHomebrewConsole')).toBe(true);
    expect(hasLongWord('Sega Mega Drive / Genesis (Japan import)')).toBe(false);
    expect(hasLongWord('PlayStation 5')).toBe(false);
    expect(PLATFORMS.filter(hasLongWord)).toEqual([]);
  });
});
