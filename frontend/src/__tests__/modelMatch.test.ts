import { describe, expect, it } from 'vitest';
import { buildRows, filterRows, highlight, patchFor, pickModel, setKeepText, tickedRows, toggleRow } from '../modelMatch';
import type { ModelSuggestion } from '../types';
import { consoleFx as c } from './helpers';

const sure: ModelSuggestion = { consoleId: 1, current: { platform: 'PS3', edition: 'Slim 120GB' }, model: 'ps3-slim', candidates: ['ps3-slim'], editionAfter: '120GB', reason: 'alias' };
const only: ModelSuggestion = { consoleId: 2, current: { platform: 'Game Boy Color', edition: 'Atomic Purple' }, model: 'gbc-original', candidates: ['gbc-original'], editionAfter: 'Atomic Purple', reason: 'only-model' };
const amb: ModelSuggestion = { consoleId: 3, current: { platform: 'Game Boy Advance', edition: 'SP Platinum' }, model: null, candidates: ['gba-sp-ags-001', 'gba-sp-ags-101'], editionAfter: 'Platinum', reason: 'ambiguous' };
const consoles = [
  c({ id: 1, platform: 'PS3', edition: 'Slim 120GB' }),
  c({ id: 2, platform: 'Game Boy Color', edition: 'Atomic Purple' }),
  c({ id: 3, platform: 'Game Boy Advance', edition: 'SP Platinum' }),
];

describe('Match models rows', () => {
  it('ticks the sure rows and leaves the ambiguous one unticked', () => {
    const rows = buildRows([sure, only, amb], consoles);
    expect(rows.map((r) => [r.consoleId, r.ticked])).toEqual([[1, true], [2, true], [3, false]]);
    expect(tickedRows(rows).map((r) => r.consoleId)).toEqual([1, 2]);
  });

  it('skips consoles that are gone or already have a model', () => {
    const rows = buildRows([sure, amb], [c({ id: 1, platform: 'PS3', model: 'ps3-slim' })]);
    expect(rows).toEqual([]);
  });

  it('cannot tick an ambiguous row until a model is picked, and picking ticks it', () => {
    const [row] = buildRows([amb], consoles);
    expect(toggleRow(row, true).ticked).toBe(false);
    const picked = pickModel(row, 'gba-sp-ags-101');
    expect(picked).toMatchObject({ model: 'gba-sp-ags-101', ticked: true, picked: true });
    expect(toggleRow(picked, false).ticked).toBe(false);
  });

  it('writes the model and the cleaned edition, or only the model with "Keep my text as is"', () => {
    const [row] = buildRows([sure], consoles);
    expect(patchFor(row)).toEqual({ model: 'ps3-slim', edition: '120GB' });
    expect(patchFor(setKeepText(row, true))).toEqual({ model: 'ps3-slim' });
  });

  it('does not touch an edition that the match leaves unchanged', () => {
    const [row] = buildRows([only], consoles);
    expect(patchFor(row)).toEqual({ model: 'gbc-original' });
  });

  it('clears the edition when the whole text was the model', () => {
    const [row] = buildRows([{ ...sure, editionAfter: null }], consoles);
    expect(patchFor(row)).toEqual({ model: 'ps3-slim', edition: null });
  });

  it('filters sure rows and rows to check', () => {
    const rows = buildRows([sure, only, amb], consoles);
    expect(filterRows(rows, 'sure')).toHaveLength(2);
    expect(filterRows(rows, 'check').map((r) => r.consoleId)).toEqual([3]);
    expect(filterRows(rows, 'all')).toHaveLength(3);
  });
});

describe('highlight', () => {
  it('flags the words the match removed', () => {
    expect(highlight('Slim 120GB', '120GB')).toEqual([{ text: 'Slim', hit: true }, { text: ' 120GB', hit: false }]);
    expect(highlight('OLED · White', 'White')).toEqual([{ text: 'OLED', hit: true }, { text: ' · White', hit: false }]);
  });
  it('flags every word of a multi-word alias as one piece', () => {
    expect(highlight('Super Slim 500GB', '500GB')[0]).toEqual({ text: 'Super Slim', hit: true });
  });
  it('flags nothing when the edition is unchanged', () => {
    expect(highlight('Atomic Purple', 'Atomic Purple').some((p) => p.hit)).toBe(false);
  });
  it('flags everything when nothing is left', () => {
    expect(highlight('Slim', null)).toEqual([{ text: 'Slim', hit: true }]);
  });
});
