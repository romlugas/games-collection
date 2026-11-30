import { describe, expect, it } from 'vitest';
import { PLATFORMS, PLATFORM_GROUPS, isListedPlatform, pickListedPlatform } from '../platformList';
import { shortPlatform } from '../platformNames';

describe('platformList', () => {
  it('has the three groups and no duplicates', () => {
    expect(PLATFORM_GROUPS.map((g) => g.label)).toEqual(['Home consoles', 'Handheld consoles', 'PC']);
    expect(new Set(PLATFORMS).size).toBe(PLATFORMS.length);
    expect(PLATFORMS).toHaveLength(23);
  });
  it('recognises listed values only', () => {
    expect(isListedPlatform('Switch 2')).toBe(true);
    expect(isListedPlatform('PC')).toBe(false);
    expect(isListedPlatform('Xbox One')).toBe(false);
  });
  it('maps RAWG names to list entries, never guessing', () => {
    expect(pickListedPlatform(['Nintendo 3DS'].map(shortPlatform))).toBe('Nintendo 3DS');
    expect(pickListedPlatform(['Nintendo DS', 'Game Boy Advance', 'Nintendo 64'].map(shortPlatform))).toBe('');
    expect(pickListedPlatform(['PlayStation 5', 'PC'].map(shortPlatform))).toBe('PS5');
    expect(pickListedPlatform(['PC', 'Xbox One'])).toBe('');
    expect(pickListedPlatform(['PlayStation 5', 'PlayStation 4'].map(shortPlatform))).toBe('');
  });
});
