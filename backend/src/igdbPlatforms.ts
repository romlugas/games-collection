/**
 * Platform labels of the ADR-12 list mapped to IGDB platform ids (ADR-19). Emulation, Hack and any
 * other label have no mapping. A wrong id only weakens matching: searches fall back to no filter.
 */
export const IGDB_PLATFORM_IDS: Readonly<Record<string, number>> = {
  PS1: 7,
  PS2: 8,
  PS3: 9,
  PS4: 48,
  PS5: 167,
  NES: 18,
  SNES: 19,
  'Nintendo 64': 4,
  GameCube: 21,
  Wii: 5,
  'Wii U': 41,
  Switch: 130,
  'Switch 2': 508,
  PSP: 38,
  'PS Vita': 46,
  'Game Boy': 33,
  'Game Boy Color': 22,
  'Game Boy Advance': 24,
  'Nintendo DS': 20,
  'Nintendo 3DS': 37,
  Xbox: 11,
  'Xbox 360': 12,
  'Xbox One': 49,
  'Xbox Series X|S': 169,
  'Master System': 64,
  'Mega Drive': 29,
  'Mega-CD': 78,
  '32X': 30,
  Saturn: 32,
  Dreamcast: 23,
  'Game Gear': 35,
  Steam: 6,
};

export function igdbPlatformId(label: string | undefined): number | undefined {
  // hasOwn: a label such as "constructor" must not read the prototype.
  return label !== undefined && Object.hasOwn(IGDB_PLATFORM_IDS, label) ? IGDB_PLATFORM_IDS[label] : undefined;
}
