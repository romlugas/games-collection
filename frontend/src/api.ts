import { currentIdentity, lifetime } from './identity';
import type { Console, ConsoleInput, ConsoleList, Filters, Game, GameInput, GameList, Health, ImportCandidate, MetadataResult, RawgGamePreview, RawgKeyStatus, Session, VersionInfo, IgdbGameResult, IgdbLogoResult, IgdbStatus, IgdbSuggestion, ModelPlatform, ModelSuggestion, PhotoSlot } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the server could not be reached at all. */
    public status: number,
    /** Seconds from a Retry-After header (429), when present. */
    public retryAfter?: number,
  ) {
    super(message);
  }
}

// ADR-5: any 401 from the API means the session is gone. The app registers one handler that shows the login screen.
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

let readOnly = false;
export function setReadOnly(value: boolean) {
  readOnly = value;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (currentIdentity()?.validation && init?.method && init.method!=='GET' && path!=='/api/logout') throw new ApiError('Validation copy is read-only',403);
  if (readOnly && path !== '/api/logout' && (path !== '/api/session' || (init?.method ?? 'GET') !== 'GET')) throw new ApiError('Offline copy is read-only', 0);
  const identity = currentIdentity();
  const scope = lifetime();
  const signal = init?.signal ? (typeof AbortSignal.any==='function'
    ? AbortSignal.any([scope,init.signal]) : init.signal) : scope;
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData)) headers.set('Content-Type','application/json');
  headers.set('X-Atlas-Protocol','20');
  if (identity) {
    headers.set('X-Atlas-Context',identity.contextId);
    if (init?.method && init.method !== 'GET') headers.set('X-Atlas-CSRF',identity.csrfToken);
  }
  let res: Response;
  try {
    res = await fetch(path, {
      cache: 'no-store',
      ...init,
      headers, signal,
    });
  } catch {
    scope.throwIfAborted();
    if (!init?.signal?.aborted && path !== '/api/session') globalThis.window?.dispatchEvent(new Event('atlas:unreachable'));
    throw new ApiError('Cannot reach the server', 0);
  }
  scope.throwIfAborted();
  if (res.ok && init?.method && init.method !== 'GET' && !['/api/login', '/api/logout'].includes(path)) {
    globalThis.window?.dispatchEvent(new Event('atlas:changed'));
  }
  if ([502, 503, 504].includes(res.status) && path !== '/api/session') globalThis.window?.dispatchEvent(new Event('atlas:unreachable'));
  if (res.status === 204) return undefined as T;
  let body: unknown = null;
  const text = await res.text();
  scope.throwIfAborted();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const msg =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Request failed (${res.status})`;
    // A wrong password on the login form is a 401 too, but it is handled by the form itself.
    if ((res.status === 401 && path !== '/api/login') || res.headers.get('X-Atlas-Session')==='changed' || res.status===426) unauthorizedHandler?.();
    const wait = Number(res.headers.get('Retry-After'));
    throw new ApiError(msg, res.status, Number.isFinite(wait) && wait > 0 ? wait : undefined);
  }
  return body as T;
}

export function listGames(f: Filters, signal?: AbortSignal, ownership?: Game['status']): Promise<GameList> {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.platform) p.set('platform', f.platform);
  if (ownership) p.set('status', ownership);
  if (f.status.length) p.set('progress', f.status.join(','));
  if (f.genre.length) p.set('genre', f.genre.join(','));
  p.set('sort', f.sort === 'status' ? 'progress' : f.sort);
  p.set('order', f.order);
  return request<GameList>(`/api/games?${p}`, { signal });
}

export const getSession = (signal?: AbortSignal) => request<Session>('/api/session', { signal });
export const login = (login: string,password: string) =>
  request<Session>('/api/login', { method: 'POST', body: JSON.stringify({ login,password }) });
export const logout = () => request<void>('/api/logout', { method: 'POST' });

export const getHealth = () => request<Health>('/api/health');
export const getRawgKey = () => request<RawgKeyStatus>('/api/settings/rawg');
export const saveRawgKey = (key: string) => request<RawgKeyStatus>('/api/settings/rawg', { method: 'PUT', body: JSON.stringify({ key }) });
export const removeRawgKey = () => request<RawgKeyStatus>('/api/settings/rawg', { method: 'DELETE' });
export const getVersion = () => request<VersionInfo>('/api/version');
export const getPlatforms = () => request<string[]>('/api/platforms');
export const getGame = (id: number) => request<Game>(`/api/games/${id}`);

export const createGame = (input: GameInput & { igdbImageId?: string }) =>
  request<Game>('/api/games', { method: 'POST', body: JSON.stringify(input) });

export const updateGame = (id: number, patch: Partial<GameInput>) =>
  request<Game>(`/api/games/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });

export const deleteGame = (id: number) => request<void>(`/api/games/${id}`, { method: 'DELETE' });

export const uploadCover = (id: number, file: File) => {
  const body = new FormData();
  body.append('file', file);
  return request<Game>(`/api/games/${id}/cover`, { method: 'POST', body });
};

export const deleteCover = (id: number) => request<Game>(`/api/games/${id}/cover`, { method: 'DELETE' });

export function setGamePhoto(id: number, slot: PhotoSlot, file: File | null) {
  const path = `/api/games/${id}/photos/${slot}`;
  if (!file) return request<Game>(path, { method: 'DELETE' });
  const body = new FormData();
  body.append('file', file);
  return request<Game>(path, { method: 'POST', body });
}

export const refreshMetadata = (id: number) =>
  request<Game>(`/api/games/${id}/refresh-metadata`, { method: 'POST' });

export const searchMetadata = (q: string, signal?: AbortSignal) =>
  request<{ results: MetadataResult[] }>(`/api/metadata/search?q=${encodeURIComponent(q)}`, { signal });

// ADR-17: preview of one RAWG game (read only), then apply it to a game.
export const getRawgGame = (rawgId: number, signal?: AbortSignal) => request<RawgGamePreview>(`/api/metadata/games/${rawgId}`, { signal });
export const linkRawg = (id: number, rawgId: number, keepTitle: boolean) =>
  request<Game>(`/api/games/${id}/rawg-link`, { method: 'POST', body: JSON.stringify({ rawgId, keepTitle }) });

// ADR-15. The photo goes to this one endpoint and nowhere else; the server keeps nothing.
export const getImportStatus = () => request<{ enabled: boolean }>('/api/import/status');

export function analysePhoto(file: File, signal?: AbortSignal) {
  const body = new FormData();
  body.append('file', file);
  return request<{ candidates: ImportCandidate[] }>('/api/import/photo', { method: 'POST', body, signal });
}

// ADR-16: consoles. Money travels as integer euro cents.
export const listConsoles = (signal?: AbortSignal) => request<ConsoleList>('/api/consoles', { signal });
export const getConsole = (id: number) => request<Console>(`/api/consoles/${id}`);
/** `copyImageFrom`: the server copies that console's logo file for the new one ("Add another", ADR-20). */
export const createConsole = (input: ConsoleInput & Pick<Console, 'platform' | 'status'> & { copyImageFrom?: number }) =>
  request<Console>('/api/consoles', { method: 'POST', body: JSON.stringify(input) });
export const updateConsole = (id: number, patch: ConsoleInput) =>
  request<Console>(`/api/consoles/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
/** ADR-20: static reference data (the server caches it for an hour). */
export const getConsoleModels = (signal?: AbortSignal) => request<{ platforms: ModelPlatform[] }>('/api/console-models', { signal });
export const getModelSuggestions = (signal?: AbortSignal) => request<ModelSuggestion[]>('/api/consoles/model-suggestions', { signal });
export const deleteConsole = (id: number) => request<void>(`/api/consoles/${id}`, { method: 'DELETE' });

// ADR-19: IGDB images. The credentials are write-only; the server builds every image URL from an `imageId`.
export const getIgdbSettings = () => request<IgdbStatus>('/api/settings/igdb');
export const saveIgdbSettings = (clientId: string, clientSecret: string) =>
  request<IgdbStatus>('/api/settings/igdb', { method: 'PUT', body: JSON.stringify({ clientId, clientSecret }) });
export const removeIgdbSettings = () => request<IgdbStatus>('/api/settings/igdb', { method: 'DELETE' });

export function searchIgdbGames(q: string, platform: string, signal?: AbortSignal) {
  const p = new URLSearchParams({ q });
  if (platform) p.set('platform', platform);
  return request<{ results: IgdbGameResult[] }>(`/api/igdb/games?${p}`, { signal });
}

/** The platform's own logo and its versions; a non-blank `q` searches IGDB platforms by name instead. */
export function searchIgdbLogos(platform: string, q: string, signal?: AbortSignal, model?: string | null) {
  const p = new URLSearchParams({ platform });
  if (q) p.set('q', q);
  if (model) p.set('model', model);
  return request<{ results: IgdbLogoResult[] }>(`/api/igdb/platform-logos?${p}`, { signal });
}

export const suggestGameCover = (id: number, signal?: AbortSignal) =>
  request<IgdbSuggestion<IgdbGameResult>>(`/api/games/${id}/igdb-suggestion`, { signal });
export const suggestConsoleLogo = (id: number, signal?: AbortSignal) =>
  request<IgdbSuggestion<IgdbLogoResult>>(`/api/consoles/${id}/igdb-suggestion`, { signal });

/** `onlyIfEmpty`: answer 409 instead of replacing an image that exists (the batch fill always sets it). */
export const pickGameCover = (id: number, imageId: string, onlyIfEmpty = false) =>
  request<Game>(`/api/games/${id}/igdb-cover`, { method: 'POST', body: JSON.stringify({ imageId, onlyIfEmpty }) });
export const pickConsoleLogo = (id: number, imageId: string, onlyIfEmpty = false) =>
  request<Console>(`/api/consoles/${id}/igdb-logo`, { method: 'POST', body: JSON.stringify({ imageId, onlyIfEmpty }) });
export function setConsolePhoto(id: number, file: File | null) {
  const url = `/api/consoles/${id}/photo`;
  if (!file) return request<Console>(url, { method: 'DELETE' });
  const body = new FormData();
  body.append('file', file);
  return request<Console>(url, { method: 'POST', body });
}

export const removeConsoleLogo = (id: number) => request<Console>(`/api/consoles/${id}/image`, { method: 'DELETE' });
