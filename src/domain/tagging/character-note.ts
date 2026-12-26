import { workFields, workInstruction } from '../character/works';
import { cleanText } from '../../core/util/text.ts';

/**
 * 캐릭터 작가의 노트: a note for every session with one bot, kept in that bot's
 * lorebook beside the roster, as a disabled entry Risu never injects. Text only:
 * outfits belong to each session.
 */
export const CHARACTER_NOTE_LORE = 'omni.nexus.note.character';
const LIMIT = 8000;

/** preset_id: the shared note preset last picked on the 캐릭터 tab, shown again next time. */
/** main_note: the main tagger note preset this bot draws by in every chat (a chat's own pick wins); absent: as set. */
export interface CharacterNote { original_works?: string[]; prefix: string; suffix: string; preset_id: string; main_note2?: string; main_note?: string; lite_main_note?: string; lite_main_note2?: string }

export function parseCharacterNote(raw: unknown): CharacterNote {
  const text = String(raw ?? '').trim();
  if (!text) return { prefix: '', suffix: '', preset_id: '' };
  try {
    const row = JSON.parse(text) as Record<string, unknown>;
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      const lite = cleanText(row.lite_main_note, 80), lite2 = cleanText(row.lite_main_note2, 80);
      const mainNote2 = cleanText(row.main_note2 ?? '', 80), mainNote = cleanText(row.main_note, 80);
      return { ...workFields(row.original_works), prefix: cleanText(row.prefix, LIMIT), suffix: cleanText(row.suffix, LIMIT), preset_id: cleanText(row.preset_id, 120), ...(lite ? {lite_main_note: lite} : {}), ...(lite2 ? {lite_main_note2: lite2} : {}), ...(mainNote ? { main_note: mainNote } : {}), ...(mainNote2 ? { main_note2: mainNote2 } : {}) };
    }
  } catch { /* typed into the lorebook by hand: the whole text leads */ }
  return { prefix: cleanText(text, LIMIT), suffix: '', preset_id: '' };
}

/** Empty when there is nothing to say, so the entry can go. */
export function serializeCharacterNote(note: Partial<CharacterNote>): string {
  const prefix = cleanText(note.prefix, LIMIT), suffix = cleanText(note.suffix, LIMIT), presetId = cleanText(note.preset_id, 120), mainNote2 = cleanText(note.main_note2 ?? '', 80), mainNote = cleanText(note.main_note, 80);
  const lite = cleanText(note.lite_main_note, 80), lite2 = cleanText(note.lite_main_note2, 80);
  const works=workFields(note.original_works);
  return works.original_works || prefix || suffix || mainNote || mainNote2 || lite || lite2 ? JSON.stringify({ version: 1, ...works, prefix, suffix, ...(presetId ? { preset_id: presetId } : {}), ...(lite ? {lite_main_note: lite} : {}), ...(lite2 ? {lite_main_note2: lite2} : {}), ...(mainNote ? { main_note: mainNote } : {}), ...(mainNote2 ? { main_note2: mainNote2 } : {}) }) : '';
}

/** Before the session's own note, which wins where the two disagree. */
export function characterNoteSystemContent(note: Pick<CharacterNote, 'prefix' | 'suffix' | 'original_works'>): string {
  const hints=workInstruction(note.original_works);
  if (!note.prefix && !note.suffix) return hints;
  return [
    '# 캐릭터 작가의 노트', ...(hints ? [hints] : []),
    [note.prefix ? `## 선행\n${note.prefix}` : '', note.suffix ? `## 후행\n${note.suffix}` : ''].filter(Boolean).join('\n\n'),
    '> These instructions apply to every session with this bot. A session\'s own instructions below take precedence.',
  ].join('\n');
}
