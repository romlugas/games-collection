/**
 * Console model catalogue (ADR-20): hardware models of every console platform of the ADR-12 list.
 * Reference data shipped with the app, served by GET /api/console-models. Keys are stored in
 * `consoles.model`, so they are never removed or renamed (a retired entry gets `hidden: true`).
 * The order of the file is the release order inside a platform.
 */

export interface ConsoleModel {
  key: string;
  /** An ADR-12 platform label. */
  platform: string;
  label: string;
  /** Hardware codes shown next to the label. */
  codes: string | null;
  year: number | null;
  /** Lower case. Used only by the "Match models" review; never to rewrite data. */
  aliases: string[];
  /** Name of the IGDB platform version whose logo to prefer (ADR-19). A wrong name only weakens ordering. */
  igdbVersion?: string;
  /** Colour / edition suggestions for the free text "Edition / colour" field. */
  editions?: string[];
  /** Retired: not offered for new units, still resolved for stored ones. */
  hidden?: boolean;
}

/** Console platforms of ADR-12 (Home and Handheld groups), in list order. */
export const CONSOLE_PLATFORMS: readonly string[] = [
  'PS1', 'PS2', 'PS3', 'PS4', 'PS5',
  'NES', 'SNES', 'Nintendo 64', 'GameCube', 'Wii', 'Wii U', 'Switch', 'Switch 2',
  'Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S',
  'Master System', 'Mega Drive', 'Mega-CD', '32X', 'Saturn', 'Dreamcast',
  'PSP', 'PS Vita', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Nintendo 3DS', 'Game Gear',
];

const GBC_EDITIONS = ['Berry', 'Grape', 'Kiwi', 'Dandelion', 'Teal', 'Atomic Purple', 'Pokémon edition'];
const SP_EDITIONS = ['Platinum', 'Cobalt', 'Flame', 'NES Classic', 'Tribal', 'Onyx', 'Pearl Blue', 'Graphite'];

const m = (
  key: string,
  platform: string,
  label: string,
  codes: string | null,
  year: number | null,
  aliases: string[],
  extra: Pick<ConsoleModel, 'igdbVersion' | 'editions' | 'hidden'> = {},
): ConsoleModel => ({ key, platform, label, codes, year, aliases, ...extra });

const MODELS: ConsoleModel[] = [
  m('ps1-original', 'PS1', 'Original', 'SCPH-1000 – 9000', 1994, ['original', 'fat', 'scph-1000', 'scph-5500', 'scph-7500', 'scph-9000']),
  m('ps1-psone', 'PS1', 'PSone', 'SCPH-100 / 101', 2000, ['psone', 'ps one', 'slim', 'scph-100', 'scph-101']),

  m('ps2-original', 'PS2', 'Original (Fat)', 'SCPH-10000 – 50000', 2000, ['fat', 'original', 'phat', 'scph-30000', 'scph-50000']),
  m('ps2-slim', 'PS2', 'Slim', 'SCPH-70000 – 90000', 2004, ['slim', 'scph-70000', 'scph-75000', 'scph-77000', 'scph-79000', 'scph-90000']),

  m('ps3-original', 'PS3', 'Original (Fat)', 'CECHA – CECHQ', 2006, ['fat', 'original', 'phat', 'cecha', 'cechb', 'cechc', 'ceche', 'cechg', 'cechh', 'cechk', 'cechl', 'cechp', 'cechq'], { igdbVersion: 'PlayStation 3 Original' }),
  m('ps3-slim', 'PS3', 'Slim', 'CECH-2000 / 2100 / 2500 / 3000', 2009, ['slim', 'cech-2000', 'cech-2100', 'cech-2500', 'cech-3000'], { igdbVersion: 'PlayStation 3 Slim' }),
  m('ps3-super-slim', 'PS3', 'Super Slim', 'CECH-4000 – 4300', 2012, ['super slim', 'superslim', 'cech-4000', 'cech-4200', 'cech-4300'], { igdbVersion: 'PlayStation 3 Super Slim' }),

  m('ps4-original', 'PS4', 'PS4', 'CUH-1000 / 1100 / 1200', 2013, ['fat', 'original', 'cuh-1000', 'cuh-1100', 'cuh-1200'], { igdbVersion: 'PlayStation 4' }),
  m('ps4-slim', 'PS4', 'Slim', 'CUH-2000', 2016, ['slim', 'cuh-2000', 'cuh-2100', 'cuh-2200'], { igdbVersion: 'PlayStation 4 Slim' }),
  m('ps4-pro', 'PS4', 'Pro', 'CUH-7000', 2016, ['pro', 'cuh-7000', 'cuh-7100', 'cuh-7200'], { igdbVersion: 'PlayStation 4 Pro' }),

  m('ps5-standard', 'PS5', 'Standard', 'CFI-1000 / 1100 / 1200', 2020, ['standard', 'disc', 'disc edition', 'cfi-1000', 'cfi-1100', 'cfi-1200']),
  m('ps5-digital', 'PS5', 'Digital Edition', 'CFI-1000B / 1100B / 1200B', 2020, ['digital', 'digital edition', 'cfi-1000b', 'cfi-1100b', 'cfi-1200b']),
  m('ps5-slim', 'PS5', 'Slim', 'CFI-2000', 2023, ['slim', 'slim disc', 'cfi-2000', 'cfi-2100']),
  m('ps5-slim-digital', 'PS5', 'Slim Digital Edition', 'CFI-2000B', 2023, ['slim digital', 'digital slim', 'cfi-2000b', 'cfi-2100b']),
  m('ps5-pro', 'PS5', 'Pro', 'CFI-7000', 2024, ['pro', 'cfi-7000']),

  m('nes-original', 'NES', 'NES (front loader)', 'NES-001', 1985, ['front loader', 'front-loader', 'original', 'nes-001', 'famicom']),
  m('nes-top-loader', 'NES', 'NES-101 (top loader)', 'NES-101', 1993, ['top loader', 'top-loader', 'toploader', 'nes-101', 'new-style']),

  m('snes-original', 'SNES', 'SNES', 'SNS-001', 1991, ['original', 'sns-001', 'super famicom']),
  m('snes-mini-style', 'SNES', 'SNES (new-style, SNS-101)', 'SNS-101', 1997, ['new-style', 'new style', 'mini', 'sns-101', 'junior']),

  m('n64-original', 'Nintendo 64', 'Nintendo 64', 'NUS-001', 1996, ['original', 'nus-001']),

  m('gamecube-original', 'GameCube', 'GameCube', 'DOL-001', 2001, ['original', 'dol-001']),
  m('gamecube-dol-101', 'GameCube', 'GameCube (DOL-101)', 'DOL-101', 2004, ['dol-101', 'no digital out', 'no component']),

  m('wii-original', 'Wii', 'Wii', 'RVL-001', 2006, ['original', 'rvl-001']),
  m('wii-family', 'Wii', 'Wii Family Edition', 'RVL-210', 2011, ['family edition', 'family', 'rvl-210']),
  m('wii-mini', 'Wii', 'Wii Mini', 'RVL-201', 2012, ['mini', 'wii mini', 'rvl-201']),

  m('wiiu-original', 'Wii U', 'Wii U', 'WUP-101', 2012, ['original', 'wup-101']),

  m('switch-original', 'Switch', 'Original', 'HAC-001', 2017, ['original', 'v1', 'hac-001'], { igdbVersion: 'Nintendo Switch' }),
  m('switch-original-2019', 'Switch', 'Original (2019 battery)', 'HAC-001(-01)', 2019, ['original v2', 'v2', '2019', 'improved battery', 'new battery', 'hac-001-01']),
  m('switch-lite', 'Switch', 'Lite', 'HDH-001', 2019, ['lite', 'hdh-001'], { igdbVersion: 'Nintendo Switch Lite' }),
  m('switch-oled', 'Switch', 'OLED', 'HEG-001', 2021, ['oled', 'heg-001'], { igdbVersion: 'Nintendo Switch OLED' }),

  m('switch2-original', 'Switch 2', 'Switch 2', 'BEE-001', 2025, ['original', 'bee-001']),

  m('xbox-original', 'Xbox', 'Xbox', null, 2001, ['original']),

  m('xbox360-original', 'Xbox 360', 'Original', null, 2005, ['original', 'fat', 'phat']),
  m('xbox360-s', 'Xbox 360', 'Xbox 360 S', '1439', 2010, ['slim', '360 s', 'xbox 360 s', '1439']),
  m('xbox360-e', 'Xbox 360', 'Xbox 360 E', '1538', 2013, ['360 e', 'xbox 360 e', '1538']),

  m('xboxone-original', 'Xbox One', 'Original', '1540', 2013, ['original', 'fat', '1540']),
  m('xboxone-s', 'Xbox One', 'One S', '1681', 2016, ['slim', 'one s', 'xbox one s', '1681']),
  m('xboxone-x', 'Xbox One', 'One X', '1787', 2017, ['one x', 'xbox one x', 'scorpio', '1787']),
  m('xboxone-s-all-digital', 'Xbox One', 'One S All-Digital Edition', '1681', 2019, [
    'all-digital', 'all digital', 'digital', 'one s all-digital', 'one s all digital', 'xbox one s all-digital', 'xbox one s all digital',
  ]),

  m('xboxseries-x', 'Xbox Series X|S', 'Series X', '1882', 2020, ['series x', 'xbox series x', '1882']),
  m('xboxseries-s', 'Xbox Series X|S', 'Series S', '1881 / 1883', 2020, ['series s', 'xbox series s', '1881', '1883']),
  m('xboxseries-x-digital', 'Xbox Series X|S', 'Series X Digital Edition', null, 2024, [
    'digital', 'all-digital', 'all digital', 'x digital', 'series x digital', 'xbox series x digital',
  ]),

  m('mastersystem-original', 'Master System', 'Master System', null, 1986, ['original', 'model 1']),
  m('mastersystem-2', 'Master System', 'Master System II', 'MK-3006', 1990, ['ii', 'model 2', 'master system ii', 'master system 2', 'mk-3006']),

  m('megadrive-model-1', 'Mega Drive', 'Model 1', 'MK-1601', 1988, ['original', 'model 1', 'mk1', 'mega drive 1', 'genesis 1', 'mk-1601']),
  m('megadrive-model-2', 'Mega Drive', 'Model 2', 'MK-1631', 1993, ['model 2', 'mk2', 'mega drive 2', 'mega drive ii', 'genesis 2', 'genesis ii', 'mk-1631']),
  m('megadrive-model-3', 'Mega Drive', 'Model 3 (Genesis 3)', 'MK-1461', 1998, ['model 3', 'genesis 3', 'majesco', 'mk-1461']),

  m('megacd-model-1', 'Mega-CD', 'Model 1 (front-loading)', 'MK-1690', 1991, ['original', 'model 1', 'front loading', 'front-loading', 'front loader', 'mk-1690']),
  m('megacd-model-2', 'Mega-CD', 'Model 2 (top-loading)', 'MK-4102', 1993, [
    'model 2', 'top loading', 'top-loading', 'top loader', 'mega-cd 2', 'mega cd 2', 'sega cd 2', 'mk-4102',
  ]),
  m('megacd-cdx', 'Mega-CD', 'Multi-Mega / CDX', 'MK-4121', 1994, ['cdx', 'genesis cdx', 'multi-mega', 'multi mega', 'multimega', 'mk-4121']),

  m('32x-original', '32X', '32X', 'MK-84000', 1994, ['original', 'mk-84000', 'mk-84000a']),

  m('saturn-model-1', 'Saturn', 'Model 1 (oval buttons)', 'MK-80000 / HST-3200', 1994, [
    'model 1', 'oval', 'oval buttons', 'mk-80000', 'hst-3200', 'hst-3210',
  ]),
  m('saturn-model-2', 'Saturn', 'Model 2 (round buttons)', 'MK-80000A / HST-3220', 1996, [
    'model 2', 'round', 'round buttons', 'mk-80000a', 'hst-3220',
  ]),

  m('dreamcast-original', 'Dreamcast', 'Dreamcast', 'HKT-3000 / 3020', 1998, ['original', 'hkt-3000', 'hkt-3020']),

  m('psp-1000', 'PSP', '1000', 'PSP-1000', 2004, ['1000', 'psp-1000', 'fat', 'phat']),
  m('psp-2000', 'PSP', '2000', 'PSP-2000', 2007, ['2000', 'psp-2000', 'slim', 'slim & lite', 'slim and lite']),
  m('psp-3000', 'PSP', '3000', 'PSP-3000', 2008, ['3000', 'psp-3000', 'brite']),
  m('psp-go', 'PSP', 'Go', 'PSP-N1000', 2009, ['go', 'psp go', 'n1000', 'psp-n1000']),
  m('psp-street', 'PSP', 'Street', 'PSP-E1000', 2011, ['street', 'e1000', 'psp-e1000']),

  m('vita-1000', 'PS Vita', 'PS Vita 1000 (OLED)', 'PCH-1000', 2011, ['1000', 'oled', 'pch-1000', 'original', 'fat']),
  m('vita-2000', 'PS Vita', 'PS Vita 2000 (Slim)', 'PCH-2000', 2013, ['2000', 'slim', 'lcd', 'pch-2000']),

  m('gb-original', 'Game Boy', 'Game Boy', 'DMG-01', 1989, ['original', 'brick', 'dmg', 'dmg-01']),
  m('gb-pocket', 'Game Boy', 'Game Boy Pocket', 'MGB-001', 1996, ['pocket', 'mgb-001']),
  m('gb-light', 'Game Boy', 'Game Boy Light', 'MGB-101', 1998, ['light', 'mgb-101']),

  m('gbc-original', 'Game Boy Color', 'Game Boy Color', 'CGB-001', 1998, ['cgb-001', 'gbc'], { editions: GBC_EDITIONS }),

  m('gba-original', 'Game Boy Advance', 'Game Boy Advance', 'AGB-001', 2001, ['original', 'agb-001']),
  m('gba-sp-ags-001', 'Game Boy Advance', 'Game Boy Advance SP (AGS-001)', 'AGS-001, front-lit', 2003, ['sp', 'gba sp', 'game boy advance sp', 'ags-001', 'front lit', 'front-lit', 'frontlit'], { editions: SP_EDITIONS }),
  m('gba-sp-ags-101', 'Game Boy Advance', 'Game Boy Advance SP (AGS-101)', 'AGS-101, backlit', 2005, ['sp', 'gba sp', 'game boy advance sp', 'ags-101', 'backlit', 'back lit', 'back-lit', 'brighter'], { editions: SP_EDITIONS }),
  m('gba-micro', 'Game Boy Advance', 'Game Boy Micro', 'OXY-001', 2005, ['micro', 'oxy-001']),

  m('ds-original', 'Nintendo DS', 'Nintendo DS', 'NTR-001', 2004, ['original', 'phat', 'fat', 'ntr-001']),
  m('ds-lite', 'Nintendo DS', 'DS Lite', 'USG-001', 2006, ['lite', 'ds lite', 'usg-001']),
  m('ds-dsi', 'Nintendo DS', 'DSi', 'TWL-001', 2008, ['dsi', 'twl-001']),
  m('ds-dsi-xl', 'Nintendo DS', 'DSi XL', 'UTL-001', 2009, ['dsi xl', 'dsi ll', 'utl-001']),

  m('3ds-original', 'Nintendo 3DS', 'Nintendo 3DS', 'CTR-001', 2011, ['3ds', 'original', 'ctr-001']),
  m('3ds-xl', 'Nintendo 3DS', '3DS XL', 'SPR-001', 2012, ['3ds xl', '3ds ll', 'spr-001', 'xl']),
  m('3ds-2ds', 'Nintendo 3DS', '2DS', 'FTR-001', 2013, ['2ds', 'ftr-001']),
  m('3ds-new', 'Nintendo 3DS', 'New 3DS', 'KTR-001', 2014, ['new 3ds', 'new nintendo 3ds', 'ktr-001']),
  m('3ds-new-xl', 'Nintendo 3DS', 'New 3DS XL', 'RED-001', 2014, ['new 3ds xl', 'new 3ds ll', 'red-001', 'xl']),
  m('3ds-new-2ds-xl', 'Nintendo 3DS', 'New 2DS XL', 'JAN-001', 2017, ['new 2ds xl', 'new 2ds ll', 'jan-001']),

  m('gamegear-original', 'Game Gear', 'Game Gear', 'MK-2110', 1990, ['original', 'mk-2110']),
  m('gamegear-micro', 'Game Gear', 'Game Gear Micro', null, 2020, ['micro', 'game gear micro']),
];

export const CONSOLE_MODELS: readonly ConsoleModel[] = MODELS;

const BY_KEY = new Map(MODELS.map((x) => [x.key, x]));

export function getModel(key: string | null | undefined): ConsoleModel | undefined {
  return key ? BY_KEY.get(key) : undefined;
}

/** Catalogue grouped by platform in ADR-12 order. Platforms without a model are left out. */
export function modelsByPlatform(): { platform: string; models: ConsoleModel[] }[] {
  return CONSOLE_PLATFORMS.map((platform) => ({
    platform,
    models: MODELS.filter((x) => x.platform === platform),
  })).filter((g) => g.models.length > 0);
}

/** Public shape of one catalogue entry: no aliases. */
export function publicModel(x: ConsoleModel) {
  return {
    key: x.key,
    label: x.label,
    codes: x.codes,
    year: x.year,
    hidden: x.hidden === true,
    ...(x.editions ? { editions: x.editions } : {}),
    ...(x.igdbVersion ? { igdbVersion: x.igdbVersion } : {}),
  };
}

const normalise = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** True when an IGDB platform version name is the one the model prefers (exact, ignoring case and punctuation). */
export function matchesIgdbVersion(model: ConsoleModel | undefined, version: string | null): boolean {
  return !!model?.igdbVersion && !!version && normalise(version) === normalise(model.igdbVersion);
}

export type SuggestionReason = 'alias' | 'only-model' | 'ambiguous';

export interface ModelSuggestion {
  consoleId: number;
  current: { platform: string; edition: string | null };
  model: string | null;
  candidates: string[];
  editionAfter: string | null;
  reason: SuggestionReason;
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Spaces and the separators people type between a model and a colour or size. */
const SEPARATORS = /^[\s·\-,/'"‘’“”]+|[\s·\-,/'"‘’“”]+$/gu;

/**
 * ADR-20 section 6. The longest alias found as whole words wins; the models that share that alias are the
 * candidates. Hidden models are never suggested. Returns undefined when nothing can be said.
 */
export function suggestModel(
  c: { id: number; platform: string; edition: string | null },
): ModelSuggestion | undefined {
  const visible = MODELS.filter((x) => x.platform === c.platform && !x.hidden);
  if (visible.length === 0) return undefined;
  const current = { platform: c.platform, edition: c.edition };

  const aliases = [...new Set(visible.flatMap((x) => x.aliases))].sort((a, b) => b.length - a.length);
  for (const alias of c.edition ? aliases : []) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(alias)}(?![\\p{L}\\p{N}])`, 'iu');
    const hit = re.exec(c.edition!);
    if (!hit) continue;
    const candidates = visible.filter((x) => x.aliases.includes(alias)).map((x) => x.key);
    // Each side loses its leftover separators, so "Charcoal · Slim, 250 GB" becomes "Charcoal 250 GB".
    const rest = [c.edition!.slice(0, hit.index), c.edition!.slice(hit.index + hit[0].length)]
      .map((part) => part.replace(SEPARATORS, ''))
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ');
    const editionAfter = rest === '' ? null : rest;
    return candidates.length === 1
      ? { consoleId: c.id, current, model: candidates[0], candidates, editionAfter, reason: 'alias' }
      : { consoleId: c.id, current, model: null, candidates, editionAfter, reason: 'ambiguous' };
  }
  if (visible.length === 1) {
    return {
      consoleId: c.id,
      current,
      model: visible[0].key,
      candidates: [visible[0].key],
      editionAfter: c.edition,
      reason: 'only-model',
    };
  }
  return undefined;
}
