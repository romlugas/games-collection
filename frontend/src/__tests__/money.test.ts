import { describe, expect, it } from 'vitest';
import { centsToInput, formatEur, MAX_CENTS, parseEuros } from '../money';

describe('parseEuros', () => {
  it('reads whole euros, dot and comma decimals', () => {
    expect(parseEuros('449')).toBe(44900);
    expect(parseEuros('449.99')).toBe(44999);
    expect(parseEuros('449,99')).toBe(44999);
    expect(parseEuros(' 449,5 ')).toBe(44950);
    expect(parseEuros('0')).toBe(0);
  });
  it('empty means no value', () => {
    expect(parseEuros('')).toBeNull();
    expect(parseEuros('   ')).toBeNull();
  });
  it('rejects anything else, including over the API limit', () => {
    for (const bad of ['abc', '-5', '1.234', '12,', '1e3', '€5']) expect(parseEuros(bad)).toBeNaN();
    expect(parseEuros(String(MAX_CENTS / 100))).toBe(MAX_CENTS);
    expect(parseEuros(String(MAX_CENTS / 100 + 1))).toBeNaN();
  });
  it('round-trips through centsToInput', () => {
    for (const c of [0, 5, 100, 44900, 44999, 44950]) expect(parseEuros(centsToInput(c))).toBe(c);
    expect(centsToInput(null)).toBe('');
  });
});

describe('formatEur', () => {
  it('formats cents as euros through the one EUR formatter', () => {
    const out = formatEur(44999).replace(/\s/g, ' ');
    expect(out).toContain('449');
    expect(out).toMatch(/€/);
    expect(formatEur(0)).toMatch(/0/);
  });
});
