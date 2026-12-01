// ADR-16: one app-wide currency (EUR). Amounts are integer euro cents everywhere except in form inputs.
const eur = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });

/** The single EUR formatter. 44900 -> "€449.00" (locale decides the exact shape). */
export function formatEur(cents: number): string {
  return eur.format(cents / 100);
}

/** Cents as the text of an input: 44900 -> "449", 44999 -> "449.99". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return '';
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, '0')}`;
}

export const MAX_CENTS = 100_000_000;

/**
 * Input text to cents. Accepts "449", "449.99" and "449,99". Empty = null (no value).
 * Returns NaN for anything else (negative, text, more than two decimals, over the API limit).
 */
export function parseEuros(text: string): number | null {
  const s = text.trim().replace(/\s/g, '');
  if (s === '') return null;
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return NaN;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  return cents > MAX_CENTS ? NaN : cents;
}
