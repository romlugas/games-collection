import type { Filters, Game, GameInput, GameList, Health, MetadataResult } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json', ...init?.headers } : init?.headers,
    });
  } catch {
    throw new ApiError('Cannot reach the server', 0);
  }
  if (res.status === 204) return undefined as T;
  let body: unknown = null;
  const text = await res.text();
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
    throw new ApiError(msg, res.status);
  }
  return body as T;
}

export function listGames(f: Filters, signal?: AbortSignal): Promise<GameList> {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.platform) p.set('platform', f.platform);
  if (f.status.length) p.set('status', f.status.join(','));
  if (f.genre.length) p.set('genre', f.genre.join(','));
  if (f.minRating != null) p.set('minRating', String(f.minRating));
  p.set('sort', f.sort);
  p.set('order', f.order);
  return request<GameList>(`/api/games?${p}`, { signal });
}

export const getHealth = () => request<Health>('/api/health');
export const getPlatforms = () => request<string[]>('/api/platforms');
export const getGame = (id: number) => request<Game>(`/api/games/${id}`);

export const createGame = (input: GameInput) =>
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

export const refreshMetadata = (id: number) =>
  request<Game>(`/api/games/${id}/refresh-metadata`, { method: 'POST' });

export const searchMetadata = (q: string, signal?: AbortSignal) =>
  request<{ results: MetadataResult[] }>(`/api/metadata/search?q=${encodeURIComponent(q)}`, { signal });
