import { describe, expect, it } from 'vitest';
import { PLATFORMS, PLATFORM_GROUPS, isListedPlatform, pickListedPlatform } from '../platformList';
import { shortPlatform } from '../platformNames';

describe('platformList', () => {
  it('has the three groups and no duplicates', () => {
    expect(PLATFORM_GROUPS.map((g) => g.label)).toEqual(['Home consoles', 'Handheld consoles', 'PC']);
    expect(new Set(PLATFORMS).size).toBe(PLATFORMS.length);
    expect(PLATFORMS).toHaveLength(34);
  });
  it('lists Xbox and Sega after Nintendo, in the ADR-21 order', () => {
    const [home, handheld] = PLATFORM_GROUPS;
    expect(home.platforms.slice(home.platforms.indexOf('Switch 2') + 1)).toEqual([
      'Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S',
      'Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast',
    ]);
    expect(handheld.platforms.slice(-1)).toEqual(['Game Gear']);
  });
  it('recognises listed values only', () => {
    expect(isListedPlatform('Switch 2')).toBe(true);
    expect(isListedPlatform('PC')).toBe(false);
    expect(isListedPlatform('Xbox One')).toBe(true);
    // Older spellings stay free values: stored data is never rewritten (ADR-4).
    for (const old of ['Xbox Series X', 'Genesis', 'Sega Mega Drive']) expect(isListedPlatform(old)).toBe(false);
  });
  it('maps RAWG names to list entries, never guessing', () => {
    expect(pickListedPlatform(['Nintendo 3DS'].map(shortPlatform))).toBe('Nintendo 3DS');
    expect(pickListedPlatform(['Nintendo DS', 'Game Boy Advance', 'Nintendo 64'].map(shortPlatform))).toBe('');
    expect(pickListedPlatform(['PlayStation 5', 'PC'].map(shortPlatform))).toBe('PS5');
    expect(pickListedPlatform(['PC', 'Xbox One'].map(shortPlatform))).toBe('Xbox One');
    expect(pickListedPlatform(['Genesis'].map(shortPlatform))).toBe('Mega Drive');
    expect(pickListedPlatform(['PlayStation 4', 'Xbox One'].map(shortPlatform))).toBe('');
    expect(pickListedPlatform(['PlayStation 5', 'PlayStation 4'].map(shortPlatform))).toBe('');
  });
});
