import { dbg } from '../core/debug';
import { risuHost } from '../core/host';

/**
 * 이 채팅 노트 from the menu beside the chat's input (where the 🏵️Omni 뷰어 buttons are), not the ☰ at the top left:
 * it is about the chat being written in, so it sits by it. It opens the note of the chat that is open, on its own.
 * The id is new: Risu keeps a button in the menu it was first put in, whatever `location` a later call says.
 */
export function installNoteShortcut(): void {
  const host = risuHost();
  if (typeof host?.registerButton !== 'function') return;
  const open = (): void => {
    const go = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
    if (typeof go === 'function') void (go as (spec: { place: string; sheet?: string }) => Promise<boolean>)({ place: 'notes', sheet: 'note' });
  };
  void Promise.resolve(host.registerButton({ name: '🏵️ 이 채팅 노트', icon: '<span style="font-size:16px">✒️</span>', iconType: 'html', location: 'chat', id: 'omni-chat-note-side' }, open))
    .catch(error => dbg('note.shortcut', { message: String(error) }, 'warn'));
}
