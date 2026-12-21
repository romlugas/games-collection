import type { Console } from './types';

// A representative model for units without a known revision.
const defaults = new Map([
  ['PS1', 'ps1-original'],
  ['PS2', 'ps2-original'],
  ['PS3', 'ps3-original'],
  ['PS4', 'ps4-original'],
  ['PS5', 'ps5-standard'],
  ['NES', 'nes-original'],
  ['SNES', 'snes-original'],
  ['Nintendo 64', 'n64-original'],
  ['GameCube', 'gamecube-original'],
  ['Wii', 'wii-original'],
  ['Wii U', 'wiiu-original'],
  ['Switch', 'switch-original'],
  ['Switch 2', 'switch2-original'],
  ['Xbox', 'xbox-original'],
  ['Xbox 360', 'xbox360-original'],
  ['Xbox One', 'xboxone-original'],
  ['Xbox Series X|S', 'xboxseries-x'],
  ['Master System', 'mastersystem-original'],
  ['Mega Drive', 'megadrive-model-1'],
  ['Mega-CD', 'megacd-model-1'],
  ['32X', '32x-original'],
  ['Saturn', 'saturn-model-1'],
  ['Dreamcast', 'dreamcast-original'],
  ['PSP', 'psp-1000'],
  ['PS Vita', 'vita-1000'],
  ['Game Boy', 'gb-original'],
  ['Game Boy Color', 'gbc-original'],
  ['Game Boy Advance', 'gba-original'],
  ['Nintendo DS', 'ds-original'],
  ['Nintendo 3DS', '3ds-original'],
  ['Game Gear', 'gamegear-original'],
]);

export type ConsolePicture = Pick<Console, 'platform' | 'edition' | 'imageUrl'> &
  Partial<Pick<Console, 'modelLabel' | 'model' | 'photoModel' | 'photoUrl'>>;

export function catalogueKey(c: ConsolePicture) {
  const key = c.model ?? c.photoModel;
  return key && /^[a-z0-9-]+$/.test(key) ? key : defaults.get(c.platform);
}

export function photoOptions(c: ConsolePicture) {
  const keys = [catalogueKey(c), defaults.get(c.platform)];
  const urls = new Set<string>();
  if (c.photoUrl) urls.add(c.photoUrl);
  for (const key of keys) if (key) urls.add('/consoles/' + key + '.webp');
  return [...urls];
}
