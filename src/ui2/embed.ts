import { focusSoundPanel, setSoundPage, soundPage } from '../sound-ui/page';

/** A 1.x screen: the frozen UI's tab, and for the sound tab which of its pages and which panel of that page. */
export interface Page { label: string; tab: string; sound?: 'tts' | 'sound' | 'asset' | 'people' | 'models'; panel?: string }

/**
 * The 1.x screens that 2.0 does not draw itself yet are shown inside the 2.0 frame: the frozen UI's pane
 * (`#nx-main`) stays in the light DOM, where its ids and handlers live, and is slotted into the 2.0 tree.
 *
 * The frozen UI saves what its mounted tab's form holds whenever the tab changes or the window closes. While
 * a 2.0 page of its own is showing, the tab under it is one with no form (`changelog`), so nothing stale is
 * written over what the 2.0 rows saved.
 */
const PARKED = 'changelog';

export const vendorTab = (): string => document.getElementById('nx-main')?.getAttribute('data-nx-ux-tab') || '';

/** Puts the frozen UI's pane under the 2.0 host, where a `<slot name="embed">` shows it (and nothing shows it otherwise). */
export function adopt(host: HTMLElement): void {
  const main = document.getElementById('nx-main');
  if (!main || main.parentElement === host) return;
  main.slot = 'embed';
  host.append(main);
}

function press(tab: string, sound?: string): void {
  const buttons = [...document.querySelectorAll<HTMLElement>(`#nx-tabs [data-nx-tab="${tab}"]`)];
  const button = buttons.find(el => !sound || el.getAttribute('data-sound-page') === sound) ?? buttons[0];
  if (!button) return;
  // The frozen UI switches on pointerdown; the click keeps the handlers that listen for it in step.
  button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  button.click();
}

export const showing = (page: Page): boolean => vendorTab() === page.tab && (page.tab !== 'curation' || !page.sound || page.sound === soundPage());

export function show(page: Page): void {
  if (page.sound) setSoundPage(page.sound);
  // A panel named on every visit: one left from an earlier visit would otherwise decide which list opens.
  if (page.tab === 'curation' && page.panel) focusSoundPanel(page.panel);
  press(page.tab, page.sound);
}

export function park(): void {
  if (vendorTab() !== PARKED) press(PARKED);
}

/** Closes the settings window as its own ✕ does (its save first). */
export function closeWindow(): void { document.getElementById('nx-close')?.click(); }
