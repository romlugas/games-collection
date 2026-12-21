import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { applyPick, initialRow, rowMatch, rowTitle } from '../importModel';
import { describeProblem, diffGame, inCollection, platformLine } from '../rawgLinkModel';
import type { ImportCandidate, ImportMatch, RawgGamePreview } from '../types';
import { game } from './helpers';

const m = (rawgId: number, title: string): ImportMatch => ({ rawgId, title, releaseDate: '2012-08-28', coverUrl: `/c/${rawgId}.jpg`, platforms: ['PS3'] });
const cand = (over: Partial<ImportCandidate> = {}): ImportCandidate => ({ id: 1, detectedText: 'MADDENNE', confidence: 0.5, platformHint: 'PS3', preselected: false, matches: [m(1, 'Madden NFL 25'), m(2, 'Madden NFL 13')], ...over });
const preview = (over: Partial<RawgGamePreview> = {}): RawgGamePreview => ({ rawgId: 9, title: 'Persona 5 Royal', releaseDate: '2019-10-31', genres: ['RPG'], description: 'New', coverUrl: 'https://media.rawg.io/x.jpg', ...over });

describe('applyPick (photo import)', () => {
  it('puts the pick first, keeps earlier matches, ticks the row and tags it', () => {
    const row = { ...initialRow(cand(), []), progress: 'playing' as const };
    const next = applyPick(row, m(3, 'Madden NFL 12'));
    expect(next.matches.map((x) => x.rawgId)).toEqual([3, 1, 2]);
    expect(rowTitle(next)).toBe('Madden NFL 12');
    expect(rowMatch(next)?.coverUrl).toBe('/c/3.jpg');
    expect(next.checked).toBe(true);
    expect(next.unsure).toBe(false);
    expect(next.picked).toBe(true);
    expect(next.platform).toBe('PS3');
    expect(next.progress).toBe('playing');
  });
  it('works on a "No match" row and does not duplicate a match that is already listed', () => {
    const none = initialRow(cand({ matches: [] }), []);
    expect(none.matches).toHaveLength(0);
    const a = applyPick(none, m(5, 'FIFA 14'));
    expect(a.matches.map((x) => x.rawgId)).toEqual([5]);
    expect(a.pick).toBe(0);
    const b = applyPick(initialRow(cand(), []), m(2, 'Madden NFL 13'));
    expect(b.matches.map((x) => x.rawgId)).toEqual([2, 1]);
  });
});

describe('diffGame', () => {
  it('replaces everything from RAWG on a linked game', () => {
    const g = game({ title: 'Persona 5', rawgId: 3, coverUrl: '/covers/1.jpg', coverSource: 'rawg', releaseDate: '2016-09-15', genres: ['RPG'], description: 'Old' });
    expect(diffGame(g, preview(), false)).toEqual({ title: 'replaced', cover: 'replaced', releaseDate: 'replaced', genres: 'same', description: 'replaced' });
  });
  it('keeps an uploaded cover and adds to empty fields', () => {
    const g = game({ title: 'Zelda', coverUrl: '/covers/1.jpg', coverSource: 'upload' });
    const d = diffGame(g, preview({ title: 'Zelda' }), false);
    expect(d.cover).toBe('kept');
    expect(d.title).toBe('same');
    expect(d.releaseDate).toBe('added');
    expect(d.genres).toBe('added');
    expect(d.description).toBe('added');
  });
  it('keepTitle keeps the title; a RAWG game without data clears the old values', () => {
    const g = game({ title: 'Mine', coverUrl: '/c.jpg', coverSource: 'rawg', releaseDate: '2000-01-01', genres: ['A'], description: 'x' });
    const d = diffGame(g, preview({ releaseDate: null, genres: [], description: null, coverUrl: null }), true);
    expect(d).toEqual({ title: 'kept', cover: 'cleared', releaseDate: 'cleared', genres: 'cleared', description: 'cleared' });
  });
});

describe('inCollection', () => {
  it('finds another game with the same RAWG id, never the game itself', () => {
    const games = [game({ id: 1, rawgId: 7, platform: 'Wii U' }), game({ id: 2, rawgId: 8 })];
    expect(inCollection(games, 7, 2)?.platform).toBe('Wii U');
    expect(inCollection(games, 7, 1)).toBeNull();
    expect(inCollection(games, 99)).toBeNull();
  });
});

describe('platformLine and describeProblem', () => {
  it('shortens names and shows at most four', () => {
    expect(platformLine(['PlayStation 4', 'PlayStation 3', 'Xbox One', 'Xbox 360', 'PC'])).toBe('PS4, PS3, Xbox One, Xbox 360 +1');
    expect(platformLine([])).toBe('');
  });
  it('maps statuses to messages', () => {
    expect(describeProblem(new ApiError('x', 429, 5))?.kind).toBe('busy');
    expect(describeProblem(new ApiError('x', 504))?.kind).toBe('down');
    expect(describeProblem(new ApiError('x', 0))?.kind).toBe('down');
    expect(describeProblem(new ApiError('x', 503))?.kind).toBe('off');
    expect(describeProblem(new ApiError('x', 401))).toBeNull();
  });
});
