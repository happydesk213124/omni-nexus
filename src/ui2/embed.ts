/**
 * The frozen UI under the 2.0 window. It saves what its mounted tab's form holds whenever the tab changes or the window
 * closes, so while the 2.0 window is up it sits on a tab with no form (`changelog`): nothing stale is ever written over
 * what the 2.0 rows saved.
 */
const PARKED = 'changelog';

const vendorTab = (): string => document.getElementById('nx-main')?.getAttribute('data-nx-ux-tab') || '';

export function park(): void {
  if (vendorTab() === PARKED) return;
  const button = document.querySelector<HTMLElement>(`#nx-tabs [data-nx-tab="${PARKED}"]`);
  if (!button) return;
  // The frozen UI switches on pointerdown; the click keeps the handlers that listen for it in step.
  button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  button.click();
}

/** Closes the settings window as its own ✕ does (its save first). */
export function closeWindow(): void { document.getElementById('nx-close')?.click(); }
