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
      <ConsoleGrid items={[c({ serialNumber: 'SECRET-123' })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} onAddAnother={noop} grouped={false} />,
    );
    expect(html).not.toContain('SECRET-123');
  });
});

describe('console cards', () => {
  it('links the game count to the Collection filtered on the platform', () => {
    const html = renderToStaticMarkup(
      <ConsoleGrid items={[c({ platform: 'Game Boy', gameCount: 4 })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} onAddAnother={noop} grouped={false} />,
    );
    expect(html).toContain('href="/?platform=Game%20Boy"');
    expect(html).toContain('4 games');
  });
  it('says so when a console has no games', () => {
    const html = renderToStaticMarkup(
      <ConsoleGrid items={[c({ gameCount: 0 })]} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} onAddAnother={noop} grouped={false} />,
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

describe('grouped grid (ADR-20)', () => {
  const ps3 = [
    c({ id: 1, platform: 'PS3', model: 'ps3-original', modelLabel: 'Original (Fat)', edition: '60 GB', gameCount: 41 }),
    c({ id: 2, platform: 'PS3', model: 'ps3-slim', modelLabel: 'Slim', edition: '120 GB', gameCount: 41 }),
    c({ id: 3, platform: 'PS3', model: 'ps3-super-slim', modelLabel: 'Super Slim', gameCount: 41 }),
    c({ id: 4, platform: 'Switch', gameCount: 0 }),
  ];
  const grid = (grouped: boolean) =>
    renderToStaticMarkup(<ConsoleGrid items={ps3} onOpen={noop} onEdit={noop} onToWishlist={noop} onDelete={noop} onShowGames={noop} onAddAnother={noop} grouped={grouped} />);

  it('has one header per platform with the units and the games counted once', () => {
    const html = grid(true);
    expect(html.match(/class="ghead"/g)).toHaveLength(2);
    expect(html).toContain('3 consoles');
    expect(html).toContain('1 console');
    expect(html.match(/41 games/g)).toHaveLength(2); // the link text and its accessible name; never once per card
    expect(html).not.toContain('class="cgames"');
    expect(html).toContain('No games yet');
  });

  it('shows the model and edition under the platform on each card', () => {
    const html = grid(true);
    expect(html).toContain('Original (Fat) · 60 GB');
    expect(html).toContain('Slim · 120 GB');
    expect(html).toContain('aria-label="PS3 Slim · 120 GB"');
  });

  it('stays one flat grid with a games link on each card for the other sorts', () => {
    const html = grid(false);
    expect(html).not.toContain('class="ghead"');
    expect(html.match(/class="cgames"/g)).toHaveLength(3);
  });

  it('offers "Add another <platform>" in the card menu', () => {
    expect(grid(true)).toContain('Quick actions for PS3 Slim · 120 GB');
  });
});

describe('Add another and the model picker', () => {
  const catalogue = [{ platform: 'PS3', models: [
    { key: 'ps3-slim', label: 'Slim', codes: 'CECH-2000', year: 2009, hidden: false },
    { key: 'ps3-super-slim', label: 'Super Slim', codes: null, year: 2012, hidden: false },
  ] }];
  const source = c({ id: 7, platform: 'PS3', model: 'ps3-slim', modelLabel: 'Slim', edition: '120 GB', serialNumber: 'SECRET-SN', purchaseDate: '2021-02-20', purchasePrice: 11000, estimatedValue: 13000, notes: 'private note', imageUrl: '/covers/console-7.png' });
  const dialog = (props: Parameters<typeof ConsoleDialog>[0]) => renderToStaticMarkup(<ConsoleDialog {...props} />);

  it('prefills from the unit but not the serial number, purchase date, price or notes', () => {
    const html = dialog({ another: source, catalogue, countGames: () => 0, onClose: noop, onSaved: noop });
    expect(html).toContain('Add another PS3');
    expect(html).toContain('Copied from your PS3 Slim · 120 GB');
    expect(html).toContain('value="120 GB"');
    expect(html).toMatch(/id="cf-value"[^>]*value="130"/);
    expect(html).toMatch(/id="cf-price"[^>]*value=""/);
    for (const secret of ['SECRET-SN', '2021-02-20', 'private note']) expect(html).not.toContain(secret);
  });

  it('shows the model picker between the platform and the edition, with the stored model chosen', () => {
    const html = dialog({ console: source, catalogue, countGames: () => 0, onClose: noop, onSaved: noop });
    expect(html.indexOf('id="cf-platform"')).toBeLessThan(html.indexOf('id="cf-model"'));
    expect(html.indexOf('id="cf-model"')).toBeLessThan(html.indexOf('id="cf-edition"'));
    expect(html).toContain('Edition / colour');
    expect(html).toContain('CECH-2000');
    expect(html).toContain('Other / not listed');
    expect(html).toMatch(/role="option"[^>]*aria-selected="true"/);
  });

  it('preselects the only model of a platform and says when the list is unavailable', () => {
    const one = [{ platform: 'Game Boy Color', models: [{ key: 'gbc-original', label: 'Game Boy Color', codes: 'CGB-001', year: 1998, hidden: false, editions: ['Berry', 'Grape'] }] }];
    const html = dialog({ platform: 'Game Boy Color', catalogue: one, countGames: () => 0, onClose: noop, onSaved: noop });
    expect(html).toContain('CGB-001');
    expect(html).toContain('Berry');
    expect(dialog({ platform: 'PS3', catalogue: null, countGames: () => 0, onClose: noop, onSaved: noop })).toContain('model list isn’t available');
  });
});
