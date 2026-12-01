import { armSilentUnlock } from '../tts-ui/activation';
import { paintUi2 } from '../ui2/app';

/**
 * What the frozen UI asks of the settings window (`__INLAY_SETTINGS_UX__`, called from its patched render).
 *
 * The window is the 2.0 one (src/ui2): it covers the frozen UI's own frame and draws every place itself. The frozen UI
 * still runs under it, because it is what saves the settings and hosts the chat's deck; its tabs are left as it draws
 * them (its own markup), parked on one with no form while 2.0 is up, so nothing stale is written back.
 * The 1.x screens that used to replace that markup (the preview panes, their style sheet and every binding of them)
 * are gone: nothing showed them any more.
 */
function afterPaint(): void {
  const tab = document.querySelector('#nx-tabs [data-nx-tab].active')?.getAttribute('data-nx-tab')
    || document.querySelector('#nx-tabs [data-nx-tab][aria-current="page"]')?.getAttribute('data-nx-tab') || '';
  const main = document.getElementById('nx-main');
  if (main) main.setAttribute('data-nx-ux-tab', tab);
  paintUi2(tab);
}

/**
 * The frozen UI's frame has no tab bar of its own (the build keeps only its state carriers), and it binds its tab switch
 * to `#nx-tabs` right after this: a hidden bar with the tabs is put in, so the 2.0 window can park it on `changelog`
 * (embed.ts) and read which tab is mounted.
 */
function replaceShell(): void {
  const shell = document.getElementById('nx-shell');
  if (!shell || document.getElementById('nx-tabs')) return;
  // The rest of what its frame's code looks for by id: ✕ (the 2.0 window closes through it, so the frozen UI saves and
  // tidies up as it always did), where it writes its notices and status, and its version line.
  const chrome = document.createElement('div');
  chrome.hidden = true;
  chrome.innerHTML = `<nav id="nx-tabs">${['dashboard', 'gen_options', 'comic_gen', 'card', 'characters', 'prompts', 'models', 'curation', 'explorer', 'changelog', 'debug']
    .map(tab => `<button type="button" data-nx-tab="${tab}"></button>`).join('')}</nav>`
    + '<button type="button" id="nx-close"></button><span id="nx-version-line"></span><span id="nx-save-flash"></span><div id="nx-notices"></div>'
    + '<div id="nx-status-grid"><span id="nx-health-value"></span><span id="nx-hook-value"></span></div><div id="nx-job-card"></div>'
    + '<div id="nx-head-help"><b id="nx-head-help-title"></b><span id="nx-head-help-body"></span></div>';
  shell.prepend(chrome);
}

/** The frozen UI's tab markup, as it made it. The release notes (the parked tab) are what 관리 › 업데이트 내역 reads (ui2/news.ts). */
const tabHtml = (tab: string, vendorHtml: string): string => (tab === 'changelog' ? `<section id="changelog">${vendorHtml}</section>` : vendorHtml);
function replaceMain(main: HTMLElement, html: string): void { main.innerHTML = html; }

/**
 * A chat button asked for a person's character sheet (the frozen UI's 캐릭터 › 수정): the 2.0 window on 캐릭터, on
 * that person's sheet when the roster has them. True: the request was taken.
 */
function openCharacterEditor(row: { name?: unknown } = {}): boolean {
  const open = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
  if (typeof open !== 'function') return false;
  const name = String(row?.name || '').trim();
  void (open as (spec: { place: string; person?: string }) => Promise<boolean>)(name ? { place: 'chars', person: name } : { place: 'chars' });
  return true;
}

export function installSettingsUx(): void {
  // A tap anywhere in the plugin's own window unlocks the voice by itself.
  if (typeof document !== 'undefined') armSilentUnlock(document);
  Reflect.set(globalThis, '__INLAY_SETTINGS_UX__', { afterPaint, tabHtml, replaceShell, replaceMain, openCharacterEditor, previewHelp: () => undefined });
}
