// ADR-12: the platform list is a fixed list of choices for the Add/Edit forms. The stored value is
// the label itself; per ADR-4 stored data is never rewritten. Adding a console is a one-line change here.
export interface PlatformGroup {
  label: string;
  platforms: string[];
}

export const PLATFORM_GROUPS: PlatformGroup[] = [
  {
    label: 'Home consoles',
    platforms: [
      'PS1', 'PS2', 'PS3', 'PS4', 'PS5',
      'NES', 'SNES', 'Nintendo 64', 'GameCube', 'Wii', 'Wii U', 'Switch', 'Switch 2',
      'Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S',
      'Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast',
    ],
  },
  {
    label: 'Handheld consoles',
    platforms: ['PSP', 'PS Vita', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Nintendo 3DS', 'Game Gear'],
  },
  { label: 'PC', platforms: ['Steam', 'Emulation', 'Hack'] },
];

export const PLATFORMS: string[] = PLATFORM_GROUPS.flatMap((g) => g.platforms);

export function isListedPlatform(value: string): boolean {
  return PLATFORMS.includes(value);
}

/** Value to preselect from RAWG platform names (already shortened): exactly one match, else ''. */
export function pickListedPlatform(names: string[]): string {
  const hits = [...new Set(names.filter(isListedPlatform))];
  return hits.length === 1 ? hits[0] : '';
}

/** ADR-16, ADR-21: consoles use the Home and Handheld groups only (no PC). */
export const CONSOLE_PLATFORM_GROUPS: PlatformGroup[] = PLATFORM_GROUPS.filter((g) => g.label !== 'PC');

export const CONSOLE_PLATFORMS: string[] = CONSOLE_PLATFORM_GROUPS.flatMap((g) => g.platforms);

/** The PC group (Steam, Emulation, Hack): there is no console to play those games on. */
export function isPcPlatform(platform: string): boolean {
  // Old imports may store the generic PC label. It is still not a console.
  return platform === 'PC' || (PLATFORM_GROUPS.find((g) => g.label === 'PC')?.platforms.includes(platform) ?? false);
}
