import { botStore, type BotStore } from './bot-store';
import { loadFolderData, peekFolderData } from './folder-data';

/**
 * 관리 › 저장하는 곳 › 노트: a chat's note (이 채팅 노트, with what the plugin keeps beside it: the place now, what
 * people wear, who was just in) and a bot's note (이 캐릭터 노트) kept in plugin storage instead of in the chat's and
 * the bot's lorebooks. One key a bot (storage/bot-store): its own note as it is written, and its chats' notes by
 * session id. A chat's note in its lorebook is the whole chat written again for every change; here it is this key.
 *
 * A session id is a one-way hash of bot and chat, so a chat's note is kept under its bot: who it belongs to stays
 * known, and a note whose chat is gone can be found (안 쓰는 기억).
 *
 * Read from here first whatever the choice is: what is kept here is never older than the lorebook's copy (a write
 * into the lorebook takes the copy here away). So a move that was skipped, or one that failed halfway, loses nothing.
 */
type Note = Record<string, unknown>;
/** `bot`: the bot's note as its lorebook entry would hold it ('' is a note emptied here, and still the note). */
export interface StoredNotes { bot?: string; chats?: Record<string, Note> }

const object = (v: unknown): Note | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Note : null;
function normalize(raw: unknown): StoredNotes | null {
  const row = object(raw);
  if (!row) return null;
  const out: StoredNotes = {};
  if (typeof row.bot === 'string') out.bot = row.bot;
  const chats: Record<string, Note> = {};
  for (const [sid, note] of Object.entries(object(row.chats) || {})) { const kept = object(note); if (sid && kept) chats[sid] = kept; }
  if (Object.keys(chats).length) out.chats = chats;
  return out.bot !== undefined || out.chats ? out : null;
}
// Made on first use: storage/device-store reads chat-session-store, which reads this.
let made: BotStore<StoredNotes> | null = null;
const kept = (): BotStore<StoredNotes> => made ??= botStore<StoredNotes>('onx_notes', normalize);

/** The choice: notes written from now on go to plugin storage. */
export async function noteStoreIsPlugin(): Promise<boolean> { return (await loadFolderData()).noteStore === 'plugin'; }
/** The same for code that may not wait (a bake's ordered stretch): false until the choice was read. */
export const noteStoreIsPluginNow = (): boolean => peekFolderData()?.noteStore === 'plugin';

/** The bots with a note kept here (their own, or a chat's). */
export const storedNoteBots = (): Promise<string[]> => kept().bots();
export const storedNotes = (botId: string): Promise<StoredNotes | null> => kept().get(botId);
/** A chat's note kept here; null when none is (the chat's lorebook has it, or it has none). */
export async function storedChatNote(botId: string, sid: string): Promise<Note | null> {
  if (!botId || !sid || !(await kept().bots()).includes(botId)) return null;
  return (await kept().get(botId))?.chats?.[sid] ?? null;
}
/** Keeps a chat's note here; null takes it away. */
export function saveStoredChatNote(botId: string, sid: string, note: Note | null): Promise<void> {
  return kept().update(botId, before => {
    const chats = { ...(before?.chats || {}) };
    if (note) chats[sid] = note; else delete chats[sid];
    const { chats: _chats, ...rest } = before || {};
    return Object.keys(chats).length ? { ...rest, chats } : rest;
  });
}
/** A bot's note kept here; null when none is. */
export async function storedBotNote(botId: string): Promise<string | null> {
  if (!botId || !(await kept().bots()).includes(botId)) return null;
  return (await kept().get(botId))?.bot ?? null;
}
/** Keeps a bot's note here; null takes it away. */
export function saveStoredBotNote(botId: string, text: string | null): Promise<void> {
  return kept().update(botId, before => {
    const { bot: _bot, ...rest } = before || {};
    return text === null ? rest : { ...rest, bot: text };
  });
}
/** Everything kept here for a bot, taken away (its bot is gone). */
export const forgetStoredNotes = (botId: string): Promise<void> => kept().update(botId, () => null);
/** For tests: forget what was read. */
export function resetNoteStore(): void { made?.reset(); }
