export const OWNERSHIP = ['owned', 'wishlist'] as const;
export type Ownership = (typeof OWNERSHIP)[number];
export const PROGRESS = [
  'unplayed', 'backlog', 'playing', 'on-hold', 'completed', 'completed-100', 'dropped', 'replaying',
] as const;
export type Progress = (typeof PROGRESS)[number];

// "unset" is a filter for missing progress, never a stored value.
export const COLLECTION_STATUSES = [...PROGRESS, 'unset'] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];
export type Status = Ownership | CollectionStatus;

export const STATUS_LABELS: Record<Status, string> = {
  owned: 'Owned',
  wishlist: 'Wishlist',
  unplayed: 'Unplayed',
  backlog: 'Backlog',
  playing: 'Playing',
  'on-hold': 'On Hold',
  completed: 'Completed',
  'completed-100': '100% Completed',
  dropped: 'Dropped',
  replaying: 'Replaying',
  unset: 'Not set',
};

export const SORT_FIELDS = [
  'title',
  'platform',
  'status',
  'rating',
  'releaseDate',
  'createdAt',
  'updatedAt',
] as const;
export type SortField = (typeof SORT_FIELDS)[number] | 'minutes';

export const SORT_LABELS: Record<SortField, string> = {
  title: 'Title',
  platform: 'Platform',
  status: 'Status',
  rating: 'Rating',
  releaseDate: 'Release date',
  createdAt: 'Date added',
  updatedAt: 'Last updated',
  minutes: 'Time played',
};

export type Order = 'asc' | 'desc';

export type PhotoSlot = 'front' | 'back' | 'contents';
export interface CopyDetails {
  format?: string;
  edition?: string;
  condition?: string;
  completeness?: string;
  region?: string;
  acquired?: string;
  paid?: number;
  value?: number;
  source?: string;
  location?: string;
  priority?: string;
  target?: number;
  shop?: string;
}

export interface Playthrough {
  minutes?: number;
  started?: string;
  finished?: string;
  lastPlayed?: string;
  percent?: number;
  completions?: number;
}

export interface PersonalDetails {
  copyDetails?: CopyDetails;
  playthrough?: Playthrough;
  favorite?: boolean;
}

export interface Game extends PersonalDetails {
  backdropUrl?: string | null;
  photos?: Partial<Record<PhotoSlot, string>>;
  id: number;
  title: string;
  platform: string;
  status: Ownership;
  progress: Progress | null;
  rating: number | null;
  notes: string | null;
  coverUrl: string | null;
  coverSource: 'rawg' | 'upload' | 'igdb' | null;
  rawgId: number | null;
  releaseDate: string | null;
  genres: string[];
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GameList {
  items: Game[];
  total: number;
}

export interface GameInput extends PersonalDetails {
  title: string;
  platform: string;
  status: Ownership;
  progress?: Progress | null;
  rating?: number | null;
  notes?: string | null;
  rawgId?: number | null;
  releaseDate?: string | null;
  genres?: string[];
}

export interface MetadataResult {
  rawgId: number;
  title: string;
  releaseDate: string | null;
  coverUrl: string | null;
  platforms: string[];
}

/** ADR-17: GET /api/metadata/games/:rawgId, the preview behind the before/after table. */
export interface RawgGamePreview {
  rawgId: number;
  title: string;
  releaseDate: string | null;
  genres: string[];
  description: string | null;
  coverUrl: string | null;
}

export interface Identity {
  protocol: 20;
  authenticated: true;
  user: { id: string; name: string; role: 'member' | 'admin' };
  collectionId: string;
  contextId: string;
  csrfToken: string;
  validation: boolean;
}
export type Session = Identity | {protocol:20; authenticated:false};

export interface Health {
  ok: boolean;
  metadataEnabled: boolean;
  /** ADR-19: IGDB credentials are in force. Every IGDB action is hidden without them. */
  igdbEnabled: boolean;
}

/** GET / PUT / DELETE /api/settings/rawg (ADR-18). The key itself is never returned. */
export interface RawgKeyStatus {
  configured: boolean;
  source: 'saved' | 'env' | 'none';
  /** Last 4 characters of the key in force; can be null while configured. */
  hint: string | null;
}

/** GET / PUT / DELETE /api/settings/igdb (ADR-19). The secret is never returned; `hint` is the end of the Client ID. */
export interface IgdbStatus {
  configured: boolean;
  source: 'saved' | 'env' | 'none';
  hint: string | null;
}

/** ADR-19: one cover candidate from IGDB. `previewUrl` points at images.igdb.com. */
export interface IgdbGameResult {
  igdbId: number;
  title: string;
  year: number | null;
  /** IGDB abbreviations, for display only. */
  platforms: string[];
  imageId: string;
  previewUrl: string;
}

/** ADR-19: one logo candidate; `version` is null for the platform's own logo. */
export interface IgdbLogoResult {
  igdbPlatformId: number;
  name: string;
  version: string | null;
  imageId: string;
  previewUrl: string;
  /** ADR-20: this is the IGDB version of the console's model (computed by the server). */
  matchesModel: boolean;
}

export interface IgdbSuggestion<T> {
  candidates: T[];
  confident: boolean;
}

export interface VersionInfo {
  version: string;
  updateCheck: boolean;
  latest: string | null;
  url: string | null;
  updateAvailable: boolean;
}

export interface Filters {
  store?: string;
  untagged?: boolean;
  playtime?: import('./playtime').PlaytimeBucket;
  rating?: number;
  q: string;
  platform: string;
  status: CollectionStatus[];
  genre: string[];
  sort: SortField;
  order: Order;
  view: 'grid' | 'list';
}

/** ADR-15: one suggested row from POST /api/import/photo. */
export interface ImportMatch {
  rawgId: number;
  title: string;
  releaseDate: string | null;
  coverUrl: string | null;
  platforms: string[];
}

export interface ImportCandidate {
  /** 1-based row number. */
  id: number;
  detectedText: string;
  originalText?: string;
  visualMatch?: boolean;
  confidence: number;
  platformHint: string | null;
  preselected: boolean;
  matches: ImportMatch[];
}

/** ADR-16: consoles. Money is integer euro cents; platform is the same plain string as on games. */
export const CONSOLE_STATUSES = ['owned', 'wishlist'] as const;
export type ConsoleStatus = (typeof CONSOLE_STATUSES)[number];

export const CONDITIONS = ['new', 'like-new', 'good', 'worn', 'faulty'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  new: 'New (sealed)',
  'like-new': 'Like new',
  good: 'Good',
  worn: 'Worn',
  faulty: 'Faulty',
};

export interface Accessory {
  name: string;
  quantity: number;
}

export interface Console {
  id: number;
  platform: string;
  /** "Edition / colour": free text. */
  edition: string | null;
  /** ADR-20: key of the model catalogue (GET /api/console-models), of the same platform, or null. */
  model: string | null;
  /** Catalogue label of `model`, resolved by the server; null without a model. */
  modelLabel: string | null;
  status: ConsoleStatus;
  condition: Condition | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  estimatedValue: number | null;
  serialNumber: string | null;
  notes: string | null;
  accessories: Accessory[];
  /** ADR-19: the IGDB logo, served from /covers. Read only: set and removed through the logo routes. */
  imageUrl: string | null;
  imageSource: 'igdb' | null;
  /** Optional for older servers. Personal photos are never copied with the logo. */
  photoUrl?: string | null;
  photoModel?: string | null;
  /** Games in the Collection (owned games only) with exactly the same platform. */
  gameCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConsoleList {
  items: Console[];
  total: number;
}

export type ConsoleInput = Partial<Omit<Console, 'id' | 'gameCount' | 'imageUrl' | 'imageSource' | 'photoUrl' | 'photoModel' | 'modelLabel' | 'createdAt' | 'updatedAt'>>;

/** ADR-20: one hardware model of the catalogue shipped with the app. Platforms and models are in catalogue order. */
export interface ConsoleModel {
  key: string;
  label: string;
  codes: string | null;
  year: number | null;
  /** Retired: not offered for a new unit, still shown on a stored one. */
  hidden: boolean;
  editions?: string[];
  igdbVersion?: string;
}

export interface ModelPlatform {
  platform: string;
  models: ConsoleModel[];
}

/** GET /api/consoles/model-suggestions: one row per console without a model that the catalogue can say something about. */
export interface ModelSuggestion {
  consoleId: number;
  current: { platform: string; edition: string | null };
  model: string | null;
  candidates: string[];
  editionAfter: string | null;
  reason: 'alias' | 'only-model' | 'ambiguous';
}
