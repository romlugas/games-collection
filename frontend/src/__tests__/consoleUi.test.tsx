import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConsoleDetail, SerialNumber } from '../components/ConsoleDetail';
import { ConsoleDialog } from '../components/ConsoleDialog';
import { ConsoleGrid } from '../components/Consoles';
import { WishlistTabs } from '../components/Wishlist';
import { hashForTab, tabFromHash } from '../wishlistModel';
import { consoleFx as c } from './helpers';

const noop = () => {};

describe('serial number is hidden by default (board decision, ADR-16)', () => {
  it('shows a Show button and no number and no Copy before it is pressed', () => {
    const html = renderToStaticMarkup(<SerialNumber serial="S01-F4321 9874B" />);
    expect(html).not.toContain('S01-F4321');
    expect(html).toContain('Show');
    expect(html).not.toContain('Copy');
    expect(html).toContain('aria-pressed="false"');
  });

  it('keeps the serial out of the whole console sheet until it is shown', () => {
    const html = renderToStaticMarkup(
      <ConsoleDetail
        console={c({ serialNumber: 'S01-F4321 9874B', edition: 'Slim', gameCount: 0 })}
        loaded error={null} games={[]} backLabel="Back to consoles"
        onClose={noop} onEdit={noop} onDelete={noop} onPatch={async () => {}} onOpenGame={noop} onShowGames={noop} onAddGame={noop} onRetry={noop}
      />,
    );
    expect(html).not.toContain('S01-F4321');
    expect(html).not.toContain('Copy serial number');
    expect(html).toContain('Serial number');
  });

  it('never prints the serial on a card', () => {
    const html = renderToStaticMarkup(
      <ConsoleGrid items={[c({ serialNumber: 'SECRET-123' })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} />,
    );
    expect(html).not.toContain('SECRET-123');
  });
});

describe('console cards', () => {
  it('links the game count to the Collection filtered on the platform', () => {
    const html = renderToStaticMarkup(
      <ConsoleGrid items={[c({ platform: 'Game Boy', gameCount: 4 })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} />,
    );
    expect(html).toContain('href="/?platform=Game%20Boy"');
    expect(html).toContain('4 games');
  });
  it('says so when a console has no games', () => {
    const html = renderToStaticMarkup(
      <ConsoleGrid items={[c({ gameCount: 0 })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} />,
    );
    expect(html).toContain('No games yet');
  });
});

describe('Wishlist Games | Consoles switch', () => {
  it('is a tablist whose tab names carry the counts, with the selected one marked', () => {
    const html = renderToStaticMarkup(<WishlistTabs tab="consoles" games={22} consoles={2} onChange={noop} />);
    expect(html).toContain('role="tablist"');
    expect(html).toMatch(/id="wl-tab-consoles"[^>]*aria-selected="true"/);
    expect(html).toMatch(/id="wl-tab-games"[^>]*aria-selected="false"/);
    expect(html).toContain(', 2');
    expect(html).toContain(', 22');
  });
  it('opens the Consoles tab from #consoles and nothing else', () => {
    expect(tabFromHash('#consoles')).toBe('consoles');
    expect(tabFromHash('')).toBe('games');
    expect(tabFromHash('#other')).toBe('games');
    expect(hashForTab('consoles')).toBe('#consoles');
    expect(hashForTab('games')).toBe('');
  });
});

describe('console dialog', () => {
  const dialog = (props: Partial<Parameters<typeof ConsoleDialog>[0]> = {}) =>
    renderToStaticMarkup(<ConsoleDialog countGames={(p) => (p === 'PS5' ? 31 : 0)} onClose={noop} onSaved={noop} {...props} />);

  it('lists the Home and Handheld groups only', () => {
    const html = dialog();
    expect(html).toContain('label="Home consoles"');
    expect(html).toContain('label="Handheld consoles"');
    expect(html).not.toContain('label="PC"');
    expect(html).not.toContain('Steam');
  });
  it('says how many games will show on the console', () => {
    expect(dialog({ platform: 'PS5' })).toMatch(/31 PS5 games<\/b> in your collection will show on this console/);
  });
  it('keeps a stored platform outside the list as "(current)"', () => {
    expect(dialog({ console: c({ platform: 'Dreamcast' }) })).toContain('Dreamcast (current)');
  });
  it('shows only the short form for a wished console', () => {
    const html = dialog({ status: 'wishlist' });
    expect(html).toContain('Add a console to the wishlist');
    expect(html).toContain('Expected price');
    expect(html).not.toContain('Accessories you own');
    expect(html).not.toContain('Serial number');
  });
  it('shows purchase fields and the accessories editor for an owned console, with a stepper per accessory', () => {
    const html = dialog({ console: c({ accessories: [{ name: 'Controller', quantity: 2 }], serialNumber: 'X1' }) });
    expect(html).toContain('Accessories you own');
    expect(html).toContain('aria-label="Quantity of Controller"');
    expect(html).toContain('Price paid');
  });
});
