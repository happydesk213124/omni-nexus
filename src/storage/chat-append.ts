/**
 * A message of the reader's own, put at the end of the open chat as Risu's own send puts it ({ role, data, time }).
 *
 * For when Risu will not send for a plugin: while the chat's model is one a plugin provides (pluginmodel:::), its
 * sendChat refuses every plugin, against loops between plugins. Risu's send button with the box left empty adds
 * nothing when the last message is already the user's, and answers it: so a choice put here goes with one tap there.
 */

import { risuHost } from '../core/host';
import { serializeSessionStorage } from './chat-session-store';

/** true once it is there (written, or already the last message). false when this Risu cannot (no chat open, no chat writing). */
export async function appendUserMessage(text: string): Promise<boolean> {
  const host = risuHost();
  if (!text || typeof host?.getCurrentCharacterIndex !== 'function' || typeof host.getCurrentChatIndex !== 'function'
    || typeof host.getChatFromIndex !== 'function' || typeof host.setChatToIndex !== 'function') return false;
  const [charIndex, chatIndex] = await Promise.all([host.getCurrentCharacterIndex(), host.getCurrentChatIndex()]);
  if (!(charIndex >= 0 && chatIndex >= 0)) return false;
  return serializeSessionStorage(async () => {
    const chat = await host.getChatFromIndex!(charIndex, chatIndex) as Record<string, unknown> | null;
    if (!chat || !Array.isArray(chat.message)) return false;
    const messages = chat.message as Array<Record<string, unknown>>, last = messages[messages.length - 1];
    // A second tap meanwhile: it is there already, and waits for the send.
    if (last?.role === 'user' && last.data === text) return true;
    await host.setChatToIndex!(charIndex, chatIndex, { ...chat, message: [...messages, { role: 'user', data: text, time: Date.now() }] });
    return true;
  });
}
