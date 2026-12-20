/**
 * Exclude the background from keyboard and assistive navigation. Walk up the
 * active branch because settings and pickers also open dialogs inside dialogs.
 * A nested dialog only restores siblings it made inert itself.
 */
export function isolateDialog(dialog: HTMLElement | null) {
  const hidden: HTMLElement[] = [];
  for (let child = dialog; child?.parentElement && child !== document.body; child = child.parentElement) {
    for (const other of child.parentElement.children) {
      if (!(other instanceof HTMLElement) || other === child || other.hasAttribute('inert')) continue;
      if (other.matches('.sheet-scrim, .toasts, script, style')) continue;
      other.setAttribute('inert', '');
      hidden.push(other);
    }
  }
  return () => hidden.forEach(el => el.removeAttribute('inert'));
}
