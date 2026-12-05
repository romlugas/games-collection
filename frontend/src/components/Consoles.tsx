import { useRef } from 'react';
import { consoleName, consoleTotals, CONSOLE_SORTS, type ConsoleSort } from '../consoleModel';
import { Icon } from '../icons';
import { formatEur } from '../money';
import { useFlipList } from '../useMotion';
import type { Console } from '../types';
import { collectionHref, CondBadge, consoleHref, gamesLabel } from './ConsoleParts';
import { ConsoleMedia } from './ConsoleMedia';
import { ActionMenu, onLinkClick } from './ShelfParts';

export function DeltaText({ diff, pct }: { diff: number; pct?: number | null }) {
  const sign = diff < 0 ? '−' : diff > 0 ? '+' : '';
  return (
    <span className="delta">
      {diff !== 0 && <Icon name={diff < 0 ? 'arrow-down' : 'arrow-up'} className="icon-sm" />}
      {sign}
      {formatEur(Math.abs(diff))} vs paid{pct != null ? ` (${sign}${Math.abs(pct)}%)` : ''}
    </span>
  );
}

/** Totals of the owned consoles: count, paid, estimated value with the difference, games for them. */
export function ConsoleSummary({ owned }: { owned: Console[] }) {
  const t = consoleTotals(owned);
  return (
    <dl className="csum" aria-label="Console totals">
      <div><dt>Consoles</dt><dd>{t.count}</dd></div>
      <div><dt>Total paid</dt><dd>{t.paidCount ? formatEur(t.paid) : '—'}</dd></div>
      <div>
        <dt>Estimated value</dt>
        <dd>
          {t.valueCount ? formatEur(t.value) : '—'}{' '}
          {t.diff != null && <DeltaText diff={t.diff} />}
        </dd>
      </div>
      <div><dt>Games for them</dt><dd>{t.games}</dd></div>
    </dl>
  );
}

export function SortConsoles({ sort, onChange }: { sort: ConsoleSort; onChange: (s: ConsoleSort) => void }) {
  return (
    <label className="sort">
      <span className="desktop-only">Sort</span>
      <select className="select" aria-label="Sort consoles by" value={sort} onChange={(e) => onChange(e.target.value as ConsoleSort)}>
        {CONSOLE_SORTS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function ConsoleGrid({
  items,
  onOpen,
  onEdit,
  onToWishlist,
  onDelete,
  onShowGames,
}: {
  items: Console[];
  onOpen: (c: Console) => void;
  onEdit: (c: Console) => void;
  onToWishlist: (c: Console) => void;
  onDelete: (c: Console) => void;
  onShowGames: (platform: string) => void;
}) {
  const box = useRef<HTMLElement>(null);
  useFlipList(box, items.map((c) => c.id).join(','));
  return (
    <section className="cgrid" aria-label="Consoles" ref={box}>
      {items.map((c) => {
        const name = consoleName(c);
        return (
          <article className="ccard" key={c.id} data-flip={c.id}>
            <a
              className="card-link"
              href={consoleHref(c.id)}
              aria-label={`${name}, ${gamesLabel(c.gameCount)}`}
              onClick={(e) => onLinkClick(e, () => onOpen(c))}
            />
            <span className="lift-shadow" aria-hidden="true" />
            <div className="quick">
              <ActionMenu
                label={`Quick actions for ${name}`}
                menuLabel={`Actions for ${name}`}
                items={[
                  { label: 'Edit…', onClick: () => onEdit(c) },
                  { label: 'Move to wishlist', onClick: () => onToWishlist(c) },
                  { label: 'Delete…', onClick: () => onDelete(c) },
                ]}
              />
            </div>
            <ConsoleMedia console={c} />
            <div className="card-body">
              <h3 className="card-title">
                {c.platform}
                {c.edition && <span className="ced"> {c.edition}</span>}
              </h3>
              <div className="card-meta">
                <CondBadge condition={c.condition} />
                {c.purchaseDate && <span>{c.purchaseDate.slice(0, 4)}</span>}
                {c.purchaseDate && c.estimatedValue != null && <span className="sep" aria-hidden="true">·</span>}
                {c.estimatedValue != null && <span>Est. {formatEur(c.estimatedValue)}</span>}
              </div>
              {c.gameCount > 0 ? (
                <a
                  className="cgames"
                  href={collectionHref(c.platform)}
                  onClick={(e) => onLinkClick(e, () => onShowGames(c.platform))}
                >
                  <Icon name="library" className="icon-sm" />
                  {gamesLabel(c.gameCount)}
                  <span className="sr-only"> on {c.platform}, show in Collection</span>
                </a>
              ) : (
                <span className="cgames none">
                  <Icon name="library" className="icon-sm" />
                  No games yet
                </span>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
