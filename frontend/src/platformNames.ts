// ADR-4: RAWG platform names are shortened only when prefilling the Add form from a RAWG
// result. Stored data is never rewritten.
const SHORT: Record<string, string> = {
  'PlayStation 5': 'PS5',
  'PlayStation 4': 'PS4',
  'PlayStation 3': 'PS3',
  'PlayStation 2': 'PS2',
  PlayStation: 'PS1',
  'PS Vita': 'PS Vita',
  'Xbox Series S/X': 'Xbox Series X|S',
  'Xbox One': 'Xbox One',
  'Xbox 360': 'Xbox 360',
  Xbox: 'Xbox',
  'Nintendo Switch': 'Switch',
  'Nintendo Switch 2': 'Switch 2',
  'Nintendo 3DS': 'Nintendo 3DS',
  'Nintendo DS': 'Nintendo DS',
  'Wii U': 'Wii U',
  Wii: 'Wii',
  'Game Boy Advance': 'Game Boy Advance',
  'Game Boy Color': 'Game Boy Color',
  'Game Boy': 'Game Boy',
  'Nintendo 64': 'Nintendo 64',
  'SEGA Master System': 'Master System',
  Genesis: 'Mega Drive',
  'SEGA CD': 'Mega-CD',
  'SEGA 32X': '32X',
  'SEGA Saturn': 'Saturn',
  macOS: 'Mac',
};

export function shortPlatform(name: string): string {
  return SHORT[name] ?? name;
}

/** A stored free-text platform with a word too long to fit a narrow card: it has to be allowed to break. */
export function hasLongWord(name: string): boolean {
  // 11 letters ("PlayStation") still fit; the longest word in the fixed list has 9.
  return name.split(/\s+/).some((word) => word.length > 11);
}

export function shortPlatforms(names: string[]): string[] {
  return [...new Set(names.map(shortPlatform))];
}
