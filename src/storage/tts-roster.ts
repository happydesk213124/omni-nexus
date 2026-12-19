import { risuHost } from '../core/host';
import type { TtsCharacter } from '../core/tts-types';
import { serializeSessionStorage } from './chat-session-store';
import { forgetBots, heldBot, openBotLore } from './current-bot';
import { characterDirectory, directoryWarm } from './character-directory';
import { botStore } from './bot-store';
import { loadFolderData } from './folder-data';

/**
 * A bot's TTS characters live in that bot's own lorebook, next to the
 * illustration roster (`omni.nexus.data.global`): one disabled entry with an
 * empty key, so Risu never injects it and it travels with the bot. Global TTS
 * characters stay in plugin storage.
 *
 * Or, with 저장하는 곳 › 캐릭터 정보 › 플러그인 저장소 (the roster's own choice, `rosterStore`), in plugin storage,
 * one key a bot (bot-store): a new speaker given a voice is that key written, not the whole bot with its chats. What
 * is kept there is the bot's whole list and wins over its lorebook entry (an old copy from then on), read without
 * opening the bot. Back to the lorebooks, it is written into the bot and deleted here.
 */
export const TTS_ROSTER_LORE = 'omni.nexus.tts';
export const ttsBotScope = (characterId: string): string => `bot:${characterId}`;
type Row = Record<string, unknown>;
const object = (v: unknown): Row | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Row : null;
const strings = (v: unknown): boolean => Array.isArray(v) && v.every(s => typeof s === 'string');

interface StoredTts { characters: TtsCharacter[] }
// An emptied list is still a list: it must not hand the lorebook's old copy back.
const kept = botStore<StoredTts>('onx_tts_roster', raw => {
  const data = object(raw);
  return data && Array.isArray(data.characters) && data.characters.every(validTtsCharacter) ? { characters: data.characters as TtsCharacter[] } : null;
});
/** The bots whose TTS characters plugin storage keeps, and how many each (안 쓰는 기억 정리). */
export const storedTtsBots = (): Promise<string[]> => kept.bots();
export async function storedTtsCharacters(characterId: string): Promise<TtsCharacter[] | null> { return (await kept.get(characterId))?.characters ?? null; }
/** Drops what plugin storage keeps for a bot (one that is gone). */
export async function forgetStoredTts(characterId: string): Promise<void> { await kept.update(characterId, () => null); }
/** For tests: forget what was read. */
export function resetTtsRosterCache(): void { kept.reset(); }

export function validTtsCharacter(value: unknown): value is TtsCharacter {
  const c = object(value);
  return !!c && ['id', 'scope', 'name', 'surname', 'givenName', 'voiceKey', 'fishId'].every(k => typeof c[k] === 'string')
    && strings(c.triggers) && strings(c.tags) && strings(c.surnameAliases) && strings(c.givenAliases)
    && ['female', 'male', 'unknown', 'other'].includes(String(c.gender)) && typeof c.fixed === 'boolean' && Number.isFinite(c.gain) && (c.language === undefined || typeof c.language === 'string') && (c.autoGain === undefined || typeof c.autoGain === 'boolean');
}

async function locate(characterId: string): Promise<{ index: number; char: Row } | null> {
  const host = risuHost();
  const read = async (index: number) => {
    const char = object(await host?.getCharacterFromIndex?.(index));
    return char && String(char.chaId || char.id || '') === characterId ? { index, char } : null;
  };
  const current = Number(await host?.getCurrentCharacterIndex?.());
  if (Number.isInteger(current) && current >= 0) { const hit = await read(current); if (hit) return hit; }
  for (const fresh of directoryWarm() ? [false, true] : [false]) {
    const row = (await characterDirectory({ fresh }) || []).find(c => (c.chaId || c.id) === characterId);
    const hit = row ? await read(row.index) : null;
    if (hit) return hit;
  }
  return null;
}
function entry(char: Row): { entries: unknown[]; at: number; rows: TtsCharacter[] } {
  if (char.globalLore != null && !Array.isArray(char.globalLore)) throw new Error('Invalid character lorebook');
  const entries = [...(char.globalLore as unknown[] || [])];
  const hits = entries.map((value, at) => object(value)?.comment === TTS_ROSTER_LORE ? at : -1).filter(at => at >= 0);
  if (hits.length > 1) throw new Error(`Duplicate ${TTS_ROSTER_LORE}`);
  if (!hits.length) return { entries, at: -1, rows: [] };
  const content = String(object(entries[hits[0]!])?.content ?? '').trim();
  if (!content) return { entries, at: hits[0]!, rows: [] };
  let data: Row | null;
  try { data = object(JSON.parse(content)); } catch { data = null; }
  // Corrupt content is left untouched rather than replaced by an empty list.
  if (data?.version !== 1 || !Array.isArray(data.characters) || !data.characters.every(validTtsCharacter)) {
    throw new Error(`TTS 캐릭터 저장 데이터 오류 · ${String(char.name || '')} · ${TTS_ROSTER_LORE} 내용을 읽을 수 없습니다. 원본은 보존했습니다.`);
  }
  return { entries, at: hits[0]!, rows: data.characters as TtsCharacter[] };
}

/** Null when the bot is not in Risu's list (deleted or not yet loaded). */
export async function readBotTtsCharacters(characterId: string): Promise<TtsCharacter[] | null> {
  // Kept in plugin storage: that is the list, and the bot is not opened for it.
  const stored = await kept.get(characterId);
  if (stored) return stored.characters.map(row => ({ ...row, scope: ttsBotScope(characterId) }));
  // A bot someone holds (the chat's context just read it) is the bot: it is not read from Risu a second time.
  const found = heldBot(characterId) ?? await locate(characterId);
  if (!found) return null;
  const scope = ttsBotScope(characterId);
  return entry(found.char).rows.map(row => ({ ...row, scope }));
}

export function writeBotTtsCharacters(characterId: string, rows: readonly TtsCharacter[]): Promise<void> {
  // Same queue as the illustration roster: both rewrite this bot's lorebook.
  return serializeSessionStorage(async () => {
    const scope = ttsBotScope(characterId), next = rows.map(row => ({ ...row, scope }));
    if ((await loadFolderData()).rosterStore === 'plugin') { await kept.update(characterId, () => ({ characters: next })); return; }
    const host = risuHost();
    if (!host?.setCharacterToIndex) throw new Error('Character lorebook writing unavailable');
    const found = await locate(characterId);
    if (!found) throw new Error('TTS 캐릭터를 저장할 Risu 봇을 찾지 못했습니다.');
    const { entries, at, rows: previous } = entry(found.char);
    // Back in the bot (or there already): what plugin storage kept for it goes, only once the lorebook holds it.
    if (JSON.stringify(previous.map(row => ({ ...row, scope }))) === JSON.stringify(next)) { await kept.update(characterId, () => null); return; }
    const value = { ...(at >= 0 ? object(entries[at]) : {}), comment: TTS_ROSTER_LORE, key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0,
      content: JSON.stringify({ version: 1, characterId, characters: next }) };
    if (at < 0) entries.push(value); else entries[at] = value;
    await host.setCharacterToIndex(found.index, { ...found.char, globalLore: entries });forgetBots();
    // Read back to see it took. The open bot's lorebook alone says so (no chat's messages, no asset row come with
    // it); the whole bot was read a second time for this, on every new speaker given a card. Another bot's, or a
    // Risu that cannot give the lorebook alone: the bot, as before.
    const lore = await openBotLore(found).catch(() => null);
    const saved = lore ? entry({ name: found.char.name, globalLore: lore.filter(value => object(value)?.comment === TTS_ROSTER_LORE) }).rows.map(row => ({ ...row, scope })) : await readBotTtsCharacters(characterId);
    if (JSON.stringify(saved) !== JSON.stringify(next)) throw new Error('TTS 캐릭터 로어북 저장 확인에 실패했습니다.');
    await kept.update(characterId, () => null);
  });
}

/**
 * 저장하는 곳 changed: the bots whose TTS characters are not where the choice now puts them. To plugin storage, those
 * whose lorebook holds the entry (a list that cannot say counts as one); back, those plugin storage keeps.
 */
export async function ttsRosterBotsToMove(): Promise<string[]> {
  const stored = await kept.bots();
  if ((await loadFolderData()).rosterStore !== 'plugin') return stored;
  return (await characterDirectory({ fresh: true, roster: true }) || []).filter(row => row.ttsLore !== false && !stored.includes(row.chaId || row.id)).map(row => row.chaId || row.id).filter(Boolean);
}
/** One bot's TTS characters written where the choice now puts them, as they are read. True when it had any to move. */
export async function moveBotTtsCharacters(characterId: string): Promise<boolean> {
  const rows = await readBotTtsCharacters(characterId);
  // Nobody there (or the bot is gone): nothing to keep, and no empty list is made for it.
  if (!rows?.length && !(await kept.get(characterId))) return false;
  await writeBotTtsCharacters(characterId, rows || []);
  return true;
}

export const optimizeVoiceAssignments = () => kept.optimize();
