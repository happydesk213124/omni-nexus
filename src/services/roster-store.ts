import { GLOBAL_SCOPE } from '../core/constants';
import { dbg } from '../core/debug';
import { characterDirectory } from '../storage/character-directory';
import { convertSharedRoster, mutateCharacterRoster, rosterBots } from '../storage/character-roster';
import { loadFolderData, saveFolderData } from '../storage/folder-data';
import { saveStoredRoster, storedRoster, storedRosterBots } from '../storage/roster-store';
import { forgetStoredTts, moveBotTtsCharacters, storedTtsBots, storedTtsCharacters, ttsRosterBotsToMove } from '../storage/tts-roster';
import { forgetInlayShots, inlayShotBots, inlayShotCount } from '../storage/shot-inlay';
import { forgetStoredNotes, saveStoredChatNote, storedNoteBots, storedNotes } from '../storage/note-store';
import { cleanText, sessionIdHash } from '../core/util/text';

/**
 * 대시보드 › 캐릭터 목록 저장 위치: a bot's people in its own lorebook entry, or in plugin storage (storage/roster-store).
 * To plugin storage is a copy: every bot's roster (and 전역 캐릭터) is copied there and the lorebooks are left as they
 * are. Back to the lorebooks, plugin storage's rows are written into each bot (and the module) and then deleted from
 * plugin storage. A bot that could not be converted loses nobody: its rows are read from where they are.
 * A bot converted to plugin storage is read from there alone from then on (its lorebook entry is not opened). The
 * shared roster (전역 캐릭터, in the display module's lorebook) goes along: kept in plugin storage too, the module is
 * not read for it. So do each bot's TTS characters (목소리 배정, storage/tts-roster): the same choice, the same move.
 */
export type RosterStoreMode = 'lorebook' | 'plugin';
export async function rosterStoreMode(): Promise<RosterStoreMode> { return (await loadFolderData()).rosterStore === 'plugin' ? 'plugin' : 'lorebook'; }

export interface ConvertResult { bots: number; failed: Array<{ name: string; message: string }> }
/** `onStep`: told before each bot (and 전역 캐릭터, last) and after it, with what went wrong; awaited, so a window can draw between bots. */
export interface ConvertStep { before?: (at: number, total: number, name: string) => void | Promise<void>; after?: (name: string, error: string | null) => void | Promise<void> }
export async function setRosterStoreMode(mode: RosterStoreMode, onStep: ConvertStep = {}): Promise<ConvertResult> {
  const data = await loadFolderData();
  if (mode === 'plugin') data.rosterStore = 'plugin'; else delete data.rosterStore;
  await saveFolderData();
  const names = new Map((await characterDirectory() || []).map(row => [row.chaId || row.id, row.name]));
  const stored = new Set(await storedRosterBots());
  // To plugin storage: every bot (one with nobody is passed over). Back into the bots: only those with rows kept there.
  const todo = (await rosterBots()).filter(bot => mode === 'plugin' || stored.has(bot.id));
  const voices = await ttsRosterBotsToMove().catch(() => [] as string[]);
  const total = todo.length + voices.length + 1;
  const result: ConvertResult = { bots: 0, failed: [] };
  for (const [i, bot] of todo.entries()) {
    const name = names.get(bot.id) || bot.id;
    await onStep.before?.(i, total, name);
    try {
      // Written as it is read: each row goes to where the choice now puts it. Back in the bot, what leaves plugin storage is deleted there.
      await mutateCharacterRoster(bot.scope, rows => rows);
      result.bots++;
      await onStep.after?.(name, null);
    } catch (error) {
      const message = String((error as Error)?.message || error);
      dbg('roster-store.convert', { message: `${name}: ${message}` }, 'warn');
      result.failed.push({ name, message });
      await onStep.after?.(name, message);
    }
  }
  // Each bot's TTS characters (목소리 배정): a bot with none is passed over without a line.
  for (const [i, botId] of voices.entries()) {
    const name = `${names.get(botId) || botId} · 목소리 배정`;
    await onStep.before?.(todo.length + i, total, name);
    try { if (await moveBotTtsCharacters(botId)) { result.bots++; await onStep.after?.(name, null); } }
    catch (error) {
      const message = String((error as Error)?.message || error);
      dbg('roster-store.convert', { message: `${name}: ${message}` }, 'warn');
      result.failed.push({ name, message });
      await onStep.after?.(name, message);
    }
  }
  // The shared roster last, as one more: its module entry, or plugin storage.
  await onStep.before?.(total - 1, total, '전역 캐릭터');
  try { await convertSharedRoster(); result.bots++; await onStep.after?.('전역 캐릭터', null); }
  catch (error) {
    const message = String((error as Error)?.message || error);
    dbg('roster-store.convert', { message: `전역 캐릭터: ${message}` }, 'warn');
    result.failed.push({ name: '전역 캐릭터', message });
    await onStep.after?.('전역 캐릭터', message);
  }
  return result;
}

/**
 * 고아 메모리 정리: what plugin storage keeps for nobody. `bot`: people kept for a bot that is gone. `folders`: the
 * folders and tile order of one. `old`: rows an older version kept aside when it wrote them back into the bot. A
 * lorebook is never touched here: the rows a move to plugin storage left in a bot (or in the module) are the bot's own
 * copy, and stay. `voices`: a gone bot's TTS characters (목소리 배정). `shots`: a gone bot's list of the chat pictures
 * kept in Risu's inlay storage; the pictures themselves are Risu's to delete (a plugin cannot). `notes`: a gone bot's
 * notes (its own and its chats', 저장하는 곳 › 노트). `chatNotes`: the notes of chats that are gone from a bot that is
 * still here.
 */
/** `people`: who it holds (the names of a gone bot's people, its folders' names), so the reader knows what it is without a bot to name. */
export interface OrphanItem { kind: 'bot' | 'folders' | 'old' | 'voices' | 'shots' | 'notes' | 'chatNotes'; botId: string; name: string; count: number; people?: string[] }
/** The session ids of a bot's chats as the list of bots shows them: what its chats' notes are kept under (chat-session-store). Null when the list shows no chat to go by. */
function chatIdsOf(row: { chaId: string; id: string; chats: ReadonlyArray<{ id: string; chatId: string }> }): Set<string> | null {
  const botId = cleanText(row.chaId || row.id, 200);
  const ids = row.chats.map(chat => cleanText(chat.id || chat.chatId, 200)).filter(Boolean);
  return botId && ids.length ? new Set(ids.map(chatId => `risu_${sessionIdHash(`${botId}|${chatId}`)}`)) : null;
}
/** The notes kept for chats this bot no longer has. */
async function goneChatNotes(botId: string, here: Set<string> | null): Promise<string[]> {
  if (!here) return [];
  return Object.keys((await storedNotes(botId))?.chats || {}).filter(sid => !here.has(sid));
}
const namesOf = (rows: readonly unknown[]): string[] => rows.map(row => String((row as { name?: unknown })?.name || '').trim()).filter(Boolean);
export async function orphanReport(): Promise<{ items: OrphanItem[]; listed: boolean }> {
  const directory = await characterDirectory({ fresh: true });
  // A list that cannot be read, or an empty one (a host not ready), says nothing about who is gone.
  const listed = !!directory?.length, bots = new Map((directory || []).map(row => [row.chaId || row.id, row]));
  const items: OrphanItem[] = [];
  for (const botId of await storedRosterBots()) {
    const kept = await storedRoster(botId), bot = bots.get(botId);
    if (!kept) continue;
    // The shared roster is nobody's bot, never gone: only rows an older version kept aside are anyone's to clear.
    if (botId === GLOBAL_SCOPE) {
      if (kept.old?.length) items.push({ kind: 'old', botId, name: '전역 캐릭터', count: kept.old.length, people: namesOf(kept.old) });
      continue;
    }
    if (!bot) { if (listed) items.push({ kind: 'bot', botId, name: botId, count: kept.rows.length, people: namesOf(kept.rows) }); continue; }
    if (kept.old?.length) items.push({ kind: 'old', botId, name: bot.name || botId, count: kept.old.length, people: namesOf(kept.old) });
  }
  if (listed) {
    const data = await loadFolderData();
    for (const botId of new Set([...Object.keys(data.characters), ...Object.keys(data.order || {})])) {
      if (botId !== GLOBAL_SCOPE && !bots.has(botId)) items.push({ kind: 'folders', botId, name: botId, count: (data.characters[botId] || []).length, people: namesOf(data.characters[botId] || []) });
    }
    for (const botId of await storedTtsBots()) {
      if (bots.has(botId)) continue;
      const rows = await storedTtsCharacters(botId) || [];
      items.push({ kind: 'voices', botId, name: botId, count: rows.length, people: namesOf(rows) });
    }
    for (const botId of await inlayShotBots()) {
      if (!bots.has(botId)) items.push({ kind: 'shots', botId, name: botId, count: await inlayShotCount(botId) });
    }
    for (const botId of await storedNoteBots()) {
      const bot = bots.get(botId);
      if (!bot) {
        const kept = await storedNotes(botId);
        if (kept) items.push({ kind: 'notes', botId, name: botId, count: Object.keys(kept.chats || {}).length + (kept.bot !== undefined ? 1 : 0) });
        continue;
      }
      const gone = await goneChatNotes(botId, chatIdsOf(bot));
      if (gone.length) items.push({ kind: 'chatNotes', botId, name: bot.name || botId, count: gone.length });
    }
  }
  return { items, listed };
}
/**
 * Deletes what the user picked from the report, from plugin storage only. Who is gone is asked again first: a bot that
 * came back keeps its own. `onEach`: told after each, whether it was cleared; awaited, so a window can draw between.
 */
export async function cleanOrphans(picked: readonly Pick<OrphanItem, 'kind' | 'botId'>[], onEach?: (item: Pick<OrphanItem, 'kind' | 'botId'>, cleared: boolean) => void | Promise<void>): Promise<number> {
  const directory = await characterDirectory({ fresh: true });
  const listed = !!directory?.length, here = new Set((directory || []).map(row => row.chaId || row.id));
  let done = 0;
  for (const item of picked) {
    // A chat's note goes only while the list still shows the bot without that chat.
    const cleared = item.kind === 'chatNotes' ? await cleanChatNotes(item.botId, (directory || []).find(row => (row.chaId || row.id) === item.botId)) : await cleanOne(item, listed, here);
    if (cleared) done++;
    await onEach?.(item, cleared);
  }
  return done;
}
async function cleanChatNotes(botId: string, bot: Parameters<typeof chatIdsOf>[0] | undefined): Promise<boolean> {
  const gone = bot ? await goneChatNotes(botId, chatIdsOf(bot)) : [];
  for (const sid of gone) await saveStoredChatNote(botId, sid, null);
  return gone.length > 0;
}
async function cleanOne(item: Pick<OrphanItem, 'kind' | 'botId'>, listed: boolean, here: ReadonlySet<string>): Promise<boolean> {
  if (item.kind === 'bot') {
    if (!listed || here.has(item.botId) || item.botId === GLOBAL_SCOPE) return false;
    await saveStoredRoster(item.botId, null);
    return true;
  }
  if (item.kind === 'folders') {
    if (!listed || here.has(item.botId)) return false;
    const data = await loadFolderData();
    delete data.characters[item.botId];
    if (data.order) { delete data.order[item.botId]; if (!Object.keys(data.order).length) delete data.order; }
    await saveFolderData();
    return true;
  }
  if (item.kind === 'voices' || item.kind === 'shots' || item.kind === 'notes') {
    if (!listed || here.has(item.botId)) return false;
    if (item.kind === 'voices') await forgetStoredTts(item.botId); else if (item.kind === 'shots') await forgetInlayShots(item.botId); else await forgetStoredNotes(item.botId);
    return true;
  }
  if (item.kind !== 'old') return false;
  const kept = await storedRoster(item.botId);
  if (!kept?.old?.length) return false;
  const { old: _old, ...rest } = kept;
  await saveStoredRoster(item.botId, rest);
  return true;
}
