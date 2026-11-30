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
    ],
  },
  {
    label: 'Handheld consoles',
    platforms: ['PSP', 'PS Vita', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Nintendo 3DS'],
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
