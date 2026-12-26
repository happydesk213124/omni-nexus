import { worksOf } from '../domain/character/works';
import { cleanText } from '../core/util/text';
import type { ApiResult } from '../core/types';
import { readCharacterLoreText, writeCharacterLoreText } from '../storage/character-roster';
import { noteStoreIsPlugin, saveStoredBotNote, storedBotNote } from '../storage/note-store';
import { CHARACTER_NOTE_LORE, characterNoteSystemContent, parseCharacterNote, serializeCharacterNote } from '../domain/tagging/character-note';

/**
 * 캐릭터 작가의 노트: read and saved through the bot's lorebook (one character write per save), or kept in plugin
 * storage (저장하는 곳 › 노트, storage/note-store: no bot write). Plugin storage's is read first whatever the choice:
 * it is never older than the bot's entry, since a save into the bot takes it away.
 */
async function readNote(characterId: string): Promise<string | null> {
  return await storedBotNote(characterId) ?? readCharacterLoreText(characterId, CHARACTER_NOTE_LORE);
}
async function writeNote(characterId: string, text: string): Promise<void> {
  if (await noteStoreIsPlugin()) { await saveStoredBotNote(characterId, text); return; }
  await writeCharacterLoreText(characterId, CHARACTER_NOTE_LORE, text);
  await saveStoredBotNote(characterId, null);
}
/**
 * 저장하는 곳 › 노트 changed: this bot's note written where the choice now puts it. To plugin storage it is a copy of
 * `inBot` (the bot's entry as the list of bots showed it), unless one is kept there already. False with nothing to move.
 */
export async function moveCharacterNote(characterId: string, inBot = ''): Promise<boolean> {
  const kept = await storedBotNote(characterId);
  if (await noteStoreIsPlugin()) {
    if (kept !== null || !inBot) return false;
    await saveStoredBotNote(characterId, inBot);
    return true;
  }
  if (kept === null) return false;
  await writeNote(characterId, kept);
  return true;
}

export async function getCharacterAuthorNote(query: Record<string, unknown>): Promise<ApiResult> {
  const characterId = cleanText(query.character_id, 200);
  if (!characterId) return { ok: false, error: { code: 'bad_request', message: 'character_id required' } };
  const raw = await readNote(characterId);
  if (raw === null) return { ok: false, error: { code: 'not_found', message: 'Risu 캐릭터를 찾지 못했습니다.' } };
  return { ok: true, character_id: characterId, ...parseCharacterNote(raw) };
}

export async function saveCharacterAuthorNote(body: Record<string, unknown>): Promise<ApiResult> {
  const characterId = cleanText(body.character_id, 200);
  if (!characterId) return { ok: false, error: { code: 'bad_request', message: 'character_id required' } };
  const before = await readNote(characterId);
  if (before === null) return { ok: false, error: { code: 'not_found', message: 'Risu 캐릭터를 찾지 못했습니다.' } };
  // The main note's pick is kept unless the body names it: the note's text is written whole, the pick on its own.
  const previous = parseCharacterNote(before);
  const mainNote2 = body.main_note2 !== undefined ? String(body.main_note2 ?? '') : previous.main_note2 || '';
  const mainNote = body.main_note !== undefined ? String(body.main_note ?? '') : previous.main_note || '';
  const next = serializeCharacterNote({ original_works: worksOf(body.original_works ?? previous.original_works), prefix: String(body.prefix ?? ''), suffix: String(body.suffix ?? ''), preset_id: String(body.preset_id ?? ''), main_note: mainNote, main_note2: mainNote2,
    lite_main_note: String(body.lite_main_note ?? previous.lite_main_note ?? ''),
    lite_main_note2: String(body.lite_main_note2 ?? previous.lite_main_note2 ?? '') });
  // The same text again rewrites nothing.
  if (next !== serializeCharacterNote(previous)) await writeNote(characterId, next);
  return { ok: true, character_id: characterId, ...parseCharacterNote(next) };
}

/** Both main tagger picks apply to every chat unless overridden there. */
export async function readCharacterMainNote(characterId: string) {
  return parseCharacterNote(await readNote(characterId));
}

/** The bot's note for the LLM, or "" when it has none or the bot cannot be read. */
export async function characterNoteLlmContent(characterId: string): Promise<string> {
  if (!characterId) return '';
  try { return characterNoteSystemContent(parseCharacterNote(await readNote(characterId))); }
  catch { return ''; }
}
