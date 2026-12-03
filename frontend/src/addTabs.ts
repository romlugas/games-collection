/** Which tab "Add a game" opens on, and which tabs it has (ADR-15 amendment, 0.7.0). */
export type AddTab = 'photo' | 'search' | 'manual';

export const TAB_ORDER: AddTab[] = ['photo', 'search', 'manual'];

/** Tabs shown for the lifetime of the dialog: no photo tab at all when the import is off. */
export function visibleTabs(importEnabled: boolean): AddTab[] {
  return importEnabled ? TAB_ORDER : TAB_ORDER.filter((t) => t !== 'photo');
}

/**
 * The tab the dialog opens on. An explicit request wins when that tab exists and can be used;
 * otherwise From photo when the import is on, else Search RAWG, else Manual entry.
 */
export function firstTab({
  importEnabled,
  metadataEnabled,
  initialTab,
}: {
  importEnabled: boolean;
  metadataEnabled: boolean;
  initialTab?: AddTab;
}): AddTab {
  const wanted = initialTab ?? (importEnabled ? 'photo' : 'search');
  if (wanted === 'photo' && !importEnabled) return metadataEnabled ? 'search' : 'manual';
  if (wanted === 'search' && !metadataEnabled) return !initialTab && importEnabled ? 'photo' : 'manual';
  return wanted;
}

/** Direction of a tab switch, for the slide: 'back' when the new tab is to the left. */
export function tabDirection(from: AddTab, to: AddTab): 'fwd' | 'back' {
  return TAB_ORDER.indexOf(to) < TAB_ORDER.indexOf(from) ? 'back' : 'fwd';
}

/** Accessible name of the photo tab while the photo is being worked on in the background. */
export function photoTabLabel(step: 'upload' | 'analysing' | 'check' | 'adding', suggestions: number): string {
  if (step === 'analysing') return 'From photo, analysing';
  if (step === 'check' && suggestions > 0) return `From photo, ${suggestions} ${suggestions === 1 ? 'suggestion' : 'suggestions'} to check`;
  return 'From photo';
}

/** Polite status line shown in another tab when the analysis finished in the background. */
export function backgroundStatus(step: string, suggestions: number): string | null {
  return step === 'check' && suggestions > 0
    ? `${suggestions} ${suggestions === 1 ? 'suggestion is' : 'suggestions are'} ready in From photo.`
    : null;
}
