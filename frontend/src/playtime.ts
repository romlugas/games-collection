// Match the inclusive/exclusive boundaries of /api/virtual/stats.
export const playtimeLabels = {
  zero: 'Never played',
  under1: 'Under 1 h',
  from1: '1 to under 10 h',
  from10: '10 to under 50 h',
  from50: '50 to 100 h',
  over100: 'Over 100 h',
  unknown: 'Unknown',
} as const;

export type PlaytimeBucket = keyof typeof playtimeLabels;

export function isBucket(value: string | null): value is PlaytimeBucket {
  return value != null && Object.prototype.hasOwnProperty.call(playtimeLabels, value);
}

export function playtimeBucket(minutes: number | null | undefined): PlaytimeBucket {
  if (minutes == null) return 'unknown';
  if (minutes === 0) return 'zero';
  if (minutes < 60) return 'under1';
  if (minutes < 600) return 'from1';
  if (minutes < 3000) return 'from10';
  return minutes <= 6000 ? 'from50' : 'over100';
}
