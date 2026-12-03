import { GLOBAL_SCOPE } from '../core/constants';
import { dbg } from '../core/debug';
import { characterDirectory } from '../storage/character-directory';
import { convertSharedRoster, mutateCharacterRoster, rosterBots, shadowedRosterRows, sharedLoreCopy } from '../storage/character-roster';
import { loadFolderData, saveFolderData } from '../storage/folder-data';
import { saveStoredRoster, storedRoster, storedRosterBots } from '../storage/roster-store';

/**
 * 대시보드 › 캐릭터 목록 저장 위치: a bot's people in its own lorebook entry, or in plugin storage (storage/roster-store).
 * Changing it copies every bot's roster to the new place once; what was in the old place stays there until the user
 * clears it (고아 메모리 정리). A bot that could not be converted loses nobody: its rows are read from where they are.
 * A bot converted to plugin storage is read from there alone from then on (its lorebook entry is not opened). The
 * shared roster (전역 캐릭터, in the display module's lorebook) goes along: kept in plugin storage too, the module is
 * not read for it.
 */
export type RosterStoreMode = 'lorebook' | 'plugin';
export async function rosterStoreMode(): Promise<RosterStoreMode> { return (await loadFolderData()).rosterStore === 'plugin' ? 'plugin' : 'lorebook'; }

export interface ConvertResult { bots: number; failed: Array<{ name: string; message: string }> }
export async function setRosterStoreMode(mode: RosterStoreMode, onProgress?: (done: number, total: number, name: string) => void): Promise<ConvertResult> {
  const data = await loadFolderData();
  if (mode === 'plugin') data.rosterStore = 'plugin'; else delete data.rosterStore;
  await saveFolderData();
  const names = new Map((await characterDirectory() || []).map(row => [row.chaId || row.id, row.name]));
  const stored = new Set(await storedRosterBots());
  // To plugin storage: every bot (one with nobody is passed over). Back into the bots: only those with rows kept there.
  const todo = (await rosterBots()).filter(bot => mode === 'plugin' || stored.has(bot.id));
  const result: ConvertResult = { bots: 0, failed: [] };
  for (const [i, bot] of todo.entries()) {
    const name = names.get(bot.id) || bot.id;
    onProgress?.(i, todo.length, name);
    try {
      // Written as it is read: each row goes to where the choice now puts it. `keepOld`: what leaves plugin storage is kept aside there.
      await mutateCharacterRoster(bot.scope, rows => rows, { keepOld: mode === 'lorebook' });
      result.bots++;
    } catch (error) {
      const message = String((error as Error)?.message || error);
      dbg('roster-store.convert', { message: `${name}: ${message}` }, 'warn');
      result.failed.push({ name, message });
    }
  }
  // The shared roster last, as one more: its module entry, or plugin storage.
  onProgress?.(todo.length, todo.length + 1, '전역 캐릭터');
  try { await convertSharedRoster(); result.bots++; }
  catch (error) {
    const message = String((error as Error)?.message || error);
    dbg('roster-store.convert', { message: `전역 캐릭터: ${message}` }, 'warn');
    result.failed.push({ name: '전역 캐릭터', message });
  }
  onProgress?.(todo.length + 1, todo.length + 1, '');
  return result;
}

/**
 * 고아 메모리 정리: what is kept for nobody. `bot`: people kept in plugin storage for a bot that is gone. `folders`:
 * the folders and tile order of one. `copies`: a bot's old lorebook rows that plugin storage's rows stand in front of
 * (left there by a conversion). `old`: rows kept aside when they were written back into the bot.
 */
export interface OrphanItem { kind: 'bot' | 'folders' | 'copies' | 'old'; botId: string; name: string; count: number }
export async function orphanReport(): Promise<{ items: OrphanItem[]; listed: boolean }> {
  const directory = await characterDirectory({ fresh: true });
  // A list that cannot be read, or an empty one (a host not ready), says nothing about who is gone.
  const listed = !!directory?.length, bots = new Map((directory || []).map(row => [row.chaId || row.id, row]));
  const items: OrphanItem[] = [];
  for (const botId of await storedRosterBots()) {
    const kept = await storedRoster(botId), bot = bots.get(botId);
    if (!kept) continue;
    // The shared roster is nobody's bot, never gone: only its old copies are anyone's to clear.
    if (botId === GLOBAL_SCOPE) {
      const copies = await sharedLoreCopy().catch(() => 0);
      if (copies) items.push({ kind: 'copies', botId, name: '전역 캐릭터', count: copies });
      if (kept.old?.length) items.push({ kind: 'old', botId, name: '전역 캐릭터', count: kept.old.length });
      continue;
    }
    if (!bot) { if (listed) items.push({ kind: 'bot', botId, name: botId, count: kept.rows.length }); continue; }
    const copies = await shadowedRosterRows(botId).catch(() => 0);
    if (copies) items.push({ kind: 'copies', botId, name: bot.name || botId, count: copies });
    if (kept.old?.length) items.push({ kind: 'old', botId, name: bot.name || botId, count: kept.old.length });
  }
  if (listed) {
    const data = await loadFolderData();
    for (const botId of new Set([...Object.keys(data.characters), ...Object.keys(data.order || {})])) {
      if (botId !== GLOBAL_SCOPE && !bots.has(botId)) items.push({ kind: 'folders', botId, name: botId, count: (data.characters[botId] || []).length });
    }
  }
  return { items, listed };
}
/** Deletes what the user picked from the report. Who is gone is asked again first: a bot that came back keeps its own. */
export async function cleanOrphans(picked: readonly Pick<OrphanItem, 'kind' | 'botId'>[]): Promise<number> {
  const directory = await characterDirectory({ fresh: true });
  const listed = !!directory?.length, here = new Set((directory || []).map(row => row.chaId || row.id));
  let done = 0;
  for (const item of picked) {
    if (item.kind === 'bot') {
      if (!listed || here.has(item.botId) || item.botId === GLOBAL_SCOPE) continue;
      await saveStoredRoster(item.botId, null); done++;
    } else if (item.kind === 'folders') {
      if (!listed || here.has(item.botId)) continue;
      const data = await loadFolderData();
      delete data.characters[item.botId];
      if (data.order) { delete data.order[item.botId]; if (!Object.keys(data.order).length) delete data.order; }
      await saveFolderData(); done++;
    } else if (item.kind === 'copies') {
      if (item.botId === GLOBAL_SCOPE ? await sharedLoreCopy(true) : await shadowedRosterRows(item.botId, true)) done++;
    } else {
      const kept = await storedRoster(item.botId);
      if (kept?.old?.length) { const { old: _old, ...rest } = kept; await saveStoredRoster(item.botId, rest); done++; }
    }
  }
  return done;
}
