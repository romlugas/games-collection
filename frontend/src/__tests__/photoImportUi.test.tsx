// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Shell } from '../components/Shell';
import { PhotoImport } from '../components/PhotoImport';

const noop = () => {};
const shell = () =>
  renderToStaticMarkup(
    <Shell path="/" q="" onSearch={noop} onNavigate={noop} onAdd={noop}>
      <p>x</p>
    </Shell>,
  );

describe('No separate "Add from photo" entry (ROM-105)', () => {
  it('the shell has one + button and nothing that opens the photo import directly', () => {
    const html = shell();
    expect(html).not.toContain('Add from photo');
    expect(html.match(/class="fab"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Add"');
    expect(html).not.toContain('aria-haspopup');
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
    const { getByRole, unmount } = render(<PhotoImport games={[]} onClose={noop} onFinished={noop} onViewCollection={noop} />);
    const analyse = getByRole('button', { name: 'Analyse photo' });
    expect(analyse.getAttribute('aria-disabled')).toBe('true');
    unmount();
  });
});
