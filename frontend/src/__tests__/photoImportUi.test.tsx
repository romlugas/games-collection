import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Shell } from '../components/Shell';
import { PhotoImport } from '../components/PhotoImport';

const noop = () => {};
const shell = (onAddPhoto?: () => void) =>
  renderToStaticMarkup(
    <Shell path="/" q="" onSearch={noop} onNavigate={noop} theme="system" onTheme={noop} motion="full" onMotion={noop} onAdd={noop} onAddPhoto={onAddPhoto}>
      <p>x</p>
    </Shell>,
  );

describe('Add from photo entry (ADR-15)', () => {
  it('is not rendered at all when the feature is off', () => {
    const html = shell();
    expect(html).not.toContain('Add from photo');
    expect(html).toContain('aria-label="Add game"');
  });
  it('shows the button next to Add game when the feature is on, and the phone + opens a choice', () => {
    const html = shell(noop);
    expect(html).toContain('Add from photo');
    expect(html).toContain('aria-label="Add games"');
  });
});

describe('PhotoImport upload step', () => {
  const html = renderToStaticMarkup(<PhotoImport games={[]} onClose={noop} onFinished={noop} onViewCollection={noop} />);
  it('says it is for spines, with the tip, the limits and the privacy line', () => {
    expect(html).toContain('Photograph a shelf of game spines');
    expect(html).toContain('Box fronts are not supported');
    expect(html).toContain('JPEG, PNG or WebP, up to 15 MiB');
    expect(html).toContain('the photo is not kept');
  });
  it('has the two phone inputs and a disabled Analyse until a photo is chosen', () => {
    expect(html).toContain('accept="image/jpeg,image/png,image/webp,image/*"');
    expect(html).toContain('capture="environment"');
    expect(html).toMatch(/aria-disabled="true"[^>]*>(<svg.*?<\/svg>)?Analyse photo/);
  });
});
