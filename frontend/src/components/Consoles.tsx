import { useRef, type CSSProperties } from 'react';
import { consoleHue, consoleName, consoleSubtitle, consoleTotals, CONSOLE_SORTS, groupByPlatform, type ConsoleSort } from '../consoleModel';
import { Icon } from '../icons';
import { formatEur } from '../money';
import { useFlipList } from '../useMotion';
import type { Console } from '../types';
import { collectionHref, consoleHref, gamesLabel } from './ConsoleParts';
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
  const paired = owned.filter(c => c.purchasePrice != null && c.estimatedValue != null).length;
  return (
    <dl className="csum" aria-label="Console totals">
      <div><dt>Consoles</dt><dd>{t.count}</dd></div>
      <div><dt>Platforms</dt><dd>{t.platforms}</dd></div>
      <div><dt>Games for them</dt><dd>{t.games}</dd></div>
      <div><dt>Total paid</dt><dd>{t.paidCount ? formatEur(t.paid) : '—'}</dd></div>
      <div>
        <dt>Estimated value</dt>
        <dd>
          {t.valueCount ? formatEur(t.value) : '—'}{' '}
          {t.diff != null && <small><DeltaText diff={t.diff} /> · {paired} {paired === 1 ? 'unit' : 'units'}</small>}
        </dd>
      </div>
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

interface GridHandlers {
  onOpen: (c: Console) => void;
  onEdit: (c: Console) => void;
  onToWishlist: (c: Console) => void;
  onDelete: (c: Console) => void;
  onShowGames: (platform: string) => void;
  onAddAnother: (c: Console) => void;
}

/**
 * The owned consoles (ADR-20). With the Platform sort (`grouped`) the list must already be in Platform order:
 * one header per platform ("PS3 · 3 consoles · 41 games") and a grid of its units. Other sorts stay one flat grid
 * where each card keeps its own games link. A platform's games are counted once, in its header.
 */
export function ConsoleGrid({ items, grouped, ...handlers }: { items: Console[]; grouped: boolean } & GridHandlers) {
  const box = useRef<HTMLElement>(null);
  useFlipList(box, items.map((c) => c.id).join(','));
  if (!grouped) {
    return (
      <section className="cgrid" aria-label="Consoles" ref={box}>
        {items.map((c) => (
          <ConsoleCard key={c.id} c={c} showGames {...handlers} />
        ))}
      </section>
    );
  }
  return <GroupedGrid items={items} {...handlers} />;
}

function GroupedGrid({ items, ...handlers }: { items: Console[] } & GridHandlers) {
  const groups = groupByPlatform(items);
  return (
    <div className="cgroups">
      {groups.map((g) => (
        <GroupSection key={g.platform} platform={g.platform} units={g.units} games={g.games} {...handlers} />
      ))}
    </div>
  );
}

function GroupSection({ platform, units, games, ...handlers }: { platform: string; units: Console[]; games: number } & GridHandlers) {
  const box = useRef<HTMLElement>(null);
  useFlipList(box, units.map((c) => c.id).join(','));
  const n = units.length;
  return (
    <section className="cgroup" aria-label={platform} ref={box}>
      <h2 className="ghead" style={{ '--h': consoleHue(platform) } as CSSProperties}>
        <span className="fam" aria-hidden="true" />
        {platform}
        <span className="gmeta">
          <span aria-hidden="true">·</span> {n} {n === 1 ? 'console' : 'consoles'} <span aria-hidden="true">·</span>{' '}
          {games > 0 ? (
            <a
              href={collectionHref(platform)}
              aria-label={`${gamesLabel(games)} on ${platform} in your collection`}
              onClick={(e) => onLinkClick(e, () => handlers.onShowGames(platform))}
            >
              {gamesLabel(games)}
            </a>
          ) : (
            <span className="none">No games yet</span>
          )}
        </span>
      </h2>
      <div className="cgrid">
        {units.map((c) => (
          <ConsoleCard key={c.id} c={c} showGames={false} {...handlers} />
        ))}
      </div>
    </section>
  );
}

function ConsoleCard({ c, showGames, onOpen, onEdit, onToWishlist, onDelete, onShowGames, onAddAnother }: { c: Console; showGames: boolean } & GridHandlers) {
  const name = consoleName(c);
  const sub = consoleSubtitle(c);
  return (
    <article className="ccard" data-flip={c.id}>
      <a
        className="card-link"
        href={consoleHref(c.id)}
        aria-label={showGames ? `${name}, ${gamesLabel(c.gameCount)}` : name}
        onClick={(e) => onLinkClick(e, () => onOpen(c))}
      />
      <div className="quick">
        <ActionMenu
          label={`Quick actions for ${name}`}
          menuLabel={`Actions for ${name}`}
          items={[
            { label: 'Edit…', onClick: () => onEdit(c) },
            { label: `Add another ${c.platform}…`, onClick: () => onAddAnother(c) },
            { label: 'Move to wishlist', onClick: () => onToWishlist(c) },
            { label: 'Delete…', onClick: () => onDelete(c) },
          ]}
        />
      </div>
      <ConsoleMedia console={c} />
      <div className="card-body">
        <h3 className="card-title">{c.platform}</h3>
        {sub && <p className="csub" title={sub}>{sub}</p>}
        {(c.purchaseDate || c.estimatedValue != null) && (
          <div className="card-meta">
            {c.purchaseDate && <span>{c.purchaseDate.slice(0, 4)}</span>}
            {c.purchaseDate && c.estimatedValue != null && <span className="sep" aria-hidden="true">·</span>}
            {c.estimatedValue != null && <span>Est. {formatEur(c.estimatedValue)}</span>}
          </div>
        )}
        {showGames &&
          (c.gameCount > 0 ? (
            <a className="cgames" href={collectionHref(c.platform)} onClick={(e) => onLinkClick(e, () => onShowGames(c.platform))}>
              <Icon name="library" className="icon-sm" />
              {gamesLabel(c.gameCount)}
              <span className="sr-only"> on {c.platform}, show in Collection</span>
            </a>
          ) : (
            <span className="cgames none">
              <Icon name="library" className="icon-sm" />
              No games yet
            </span>
          ))}
      </div>
    </article>
  );
}
