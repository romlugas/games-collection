import { describe, expect, it } from 'vitest';
import { backgroundStatus, firstTab, photoTabLabel, tabDirection, visibleTabs } from '../addTabs';

describe('firstTab (default tab rules)', () => {
  it('opens on From photo when the import is on', () => {
    expect(firstTab({ importEnabled: true, metadataEnabled: true })).toBe('photo');
    expect(firstTab({ importEnabled: true, metadataEnabled: false })).toBe('photo');
  });
  it('honours an explicit tab (Wishlist, "Add “query”")', () => {
    expect(firstTab({ importEnabled: true, metadataEnabled: true, initialTab: 'search' })).toBe('search');
    expect(firstTab({ importEnabled: true, metadataEnabled: true, initialTab: 'manual' })).toBe('manual');
  });
  it('opens on Search RAWG when the import is off, Manual entry when RAWG is off too', () => {
    expect(firstTab({ importEnabled: false, metadataEnabled: true })).toBe('search');
    expect(firstTab({ importEnabled: false, metadataEnabled: false })).toBe('manual');
  });
  it('never opens on a tab that does not exist or is disabled', () => {
    expect(firstTab({ importEnabled: false, metadataEnabled: true, initialTab: 'photo' })).toBe('search');
    expect(firstTab({ importEnabled: true, metadataEnabled: false, initialTab: 'search' })).toBe('manual');
  });
});

describe('tabs helpers', () => {
  it('has no photo tab when the import is off', () => {
    expect(visibleTabs(false)).toEqual(['search', 'manual']);
    expect(visibleTabs(true)).toEqual(['photo', 'search', 'manual']);
  });
  it('slides by tab order', () => {
    expect(tabDirection('photo', 'manual')).toBe('fwd');
    expect(tabDirection('manual', 'photo')).toBe('back');
  });
  it('puts the state of the photo tab in its accessible name', () => {
    expect(photoTabLabel('upload', 0)).toBe('From photo');
    expect(photoTabLabel('analysing', 0)).toBe('From photo, analysing');
    expect(photoTabLabel('check', 3)).toBe('From photo, 3 suggestions to check');
    expect(photoTabLabel('check', 1)).toBe('From photo, 1 suggestion to check');
  });
  it('announces results only when there are some', () => {
    expect(backgroundStatus('check', 2)).toBe('2 suggestions are ready in From photo.');
    expect(backgroundStatus('analysing', 0)).toBeNull();
  });
});
