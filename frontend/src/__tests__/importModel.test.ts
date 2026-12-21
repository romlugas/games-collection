import { describe, expect, it } from 'vitest';
import {
  applyPlatformToAll,
  checkPhoto,
  clock,
  firstInvalid,
  initialRow,
  initialRows,
  isDuplicate,
  MAX_PHOTO_BYTES,
  platformFromHint,
  rowProblems,
  setAllChecked,
  summarise,
  toGameInput,
  TYPED,
} from '../importModel';
import type { ImportCandidate } from '../types';

const match = (rawgId: number, title = `Game ${rawgId}`) => ({ rawgId, title, releaseDate: null, coverUrl: null, platforms: [] });
const cand = (over: Partial<ImportCandidate> = {}): ImportCandidate => ({
  id: 1,
  detectedText: 'BLOODBORNE',
  confidence: 0.9,
  platformHint: 'PS4',
  preselected: true,
  matches: [match(10, 'Bloodborne'), match(11)],
  ...over,
});

describe('checkPhoto', () => {
  it('accepts JPEG, PNG, WebP and an unknown type', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', '']) expect(checkPhoto({ size: 1000, type }).ok).toBe(true);
  });
  it('rejects over 15 MiB, with the size in the message', () => {
    const r = checkPhoto({ size: MAX_PHOTO_BYTES + 1, type: 'image/jpeg' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('size');
    expect(checkPhoto({ size: MAX_PHOTO_BYTES, type: 'image/jpeg' }).ok).toBe(true);
  });
  it('rejects other types', () => {
    const r = checkPhoto({ size: 10, type: 'image/gif' });
    expect(!r.ok && r.kind).toBe('type');
  });
});

describe('platformFromHint', () => {
  it('keeps a listed platform', () => expect(platformFromHint('PS4')).toBe('PS4'));
  it('maps a RAWG name through platformNames', () => expect(platformFromHint('PlayStation 5')).toBe('PS5'));
  it('maps a Sega name read on the spine', () => expect(platformFromHint('Genesis')).toBe('Mega Drive'));
  it('ignores case and spaces', () => expect(platformFromHint(' switch ')).toBe('Switch'));
  it('returns empty for null or an unlisted platform', () => {
    expect(platformFromHint(null)).toBe('');
    expect(platformFromHint('Atari 2600')).toBe('');
  });
});

describe('initialRow', () => {
  it('ticks a preselected row and fills the platform from the hint', () => {
    const r = initialRow(cand(), []);
    expect(r.checked).toBe(true);
    expect(r.platform).toBe('PS4');
    expect(r.fromHint).toBe(true);
    expect(r.pick).toBe(0);
    expect(r.status).toBe('owned');
    expect(r.unsure).toBe(false);
  });
  it('only submits progress for owned games', () => {
    const row = { ...initialRow(cand(), []), progress: 'on-hold' as const };
    expect(toGameInput(row)).toMatchObject({ status: 'owned', progress: 'on-hold' });
    expect(toGameInput({ ...row, status: 'wishlist' })).not.toHaveProperty('progress');
  });
  it('leaves an unsure match unticked and tags it', () => {
    const r = initialRow(cand({ preselected: false }), []);
    expect(r.checked).toBe(false);
    expect(r.unsure).toBe(true);
  });
  it('a row without matches asks for a typed title, never ticked, not tagged unsure', () => {
    const r = initialRow(cand({ matches: [], preselected: true }), []);
    expect(r.pick).toBe(TYPED);
    expect(r.checked).toBe(false);
    expect(r.unsure).toBe(false);
  });
  it('keeps an offline catalogue correction editable with the original reading and no automatic selection', () => {
    const row = initialRow(cand({
      matches: [], detectedText: 'Rayman Origins', originalText: 'RAYMAN ORICINS', preselected: false,
    }), []);
    expect(row).toMatchObject({
      pick: TYPED, typedTitle: 'Rayman Origins', originalText: 'RAYMAN ORICINS', checked: false,
    });
    expect(toGameInput(row)).toEqual({ title: 'Rayman Origins', platform: 'PS4', status: 'owned' });
  });
  it('starts unticked when the game is already in the collection on that platform', () => {
    const r = initialRow(cand(), [{ rawgId: 10, platform: 'PS4' }]);
    expect(r.checked).toBe(false);
    expect(isDuplicate(r, [{ rawgId: 10, platform: 'PS4' }])).toBe(true);
  });
  it('keeps a row ticked when only another platform is owned', () => {
    expect(initialRow(cand(), [{ rawgId: 10, platform: 'PS5' }]).checked).toBe(true);
  });
  it('has no platform when the hint is not on the list', () => {
    const r = initialRow(cand({ platformHint: 'Atari' }), []);
    expect(r.platform).toBe('');
    expect(r.fromHint).toBe(false);
  });
  it('caps the rows at 120', () => {
    const many = Array.from({ length: 135 }, (_, i) => cand({ id: i + 1 }));
    expect(initialRows(many, [])).toHaveLength(120);
  });
});

describe('isDuplicate', () => {
  const row = initialRow(cand(), []);
  it('needs the same rawgId and platform', () => {
    expect(isDuplicate(row, [{ rawgId: 10, platform: 'PS4' }])).toBe(true);
    expect(isDuplicate(row, [{ rawgId: 11, platform: 'PS4' }])).toBe(false);
    expect(isDuplicate(row, [{ rawgId: 10, platform: 'PS3' }])).toBe(false);
  });
  it('re-evaluates after the user changes the platform or the title', () => {
    const games = [{ rawgId: 10, platform: 'PS4' }];
    expect(isDuplicate({ ...row, platform: 'PS5' }, games)).toBe(false);
    expect(isDuplicate({ ...row, pick: 1 }, games)).toBe(false);
    expect(isDuplicate({ ...row, pick: TYPED, typedTitle: 'Bloodborne' }, games)).toBe(false);
  });
  it('ignores a row without a platform', () => {
    expect(isDuplicate({ ...row, platform: '' }, [{ rawgId: 10, platform: '' }])).toBe(false);
  });
});

describe('select and platform for all', () => {
  const rows = [initialRow(cand(), []), initialRow(cand({ id: 2, preselected: false, platformHint: null }), [])];
  it('selects all and none', () => {
    expect(setAllChecked(rows, true).every((r) => r.checked)).toBe(true);
    expect(setAllChecked(rows, false).some((r) => r.checked)).toBe(false);
  });
  it('apply to all overwrites every row, ticked or not', () => {
    const out = applyPlatformToAll(rows, 'PS3');
    expect(out.map((r) => r.platform)).toEqual(['PS3', 'PS3']);
    expect(out[0].fromHint).toBe(false);
  });
  it('apply with nothing chosen changes nothing', () => {
    expect(applyPlatformToAll(rows, '')).toBe(rows);
  });
  it('per-row changes after apply are kept', () => {
    const out = applyPlatformToAll(rows, 'PS3').map((r, i) => (i === 0 ? { ...r, platform: 'Switch' } : r));
    expect(out.map((r) => r.platform)).toEqual(['Switch', 'PS3']);
  });
});

describe('validation and payload', () => {
  it('a ticked row needs a title and a platform', () => {
    const typed = { ...initialRow(cand({ matches: [], platformHint: null }), []), checked: true };
    expect(rowProblems(typed)).toEqual(['title', 'platform']);
    expect(firstInvalid([initialRow(cand(), []), typed])).toBe(typed);
  });
  it('an unticked invalid row does not block', () => {
    const typed = initialRow(cand({ matches: [], platformHint: null }), []);
    expect(firstInvalid([typed])).toBeNull();
  });
  it('sends rawgId only when a match is chosen', () => {
    const r = initialRow(cand(), []);
    expect(toGameInput(r)).toEqual({ title: 'Bloodborne', platform: 'PS4', status: 'owned', rawgId: 10 });
    expect(toGameInput({ ...r, pick: TYPED, typedTitle: '  My title ' })).toEqual({ title: 'My title', platform: 'PS4', status: 'owned' });
  });
});

describe('summary and clock', () => {
  it('counts', () => expect(summarise(['added', 'added', 'failed', 'stopped'])).toEqual({ added: 2, failed: 1, stopped: 1 }));
  it('formats m:ss', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(38)).toBe('0:38');
    expect(clock(84)).toBe('1:24');
  });
});
