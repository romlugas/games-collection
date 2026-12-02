import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Shell } from '../components/Shell';
import { UpdateBadge } from '../components/UpdateBadge';

const noop = () => {};
const badge = { latest: '9.9.9', url: 'https://github.com/romlugas/games-collection/releases/tag/v9.9.9' };

const shell = (props: Partial<Parameters<typeof Shell>[0]> = {}) =>
  renderToStaticMarkup(
    <Shell path="/" q="" onSearch={noop} onNavigate={noop} theme="system" onTheme={noop} motion="full" onMotion={noop} onAdd={noop} {...props}>
      <p>content</p>
    </Shell>,
  );

describe('UpdateBadge (ROM-67)', () => {
  const html = renderToStaticMarkup(<UpdateBadge badge={badge} onDismiss={noop} />);

  it('links to the release in a new tab without leaking the opener', () => {
    expect(html).toContain(`href="${badge.url}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Update 9.9.9');
  });

  it('tells screen readers it opens a new tab and gives Dismiss an accessible name', () => {
    expect(html).toContain('opens in a new tab');
    expect(html).toContain('aria-label="Dismiss update 9.9.9"');
  });
});

describe('Shell version and update badge (ROM-67)', () => {
  it('shows the version in the sidebar and the phone menu trigger, no badge, no live text without an update', () => {
    const html = shell({ version: '1.2.3' });
    expect(html).toContain('v1.2.3');
    expect(html).toContain('aria-label="More"');
    expect(html).not.toContain('update-badge');
    expect(html).not.toContain('Update ');
  });

  it('renders no version line when the version is unknown', () => {
    expect(shell({ version: null })).not.toContain('app-version');
  });

  it('shows the badge in the sidebar, marks the More button and announces it politely', () => {
    const html = shell({ version: '1.2.3', badge });
    expect(html).toContain('class="update-badge"');
    expect(html).toContain('aria-label="More, update available"');
    expect(html).toContain('has-update');
    expect(html).toContain('role="status">Update 9.9.9 available.');
  });

  it('shows Sign out only when a sign-out handler is given (login on)', () => {
    expect(shell({ version: '1.2.3' })).not.toContain('Sign out');
    expect(shell({ version: '1.2.3', onSignOut: noop })).toContain('Sign out');
  });

  it('keeps the phone menu closed on first render', () => {
    const html = shell({ version: '1.2.3', badge });
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('more-menu more-panel');
  });
});
