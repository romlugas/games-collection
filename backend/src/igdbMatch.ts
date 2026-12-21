/** Candidate lookup and the confidence rules of ADR-19. Reads from IGDB only; writes nothing. */
import { matchesIgdbVersion, type ConsoleModel } from './consoleModels.js';
import type { IgdbClient, IgdbGame, IgdbLogo } from './igdb.js';
import { igdbPlatformId } from './igdbPlatforms.js';
import { titleSimilarity } from './importMatch.js';

/** IGDB uses the shared text similarity directly, independently of photo ranking. */
export const CONFIDENT_THRESHOLD = 0.8;
export const SUGGESTION_LIMIT = 3;
export const MAX_QUERY_LENGTH = 100;

export interface Suggestion<T> {
  candidates: T[];
  confident: boolean;
}

/** With a mapped platform the filtered search runs first; when it finds nothing, an unfiltered one follows. */
export async function findGames(
  client: IgdbClient,
  query: string,
  platform: string | undefined,
): Promise<{ games: IgdbGame[]; filtered: boolean }> {
  const id = igdbPlatformId(platform);
  if (id !== undefined) {
    const games = await client.searchGames(query, id);
    if (games.length > 0) return { games, filtered: true };
  }
  return { games: await client.searchGames(query), filtered: false };
}

export async function suggestCover(
  client: IgdbClient,
  game: { title: string; platform: string },
): Promise<Suggestion<IgdbGame>> {
  const { games, filtered } = await findGames(client, game.title.slice(0, MAX_QUERY_LENGTH), game.platform);
  const id = igdbPlatformId(game.platform);
  // Stable sort: IGDB's relevance order breaks ties.
  const scored = games
    .map((g) => ({ g, score: titleSimilarity(game.title, g.title) }))
    .sort((a, b) => b.score - a.score);
  const matches = scored.filter((s) => s.score >= CONFIDENT_THRESHOLD && s.g.platformIds.includes(id ?? -1));
  const confident = filtered && matches.length === 1;
  const ordered = confident ? [matches[0], ...scored.filter((s) => s !== matches[0])] : scored;
  return { candidates: ordered.slice(0, SUGGESTION_LIMIT).map((s) => s.g), confident };
}

/** A non-blank `query` searches platforms by name; otherwise the mapped platform of the label is listed. */
export async function findLogos(
  client: IgdbClient,
  platform: string | undefined,
  query: string | undefined,
): Promise<IgdbLogo[]> {
  if (query) return client.searchPlatformLogos(query);
  const id = igdbPlatformId(platform);
  return id === undefined ? [] : client.platformLogos(id);
}

/** Logos that match the model's IGDB version first; the order of the others is kept. */
export function orderLogos<T extends { version: string | null }>(logos: T[], model: ConsoleModel | undefined): T[] {
  if (!model?.igdbVersion) return logos;
  return [...logos.filter((l) => matchesIgdbVersion(model, l.version)), ...logos.filter((l) => !matchesIgdbVersion(model, l.version))];
}

/**
 * ADR-19 and ADR-20. Without a model, confident only with the platform's own logo. With a model, confident
 * only when the logo of its IGDB version exists; otherwise the platform logo is offered, never confident.
 */
export async function suggestLogo(
  client: IgdbClient,
  platform: string,
  model?: ConsoleModel,
): Promise<Suggestion<IgdbLogo>> {
  const id = igdbPlatformId(platform);
  if (id !== undefined) {
    const logos = await client.platformLogos(id);
    if (logos.length > 0) {
      if (model) {
        const ordered = orderLogos(logos, model);
        const matched = matchesIgdbVersion(model, ordered[0].version);
        return { candidates: ordered.slice(0, SUGGESTION_LIMIT), confident: matched };
      }
      return { candidates: logos.slice(0, SUGGESTION_LIMIT), confident: logos[0].version === null };
    }
  }
  const logos = await client.searchPlatformLogos(platform.slice(0, MAX_QUERY_LENGTH));
  return { candidates: logos.slice(0, SUGGESTION_LIMIT), confident: false };
}
