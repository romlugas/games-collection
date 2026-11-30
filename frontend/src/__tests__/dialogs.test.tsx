import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConfirmDelete } from '../components/ConfirmDelete';
import { GameForm } from '../components/GameForm';

const noop = () => {};

describe('ConfirmDelete (ROM-65 B2)', () => {
  const html = renderToStaticMarkup(
    <ConfirmDelete title="Elden Ring" busy={false} error={null} onCancel={noop} onConfirm={noop} />,
  );

  it('renders as a modal alertdialog', () => {
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
  });

  it('sits in a .legacy scope with a backdrop, otherwise it renders inline with unstyled buttons', () => {
    expect(html.startsWith('<div class="legacy"><div class="modal-backdrop">')).toBe(true);
  });
});

describe('GameForm platform select (ROM-65)', () => {
  const form = (platform: string) =>
    renderToStaticMarkup(
      <GameForm initial={{ title: 'X', platform, status: 'owned', rating: null, notes: '' }} submitLabel="Save" onSubmit={async () => {}} />,
    );

  it('shows a stored platform outside the list as its plain name', () => {
    const html = form('PC');
    expect(html).toMatch(/<option value="PC"[^>]*>PC<\/option>/);
    expect(html).not.toContain('(current)');
  });

  it('adds no extra option for a listed platform', () => {
    expect(form('PS5').match(/<option value="PS5"/g)).toHaveLength(1);
  });
});

describe('GameForm rating (ROM-65 B1)', () => {
  it('uses the rating editor with the − / + stepper', () => {
    const html = renderToStaticMarkup(
      <GameForm initial={{ title: 'X', platform: 'PS5', status: 'owned', rating: 7, notes: '' }} submitLabel="Save" onSubmit={async () => {}} />,
    );
    expect(html).toContain('aria-label="Raise rating by half a star"');
    expect(html).toContain('aria-label="Lower rating by half a star"');
  });
});
