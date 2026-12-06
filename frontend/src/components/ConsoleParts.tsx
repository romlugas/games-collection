import type { CSSProperties } from 'react';
import { consoleHue, tileLine } from '../consoleModel';
import { Icon } from '../icons';
import { CONDITION_LABELS, type Condition, type Console } from '../types';

/** Generated tile instead of a photo (ADR-16): platform label on a family colour band, model (else edition) under it. Decorative. */
export function ConsoleTile({ console: c, size }: { console: Pick<Console, 'platform' | 'edition'> & Partial<Pick<Console, 'modelLabel'>>; size?: 'lg' | 'sm' }) {
  return (
    <div className={`ctile${size ? ` ${size}` : ''}`} style={{ '--h': consoleHue(c.platform) } as CSSProperties} aria-hidden="true">
      <Icon name="console" className="ctile-ico" />
      <span className="ctile-name">{c.platform}</span>
      <span className="ctile-ed">{tileLine(c)}</span>
    </div>
  );
}

/** Condition: a dot plus the word, never colour alone. */
export function CondBadge({ condition }: { condition: Condition | null }) {
  if (!condition) return null;
  return <span className={`cond cond-${condition}`}>{CONDITION_LABELS[condition]}</span>;
}

export function consoleHref(id: number, path = ''): string {
  return `${path}?console=${id}`;
}

export function collectionHref(platform: string): string {
  return `/?platform=${encodeURIComponent(platform)}`;
}

export const gamesLabel = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;
