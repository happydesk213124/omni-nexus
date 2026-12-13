import { dbg } from '../core/debug';
import { characterDirectory } from '../storage/character-directory';
import { moveChatNote, noteChats } from '../storage/chat-session-store';
import { loadFolderData, saveFolderData } from '../storage/folder-data';
import { storedNoteBots, storedNotes } from '../storage/note-store';
import { moveCharacterNote } from './character-note';
import type { ConvertResult, ConvertStep } from './roster-store';

/**
 * 관리 › 저장하는 곳 › 노트: a chat's note and a bot's note in their lorebooks, or in plugin storage
 * (storage/note-store). To plugin storage is a copy: the notes the lorebooks hold are copied there and the lorebooks
 * are left as they are. Back, plugin storage's notes are written into each bot and chat and then deleted there. A
 * note that could not be moved is lost nowhere: it is read from where it is.
 * `move: false` changes the choice alone: notes are read from where they are, and each goes to the new place the
 * first time it is changed.
 */
export type NoteStoreMode = 'lorebook' | 'plugin';
export async function noteStoreMode(): Promise<NoteStoreMode> { return (await loadFolderData()).noteStore === 'plugin' ? 'plugin' : 'lorebook'; }

interface BotNotes { botId: string; name: string; inBot: string; hasBot: boolean; sids: string[] }
/** What a move to `mode` has to go through, a bot at a time: its own note and its chats' notes. */
async function toMove(mode: NoteStoreMode): Promise<BotNotes[]> {
  const directory = await characterDirectory({ fresh: true, roster: true }) || [];
  const names = new Map(directory.map(row => [row.chaId || row.id, row.name]));
  const out = new Map<string, BotNotes>();
  const of = (botId: string): BotNotes => {
    let row = out.get(botId);
    if (!row) { row = { botId, name: names.get(botId) || botId, inBot: '', hasBot: false, sids: [] }; out.set(botId, row); }
    return row;
  };
  if (mode === 'plugin') {
    const kept = new Map<string, Awaited<ReturnType<typeof storedNotes>>>();
    for (const botId of await storedNoteBots()) kept.set(botId, await storedNotes(botId));
    for (const row of directory) {
      const botId = row.chaId || row.id;
      if (botId && row.noteLore && kept.get(botId)?.bot === undefined) Object.assign(of(botId), { inBot: row.noteLore, hasBot: true });
    }
    // A chat the list could not vouch for (one not opened yet on PocketRisu) is read when its turn comes.
    for (const chat of await noteChats()) if (!kept.get(chat.botId)?.chats?.[chat.sid]) of(chat.botId).sids.push(chat.sid);
  } else {
    for (const botId of await storedNoteBots()) {
      const kept = await storedNotes(botId);
      if (!kept) continue;
      Object.assign(of(botId), { hasBot: kept.bot !== undefined, sids: Object.keys(kept.chats || {}) });
    }
  }
  return [...out.values()].filter(row => row.hasBot || row.sids.length);
}
/** How many notes a move to `mode` would go through (a chat the list cannot vouch for counts as one). */
export async function notesToMove(mode: NoteStoreMode): Promise<number> {
  return (await toMove(mode)).reduce((sum, row) => sum + row.sids.length + (row.hasBot ? 1 : 0), 0);
}

/** `bots` of the result: the notes moved. `onStep` is told before each bot and after it, with what went wrong. */
export async function setNoteStoreMode(mode: NoteStoreMode, onStep: ConvertStep = {}, options: { move?: boolean } = {}): Promise<ConvertResult> {
  // Read before the choice changes: what there is to move is told by where the notes are now.
  const todo = options.move === false ? [] : await toMove(mode);
  const data = await loadFolderData();
  if (mode === 'plugin') data.noteStore = 'plugin'; else delete data.noteStore;
  await saveFolderData();
  const result: ConvertResult = { bots: 0, failed: [] };
  for (const [i, bot] of todo.entries()) {
    await onStep.before?.(i, todo.length, bot.name);
    let wrong = '';
    const one = async (work: () => Promise<boolean>): Promise<void> => {
      try { if (await work()) result.bots++; }
      catch (error) { wrong ||= String((error as Error)?.message || error); }
    };
    if (bot.hasBot) await one(() => moveCharacterNote(bot.botId, bot.inBot));
    for (const sid of bot.sids) await one(() => moveChatNote(sid));
    if (wrong) {
      dbg('note-store.convert', { message: `${bot.name}: ${wrong}` }, 'warn');
      result.failed.push({ name: bot.name, message: wrong });
    }
    await onStep.after?.(bot.name, wrong || null);
  }
  return result;
}
