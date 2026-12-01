import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DisplayGroups, DisplayPopover } from '../components/DisplaySettings';

const noop = () => {};
const props = { theme: 'dark' as const, onTheme: noop, motion: 'reduced' as const, onMotion: noop };

describe('Display settings (ROM-81)', () => {
  it('renders Theme and Animations as native radio groups in a fieldset with a legend', () => {
    const html = renderToStaticMarkup(<DisplayGroups {...props} prefix="t" />);
    expect(html.match(/<fieldset/g)).toHaveLength(2);
    expect(html).toContain('<legend>Theme</legend>');
    expect(html).toContain('<legend>Animations</legend>');
    expect(html.match(/type="radio"/g)).toHaveLength(6);
    for (const l of ['System', 'Light', 'Dark', 'Full', 'Reduced', 'Off']) expect(html).toContain(`>${l}</label>`);
  });

  it('checks the current values and describes each group', () => {
    const html = renderToStaticMarkup(<DisplayGroups {...props} prefix="t" />);
    expect(html).toMatch(/id="t-theme-dark"[^>]*checked/);
    expect(html).toMatch(/id="t-motion-reduced"[^>]*checked/);
    expect(html).toContain('Fades only. Nothing slides, scales or moves.');
    expect(html).toContain('aria-describedby');
  });

  it('the desktop button is a closed disclosure named "Display settings"', () => {
    const html = renderToStaticMarkup(<DisplayPopover {...props} />);
    expect(html).toContain('aria-label="Display settings"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('type="radio"');
  });
});
