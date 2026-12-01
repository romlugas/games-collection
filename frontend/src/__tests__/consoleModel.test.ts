import { describe, expect, it } from 'vitest';
import {
  consoleHue, consoleName, consoleTotals, filterConsoles, gamesOnPlatform, navCounts, playsOn, sortConsoles, wished,
} from '../consoleModel';
import { CONSOLE_PLATFORMS, CONSOLE_PLATFORM_GROUPS, isPcPlatform } from '../platformList';
import { computeConsoleStats } from '../statsModel';
import { consoleFx as c, game } from './helpers';

describe('console names and tiles', () => {
  it('names a console by platform then edition', () => {
    expect(consoleName(c({ platform: 'PS5', edition: 'Slim' }))).toBe('PS5 Slim');
    expect(consoleName(c({ platform: 'Switch' }))).toBe('Switch');
  });
  it('gives each family its own hue and a fallback', () => {
    expect(consoleHue('PS5')).toBe(222);
    expect(consoleHue('PSP')).toBe(222);
    expect(consoleHue('Switch 2')).toBe(352);
    expect(consoleHue('Game Boy Advance')).toBe(160);
    expect(consoleHue('Something new')).toBe(210);
  });
});

describe('console platforms (ADR-16)', () => {
  it('offers the Home and Handheld groups only: no PC group, no Xbox', () => {
    expect(CONSOLE_PLATFORM_GROUPS.map((g) => g.label)).toEqual(['Home consoles', 'Handheld consoles']);
    for (const p of ['Steam', 'Emulation', 'Hack']) expect(CONSOLE_PLATFORMS).not.toContain(p);
    expect(CONSOLE_PLATFORMS.some((p) => /xbox/i.test(p))).toBe(false);
    expect(CONSOLE_PLATFORMS).toContain('PS5');
  });
});

describe('sortConsoles', () => {
  const list = [
    c({ id: 1, platform: 'Switch', estimatedValue: 100, gameCount: 5, purchaseDate: '2022-01-01', createdAt: '2026-01-03T00:00:00Z' }),
    c({ id: 2, platform: 'PS5', estimatedValue: null, gameCount: 9, purchaseDate: null, createdAt: '2026-01-01T00:00:00Z' }),
    c({ id: 3, platform: 'PS4', estimatedValue: 300, gameCount: 1, purchaseDate: '2024-05-05', createdAt: '2026-01-02T00:00:00Z' }),
  ];
  const ids = (s: Parameters<typeof sortConsoles>[1]) => sortConsoles(list, s).map((x) => x.id);
  it('sorts by platform, most games, value (no value last), purchase date and recency', () => {
    expect(ids('platform')).toEqual([3, 2, 1]);
    expect(ids('games')).toEqual([2, 1, 3]);
    expect(ids('value')).toEqual([3, 1, 2]);
    expect(ids('bought')).toEqual([3, 1, 2]);
    expect(ids('createdAt')).toEqual([1, 3, 2]);
  });
  it('does not change the input', () => {
    sortConsoles(list, 'games');
    expect(list.map((x) => x.id)).toEqual([1, 2, 3]);
  });
});

describe('totals', () => {
  it('sums what is set and compares only consoles that have both prices', () => {
    const t = consoleTotals([
      c({ purchasePrice: 44900, estimatedValue: 38000, gameCount: 3 }),
      c({ id: 2, purchasePrice: 30000, estimatedValue: null, gameCount: 2 }),
      c({ id: 3, purchasePrice: null, estimatedValue: 9000 }),
    ]);
    expect(t).toMatchObject({ count: 3, paid: 74900, paidCount: 2, value: 47000, valueCount: 2, diff: -6900, games: 5 });
  });
  it('has no difference when no console has both', () => {
    expect(consoleTotals([c({ purchasePrice: 100 }), c({ id: 2, estimatedValue: 50 })]).diff).toBeNull();
    expect(consoleTotals([]).diff).toBeNull();
  });
});

describe('link with games', () => {
  const consoles = [c({ id: 1, platform: 'Switch' }), c({ id: 2, platform: 'Switch', edition: 'OLED' }), c({ id: 3, platform: 'Switch 2', status: 'wishlist' }), c({ id: 4, platform: 'PS5' })];
  it('plays on the owned consoles with exactly the same platform', () => {
    expect(playsOn(consoles, 'Switch').map((x) => x.id)).toEqual([1, 2]);
    expect(playsOn(consoles, 'Switch 2')).toEqual([]); // wished, and no backward compatibility
    expect(playsOn(consoles, 'PS4')).toEqual([]);
  });
  it('shows nothing for the PC group', () => {
    const pc = [c({ platform: 'Steam' })];
    expect(isPcPlatform('Steam')).toBe(true);
    expect(playsOn(pc, 'Steam')).toEqual([]);
  });
  it('lists collection games on a platform, most recently updated first, never wishlist ones', () => {
    const games = [
      game({ id: 1, platform: 'PS5', updatedAt: '2026-01-01T00:00:00Z' }),
      game({ id: 2, platform: 'PS5', updatedAt: '2026-02-01T00:00:00Z', status: 'playing' }),
      game({ id: 3, platform: 'PS5', status: 'wishlist' }),
      game({ id: 4, platform: 'PS4' }),
    ];
    expect(gamesOnPlatform(games, 'PS5').map((g) => g.id)).toEqual([2, 1]);
  });
});

describe('navigation counts', () => {
  it('counts owned consoles, and wished games plus wished consoles', () => {
    const games = [game({ id: 1, status: 'wishlist' }), game({ id: 2, status: 'wishlist' }), game({ id: 3 })];
    const consoles = [c({ id: 1 }), c({ id: 2 }), c({ id: 3, status: 'wishlist' })];
    expect(navCounts(games, consoles)).toEqual({ consoles: 2, wishlist: 3 });
    expect(wished(consoles)).toHaveLength(1);
  });
});

describe('search', () => {
  it('matches platform and edition, never the serial number or notes', () => {
    const list = [c({ id: 1, platform: 'PS5', edition: 'Slim', serialNumber: 'ABC123', notes: 'zelda' }), c({ id: 2, platform: 'Switch' })];
    expect(filterConsoles(list, 'slim').map((x) => x.id)).toEqual([1]);
    expect(filterConsoles(list, 'abc123')).toEqual([]);
    expect(filterConsoles(list, 'zelda')).toEqual([]);
    expect(filterConsoles(list, '  ')).toHaveLength(2);
  });
});

describe('computeConsoleStats', () => {
  const consoles = [
    c({ id: 1, platform: 'PS5', edition: 'Slim', purchasePrice: 44900, estimatedValue: 38000, gameCount: 2 }),
    c({ id: 2, platform: 'Switch', purchasePrice: 30000, estimatedValue: 26000, gameCount: 1 }),
    c({ id: 3, platform: 'Switch 2', status: 'wishlist' }),
  ];
  const games = [
    game({ id: 1, platform: 'PS5' }), game({ id: 2, platform: 'PS5', status: 'completed' }), game({ id: 3, platform: 'Switch' }),
    game({ id: 4, platform: 'Steam' }), game({ id: 5, platform: 'Steam' }), game({ id: 6, platform: 'Switch', status: 'wishlist' }),
  ];
  const s = computeConsoleStats(consoles, games)!;
  it('is null without consoles, so the section is hidden', () => {
    expect(computeConsoleStats([], games)).toBeNull();
  });
  it('counts owned and wished, totals and the difference', () => {
    expect(s).toMatchObject({ owned: 2, wished: 1, paid: 74900, paidCount: 2, value: 64000, valueCount: 2, diff: -10900 });
    expect(s.diffPct).toBe(-15);
  });
  it('splits collection games with and without a console (wishlist games do not count)', () => {
    expect(s).toMatchObject({ gamesWith: 3, gamesWithout: 2, collection: 5 });
    expect(s.without).toEqual([{ label: 'Steam', count: 2 }]);
  });
  it('lists games and value per owned console', () => {
    expect(s.perConsole).toEqual([{ label: 'PS5 Slim', count: 2 }, { label: 'Switch', count: 1 }]);
    expect(s.valuePerConsole.map((r) => r.label)).toEqual(['PS5 Slim', 'Switch']);
  });
});
