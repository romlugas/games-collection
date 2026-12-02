// Shared text helpers for RAWG data (moved out of GameDetail so the RAWG link dialog can use them).

export function plainText(s: string): string {
  // RAWG descriptions can contain HTML; render as text only (never as markup).
  if (!/[<&]/.test(s)) return s;
  const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/p>/gi, '\n'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export function formatDate(iso: string | null | undefined, withDay = true): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', ...(withDay ? { day: 'numeric' } : {}) });
}
