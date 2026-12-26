import { AUTHOR_NOTE_PRESETS_KEY, liteNotePresetsKey } from '../core/constants';
import type { ApiResult } from '../core/types';
import { promptText } from '../config/prompts';
import { AUTHOR_NOTE_PRESET_TEXT_LIMIT, authorNotePresetExamples, formerQualityPick, normalizeAuthorNotePresets, noteWordingKey, type AuthorNotePreset } from '../domain/tagging/author-note-presets';
import { psGet, psSet } from '../storage/device-store';
import { getPrompt, setPrompt } from './settings';

const same = (a: string, b: string) => a.replace(/\r\n/g, '\n').trim() === b.replace(/\r\n/g, '\n').trim();
const clipText = (value: unknown) => String(value ?? '').replace(/\r\n/g, '\n').slice(0, AUTHOR_NOTE_PRESET_TEXT_LIMIT);
const clipId = (value: unknown) => String(value ?? '').trim().slice(0, 80);
/** The 직접 입력 entry of the picker: the user's own note, which no pick ever overwrites. */
export const CUSTOM_NOTE_ID = 'custom';

// The two main libraries keep their original storage keys.
type Scope = boolean | 'pov' | 'comic';
const presetKey = (scope: Scope) => typeof scope === 'string' ? liteNotePresetsKey(scope) : AUTHOR_NOTE_PRESETS_KEY + (scope ? '_lite' : '');
const noteKey = (scope: Scope) => typeof scope === 'string' ? 'lite_' + scope + '_author_note' : scope ? 'lite_author_note' : 'author_note';

function examples(lite: Scope = false): AuthorNotePreset[] {
  if (lite === 'comic') return [{ id: 'example-lite-comic', name: '만화 연출 (기본값)', text: promptText(noteKey(lite)), builtin: true }];
  if (lite === 'pov') return [{ id: 'example-lite-pov', name: '내 시점 (기본값)', text: promptText(noteKey(lite)), builtin: true }];
  if (lite) {
    const quality = `1 Goal: striking composition, depth and mood. NAI tries to draw every tag; choose details deliberately.
2 Continuity: maintain pose, position, direction, location and clothing until changed by story or context.
3 MAIN: vary framing and camera angles. Close-up for faces. Specify exact placement (e.g. on bed). Keep shared scene details here.
4 Character tags:
- Preserve registered identity. Infer missing hair color and style from context. Include features appropriate to framing.
- Third-person protagonist watching others → prefer over-the-shoulder. Frontal face-to-face → nearer character: 2::back head::, 2::back view::.
- Register new characters, animals and creatures. Original characters use Danbooru "character (series)" when applicable.
5 Contact: assign complementary actions and clear gaze targets to each character. Keep interactions faithful to the story.
6 Shared positions: specify the exact position in MAIN and maintain it across shots, including close-ups. Keep individual actions in character tags.
7 Structure: distribute images evenly across meaningful moments. Position characters by actual body placement. Keep separate appearances in separate slots.
8 Dynamic scenes → motion blur.
9 Posture: give each depicted character one posture tag: standing, sitting, kneeling, squatting, all fours, or lying + on back/on stomach/on side. Maintain it even in close-ups until changed.
10 Ongoing actions: preserve simultaneous interactions across successive shots until explicitly ended. Keep each participant's role consistent.
11 Heart eyes: "heart-shaped pupils" + detailed expression.`;
    const cutaway = `12 Junction/cross-section: when appropriate, add a dedicated close-up or cutaway inset. Describe its layout, anatomical details and placement directly in MAIN.
- Favor side or slight low angles and simple backgrounds.
- Keep internal anatomy consistent with the depicted interaction.
- Preserve the main composition and continuous action across panels.`;
    return [
      {id:'example-lite-quality', name:'퀄리티 향상 (Lite)', text:quality, builtin:true},
      {id:'example-lite-cutaway', name:'퀄리티 향상 · 단면도 (Lite)', text:quality+'\n'+cutaway, builtin:true},
    ];
  }
  const shipped = promptText('author_note');
  return [...(shipped.trim() ? [{ id: 'example-default', name: '기존 노트 (기본값)', text: shipped, builtin: true }] : []), ...authorNotePresetExamples()];
}

type Second = { selected: string; custom: string; edit?: string };
type Stored = { items: AuthorNotePreset[]; custom: string; selected: string; second?: Second };
export type MainPicks = { main_note?: string; main_note2?: string };

function readSecond(raw: unknown): Second {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { selected: clipId(row.selected) || CUSTOM_NOTE_ID, custom: clipText(row.custom),
    ...(typeof row.edit === 'string' ? { edit: clipText(row.edit) } : {}) };
}

function secondText(second: Second, rows: AuthorNotePreset[]): string {
  if (second.selected === CUSTOM_NOTE_ID) return second.custom;
  return second.edit ?? rows.find(row => row.id === second.selected)?.text ?? second.custom;
}

/**
 * Saved presets, the 직접 입력 text and which entry is picked. A save from before
 * 직접 입력 existed (or none at all) is upgraded once: the note written by hand,
 * else the 「내 기존 노트」 kept on the first run, becomes 직접 입력, so going back
 * to one's own writing is always one pick away.
 */
async function load(lite: Scope = false): Promise<Stored> {
  const raw = await psGet(presetKey(lite));
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  const items = normalizeAuthorNotePresets(raw);
  if (rec && typeof rec.custom === 'string') return { items, ...(rec.second ? { second: readSecond(rec.second) } : {}), custom: clipText(rec.custom), selected: clipId(rec.selected) || CUSTOM_NOTE_ID };
  const note = await getPrompt(noteKey(lite));
  const all = [...items, ...examples(lite)];
  const own = note.trim() && !all.some(row => same(row.text, note)) ? note : '';
  const kept = items.find(row => row.id.startsWith('kept-'));
  const match = all.find(row => same(row.text, note));
  const stored = { items, custom: clipText(own || kept?.text || ''), selected: own || !match ? CUSTOM_NOTE_ID : match.id };
  if (!lite) await psSet(AUTHOR_NOTE_PRESETS_KEY, stored);
  return stored;
}

function shape(stored: Stored, lite: Scope): ApiResult {
  if (typeof lite === 'string') return { ok: true, ...stored, items: [...stored.items, ...examples(lite)] };
  const items = [...stored.items, ...examples(lite)], second = readSecond(stored.second);
  return { ok: true, ...stored, items, second: { ...second, text: secondText(second, items) } };
}

/** Saved presets first, then the shipped ones (read-only, never stored), with 직접 입력 and the pick. */
export async function listAuthorNotePresets(lite = false): Promise<ApiResult> {
  if (!lite) return shape(await load(false), false);
  const [main, comic, pov] = await Promise.all([load(true), load('comic'), load('pov')]);
  return { ...shape(main, true), comic: shape(comic, 'comic'), pov: shape(pov, 'pov') };
}

/**
 * Updates what the body names: `items` (examples sent back are dropped, not stored),
 * `custom` (직접 입력) and `selected`. A bare array is a list of presets.
 */
export async function saveAuthorNotePresets(body: unknown, lite = false): Promise<ApiResult> {
  const kind = body && typeof body === 'object' && 'note' in body ? body.note : undefined;
  return saveLibrary(body, lite && (kind === 'comic' || kind === 'pov') ? kind : lite);
}

async function saveLibrary(body: unknown, lite: Scope): Promise<ApiResult> {
  const current = await load(lite);
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const items = Array.isArray(body) ? body : rec.items;
  const next: Stored = {
    items: items !== undefined ? normalizeAuthorNotePresets(items) : current.items,
    custom: typeof rec.custom === 'string' ? clipText(rec.custom) : current.custom,
    selected: typeof rec.selected === 'string' ? clipId(rec.selected) || CUSTOM_NOTE_ID : current.selected,
  };
  if (current.second) next.second = { ...current.second };
  if (typeof lite === 'boolean' && rec.second && typeof rec.second === 'object') {
    const patch = rec.second as Record<string, unknown>;
    const second = readSecond({ ...current.second, ...patch });
    if ('selected' in patch && !('edit' in patch)) delete second.edit;
    if (typeof patch.text === 'string') {
      if (second.selected === CUSTOM_NOTE_ID) second.custom = clipText(patch.text);
      else second.edit = clipText(patch.text);
    }
    next.second = second;
  }
  if (items !== undefined) {
    const old = current.items.find(row => row.id === current.selected);
    if (old && rec.selected === undefined) {
      const replacement = next.items.find(row => row.id === old.id);
      if (!replacement) next.selected = CUSTOM_NOTE_ID;
      if (!replacement || (old.text !== replacement.text && same(await getPrompt(noteKey(lite)), old.text))) {
        await setPrompt(noteKey(lite), replacement?.text ?? next.custom);
      }
    }
    const second = next.second;
    if (second && current.items.some(row => row.id === second.selected) && !next.items.some(row => row.id === second.selected)) {
      next.second = { selected: CUSTOM_NOTE_ID, custom: second.custom };
    }
  }
  await psSet(presetKey(lite), next);
  return shape(next, lite);
}

// Resolve each slot independently. A deleted chat pick can still inherit a valid bot pick.
export async function mainTaggerNotes(chat: MainPicks = {}, bot: MainPicks = {}, lite = false): Promise<[string, string]> {
  const first = await getPrompt(noteKey(lite));
  const stored = await load(lite).catch(() => null);
  if (!stored) return [first, ''];
  const second = readSecond(stored.second);
  const rows = [...stored.items, ...examples(lite)];
  const resolve = (key: keyof MainPicks, custom: string, fallback: string) => {
    for (const id of [chat[key], bot[key]]) {
      if (!id) continue;
      if (id === CUSTOM_NOTE_ID) return custom;
      const row = rows.find(item => item.id === id);
      if (row) return row.text;
    }
    return fallback;
  };
  return [resolve('main_note', stored.custom, first), resolve('main_note2', second.custom, secondText(second, rows))];
}

/**
 * 퀄리티 향상 was reworded: a note still holding one of its older wordings, letter for letter, takes the wording of
 * now. Only with that example picked, or with no pick recorded yet (a save from before the picker, whose note is then
 * read as that example). 직접 입력 is never touched, nor a note with another pick. Says whether the note was rewritten.
 */
export async function refreshPickedExampleNote(): Promise<boolean> {
  const full = await refreshExample(false);
  const lite = await refreshExample(true);
  return full || lite;
}

const formerLiteQuality = new Map([
  ['257:1oh41nn', 'example-lite-quality'],
  ['371:1rgb3ta', 'example-lite-cutaway'],
  ['655:17dov3v', 'example-lite-cutaway'],
  ['176:115a74v', 'example-lite-quality'],
  ['290:9lq5my', 'example-lite-cutaway'],
  ['574:1omir1z', 'example-lite-cutaway'],
]);

async function refreshExample(lite: boolean): Promise<boolean> {
  const text = await getPrompt(noteKey(lite));
  const previous = lite ? formerLiteQuality.get(noteWordingKey(text)) : formerQualityPick(text);
  if (!previous) return false;
  const raw = await psGet(presetKey(lite));
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  const picked = rec && typeof rec.custom === 'string' ? clipId(rec.selected) || CUSTOM_NOTE_ID : '';
  if (picked && picked !== previous) return false;
  const fresh = examples(lite).find(row => row.id === previous)?.text;
  if (!fresh) return false;
  await setPrompt(noteKey(lite), fresh);
  return true;
}

const backupLibraries = { lite: true, liteComic: 'comic', litePov: 'pov' } as const;
type Backup = Stored & Partial<Record<keyof typeof backupLibraries, Stored>>;

/** Settings files carry the saved presets and picks. Examples ship with the plugin. */
export async function exportAuthorNotePresets(): Promise<Backup> {
  const stored: Backup = await load();
  for (const key of Object.keys(backupLibraries) as (keyof typeof backupLibraries)[]) {
    const scope = backupLibraries[key];
    if (await psGet(presetKey(scope))) stored[key] = await load(scope);
  }
  return stored;
}

/** A file from a version with 직접 입력: restored as it was. */
export async function restoreAuthorNotePresets(raw: unknown, lite: Scope = false): Promise<void> {
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  if (!lite) for (const [key, scope] of Object.entries(backupLibraries)) {
    if (rec[key] && typeof rec[key] === 'object') await restoreAuthorNotePresets(rec[key], scope);
  }
  await saveLibrary({ second: readSecond(rec.second), items: Array.isArray(rec.items) ? rec.items : [], custom: typeof rec.custom === 'string' ? rec.custom : '', selected: typeof rec.selected === 'string' ? rec.selected : CUSTOM_NOTE_ID }, lite);
}

/**
 * A file from before 직접 입력 only carries the note itself. That note is the
 * user's own writing, so it becomes 직접 입력 and is picked; one that is exactly
 * a preset's or example's text picks that entry and leaves 직접 입력 alone.
 */
export async function adoptImportedAuthorNote(): Promise<void> {
  const note = await getPrompt('author_note');
  const stored = await load();
  const match = note.trim() ? [...stored.items, ...examples()].find(row => same(row.text, note)) : undefined;
  await saveAuthorNotePresets(match ? { selected: match.id } : { custom: note, selected: CUSTOM_NOTE_ID });
}
