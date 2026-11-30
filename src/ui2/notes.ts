import { NEW_POV_PRESET_IDS, type AuthorNotePreset } from '../domain/tagging/author-note-presets';
import { actions, addStore, read, write } from './store';

/**
 * 프롬프트: the prompt texts and the main tagger note's presets. Both live behind routes, not in the settings
 * object, so they are read once per opening of the window and kept here; rows read them as `prm:<key>`.
 *
 * The presets keep the 1.x rule: 직접 입력 is the reader's own note, kept on its own. Picking a preset only puts
 * that text in the note; picking 직접 입력 again brings their writing back. Typing changes 직접 입력 only while it
 * is the one picked; an edited preset stays a preset until it is saved by name.
 */
const PRESETS = '/v1/author-note-presets';
const CUSTOM = 'custom';
interface Listing { ok?: boolean; items?: AuthorNotePreset[]; custom?: string; selected?: string }

let prompts: Record<string, string> | undefined;
let rows: AuthorNotePreset[] = [];
let custom = '';
let selected = CUSTOM;
const local: Record<string, unknown> = {};

const ask = async <T>(path: string, body?: unknown): Promise<T> => {
  const reply = await actions()?.request?.(path, body) as (T & { ok?: boolean }) | undefined;
  if (!reply || reply.ok === false) throw new Error('요청에 실패했어요');
  return reply;
};

addStore('prm', {
  get: () => prompts,
  // A prompt is saved by its own route, one text at a time.
  set: async patch => {
    for (const [key, text] of Object.entries(patch)) {
      await ask(`/v1/prompts/${encodeURIComponent(key)}`, { text: String(text ?? '') });
      if (prompts) prompts[key] = String(text ?? '');
    }
  },
});
/** What a sheet holds until its button is pressed (a preset's name being typed): kept here, saved nowhere. */
addStore('ui', { get: () => local, set: async patch => { Object.assign(local, patch); } });

function take(listing: Listing): void {
  rows = listing.items || [];
  custom = typeof listing.custom === 'string' ? listing.custom : '';
  selected = rows.some(row => row.id === listing.selected) ? String(listing.selected) : CUSTOM;
  const mine = rows.find(row => row.id === selected && !row.builtin);
  local.noteName = mine ? mine.name : '';
}

/** Reads the prompt texts and the presets; `changed` runs when they are in. */
export async function loadNotes(changed: () => void): Promise<void> {
  try {
    const [texts, listing] = await Promise.all([ask<{ prompts?: { key: string; text: string }[] }>('/v1/prompts'), ask<Listing>(PRESETS)]);
    prompts = Object.fromEntries((texts.prompts || []).map(row => [row.key, row.text]));
    take(listing);
    changed();
  } catch { /* the rows stay empty; the next opening asks again */ }
}

/** 직접 입력, then the reader's presets, then the examples. */
export const presetOptions = (): [string, string][] => [
  [CUSTOM, '직접 입력'],
  ...rows.filter(row => !row.builtin).map((row): [string, string] => [row.id, `내 프리셋 · ${row.name}`]),
  ...rows.filter(row => row.builtin).map((row): [string, string] => [row.id, `예제 · ${row.name}`]),
];
export const presetNow = (): string => selected;

/** Picks a preset: its text goes into the note, a 내 시점 example switches 내 시점 on, and the choice is remembered. */
export async function pickPreset(id: string): Promise<void> {
  const row = rows.find(item => item.id === id);
  selected = row ? id : CUSTOM;
  local.noteName = row && !row.builtin ? row.name : '';
  await write('prm:author_note', row ? row.text : custom);
  if (NEW_POV_PRESET_IDS.includes(id) && read('card.pov_mode') !== true) await write('card.pov_mode', true);
  await ask(PRESETS, { selected });
}

/** The note was edited by hand: saved as the note, and as 직접 입력 while that is what is picked. */
export async function noteTyped(text: string): Promise<void> {
  await write('prm:author_note', text);
  if (selected === CUSTOM) { custom = text; await ask(PRESETS, { custom }); }
}

/** 프리셋으로 저장: the same name overwrites that preset, a new name makes one. 직접 입력 is left alone. */
export async function savePreset(): Promise<string> {
  const name = String(local.noteName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!name) throw new Error('프리셋 이름을 적어 주세요');
  const saved = ((await ask<Listing>(PRESETS)).items || []).filter(row => !row.builtin);
  const existing = saved.find(row => row.name === name);
  const id = existing?.id || globalThis.crypto?.randomUUID?.() || `note-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const row = { id, name, text: String(prompts?.author_note ?? '') };
  const next = existing ? saved.map(item => (item.id === id ? row : item)) : [...saved, row];
  take({ ...(await ask<Listing>(PRESETS, { items: next.map(item => ({ id: item.id, name: item.name, text: item.text })), selected: id })), custom, selected: id });
  return existing ? `「${name}」에 덮어썼어요` : `「${name}」로 저장했어요`;
}

/** Whether the picked preset is one the reader can delete (their own, not an example or 직접 입력). */
export const presetDeletable = (): boolean => rows.some(row => row.id === selected && !row.builtin);

/** 이 프리셋 삭제: the note goes back to 직접 입력, which was kept as it was. */
export async function deletePreset(): Promise<void> {
  const id = selected;
  const latest = (await ask<Listing>(PRESETS)).items || [];
  take({ ...(await ask<Listing>(PRESETS, { items: latest.filter(row => !row.builtin && row.id !== id).map(item => ({ id: item.id, name: item.name, text: item.text })), selected: CUSTOM })), custom, selected: CUSTOM });
  await write('prm:author_note', custom);
}

/** One prompt back to the text it shipped with. */
export async function resetPrompt(key: string): Promise<void> {
  const reply = await ask<{ text?: string }>(`/v1/prompts/${encodeURIComponent(key)}/reset`, {});
  const fresh = await ask<{ text?: string }>(`/v1/prompts/${encodeURIComponent(key)}`);
  if (prompts) prompts[key] = String(fresh.text ?? reply.text ?? '');
}

/** Every prompt back to its shipped text; the three author's notes are kept, as the 1.x reset keeps them. */
export async function resetAllPrompts(changed: () => void): Promise<void> {
  await ask('/v1/prompts/reset-defaults', { keep_author_note: true });
  await loadNotes(changed);
}
