import { dbg } from '../core/debug';
import { risuHost } from '../core/host';

/**
 * 이 채팅 노트 from Risu's side menu (☰ at the top left), beside 🏵️Omni Nexus: the note was only a ✒️ under a reply or a
 * button of the floating viewer away. It opens the 2.0 window on the note of the chat that is open.
 */
export function installNoteShortcut(): void {
  const host = risuHost();
  if (typeof host?.registerButton !== 'function') return;
  const open = (): void => {
    const go = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
    if (typeof go === 'function') void (go as (spec: { place: string; sheet?: string }) => Promise<boolean>)({ place: 'notes', sheet: 'note' });
  };
  void Promise.resolve(host.registerButton({ name: '🏵️ 이 채팅 노트', icon: '✒️', iconType: 'html', location: 'hamburger', id: 'omni-chat-note' }, open))
    .catch(error => dbg('note.shortcut', { message: String(error) }, 'warn'));
}
