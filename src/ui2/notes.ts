import { promptText } from '../config/prompts';
import { PROMPT_KEYS, RETIRED_PROMPT_KEYS } from '../core/constants';
import { pendingPromptDefaults } from '../services/prompt-revisions';
import type { AuthorNotePreset } from '../domain/tagging/author-note-presets';
import { actions, addStore, read, write } from './store';

/**
 * 프롬프트: the prompt texts and the main tagger note's presets. Both live behind routes, not in the settings
 * object, so they are read once per opening of the window and kept here; rows read them as `prm:<key>`.
 *
 * The presets keep the 1.x rule: 직접 입력 is the reader's own note, kept on its own. Picking a preset only puts
 * that text in the note; picking 직접 입력 again brings their writing back. Typing changes 직접 입력 only while it
 * is the one picked; an edited preset stays a preset until it is saved by name.
 */
export const presetPath = (lite: boolean) => '/v1/author-note-presets' + (lite ? '?lite=1' : '');
const CUSTOM = 'custom';
interface Listing { comic?: Listing; pov?: Listing; second?: { selected: string; text: string }; ok?: boolean; items?: AuthorNotePreset[]; custom?: string; selected?: string }

// Cache the decoded defaults once, outside the shell's frequent redraws.
const defaults = new Map<string, string>();
const shipped = new Map<string, string>();
let pending = new Set<string>();
let restoring = false;
let prompts: Record<string, string> | undefined;
const shared: Record<string, unknown> = {};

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
addStore('ui', {
  get: () => ({...shared, ...active().local, liteNoteComicName: comic.local.noteName, liteNotePovName: pov.local.noteName}),
  set: async patch => {
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'liteNoteComicName' || key === 'liteNotePovName') {
        (key === 'liteNoteComicName' ? comic : pov).local.noteName = value;
        continue;
      }
      const store = ['noteName','noteName2','noteSecond'].includes(key) ? active().local : shared;
      store[key] = value;
    }
  },
});

// Each asynchronous save keeps the mode of the editor that started it.
function editor(lite: boolean, kind?: 'comic' | 'pov') {
  const PRESETS = presetPath(lite);
  const note = kind ? 'lite_' + kind + '_author_note' : lite ? 'lite_author_note' : 'author_note';
  const latestItems = async () => {
    const listing = await ask<Listing>(PRESETS);
    return (kind ? listing[kind] : listing)?.items || [];
  };
  const update = (body: Record<string, unknown>) => ask<Listing>(PRESETS, kind ? { ...body, note: kind } : body);
  const local: Record<string, unknown> = {};
  let rows: AuthorNotePreset[] = [];
  let custom = '';
  let selected = CUSTOM, selected2 = CUSTOM;
  function take(listing: Listing): void {
    const old = rows.find(row => row.id === selected && !row.builtin);
    rows = listing.items || [];
    if (old && prompts && selected === listing.selected && prompts[note] === old.text) {
      prompts[note] = rows.find(row => row.id === selected)?.text ?? prompts[note];
    }
    if (old && prompts && !rows.some(row => row.id === selected)) prompts[note] = listing.custom ?? '';
    selected2 = listing.second?.selected || CUSTOM;
    local.noteSecond = listing.second?.text ?? '';
    local.noteName2 = rows.find(row => row.id === selected2 && !row.builtin)?.name ?? '';
    custom = typeof listing.custom === 'string' ? listing.custom : '';
    selected = rows.some(row => row.id === listing.selected) ? String(listing.selected) : CUSTOM;
    const mine = rows.find(row => row.id === selected && !row.builtin);
    local.noteName = mine ? mine.name : '';
  }

  /** 직접 입력, then the reader's presets, then the examples. */
  const presetOptions = (): [string, string][] => [
    [CUSTOM, '직접 입력'],
    ...rows.filter(row => !row.builtin).map((row): [string, string] => [row.id, `내 프리셋 · ${row.name}`]),
    ...rows.filter(row => row.builtin).map((row): [string, string] => [row.id, `예제 · ${row.name}`]),
  ];
  const presetNow = (second = false): string => second ? selected2 : selected;

  /** Picks a preset: its text goes into the note, and the choice is remembered. */
  async function pickPreset(id: string, second = false): Promise<void> {
    if (second) {
      take(await ask<Listing>(PRESETS, { second: { selected: id } }));
      return;
    }
    const row = rows.find(item => item.id === id);
    selected = row ? id : CUSTOM;
    local.noteName = row && !row.builtin ? row.name : '';
    await write('prm:' + note, row ? row.text : custom);
    await update(kind ? { selected, custom } : { selected });
  }

  /** The note was edited by hand: saved as the note, and as 직접 입력 while that is what is picked. */
  async function noteTyped(text: string, second = false): Promise<void> {
    if (second) {
      local.noteSecond = text;
      await ask(PRESETS, { second: { text } });
      return;
    }
    await write('prm:' + note, text);
    if (selected === CUSTOM) { custom = text; await update({ custom, ...(kind ? { selected } : {}) }); }
    // A stock note can be selected implicitly before its library has ever been saved.
    else if (kind && rows.some(row => row.builtin && row.id === selected)) await update({ selected, custom });
  }

  /** 프리셋으로 저장: the same name overwrites that preset, a new name makes one. 직접 입력 is left alone. */
  async function savePreset(second = false): Promise<string> {
    const name = String((second ? local.noteName2 : local.noteName) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) throw new Error('프리셋 이름을 적어 주세요');
    const saved = (await latestItems()).filter(row => !row.builtin);
    const existing = saved.find(row => row.name === name);
    const id = existing?.id || globalThis.crypto?.randomUUID?.() || `note-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const row = { id, name, text: String((second ? local.noteSecond : prompts?.[note]) ?? '') };
    const next = existing ? saved.map(item => (item.id === id ? row : item)) : [...saved, row];
    take(await update({ items: next, ...(second ? { second: { selected: id } } : { selected: id }) }));
    return existing ? `「${name}」에 덮어썼어요` : `「${name}」로 저장했어요`;
  }

  /** Whether the picked preset is one the reader can delete (their own, not an example or 직접 입력). */
  const presetDeletable = (second = false): boolean => rows.some(row => row.id === presetNow(second) && !row.builtin);

  /** 이 프리셋 삭제: the note goes back to 직접 입력, which was kept as it was. */
  async function deletePreset(second = false): Promise<void> {
    const id = presetNow(second);
    const latest = await latestItems();
    take(await update({ items: latest.filter(row => !row.builtin && row.id !== id) }));
  }

  function changedExample(second = false): AuthorNotePreset | undefined {
    return rows.find(row => row.builtin && row.id === presetNow(second) && differs(second ? String(local.noteSecond) : prompts?.[note], row.text));
  }

  function canRestorePrompts(updatesOnly = false): boolean {
    if (!prompts || restoring) return false;
    for (const [key, text] of defaults) {
      if (key.startsWith('lite_') !== lite || (updatesOnly && !pending.has(key))) continue;
      if (differs(prompts[key], text)) return true;
    }
    // A handwritten note and a saved preset are never candidates for a stock update.
    if (updatesOnly) return lite
      ? (pending.has('lite_pov_author_note') && !!pov.changedExample()) ||
        (pending.has('lite_comic_author_note') && !!comic.changedExample())
      : pending.has('author_note') && [changedExample(),changedExample(true)].some(row => row?.id === 'example-default');
    return !!changedExample() || !!changedExample(true) || (lite && (!!pov.changedExample() || !!comic.changedExample()));
  }

  async function resetAllPrompts(): Promise<void> {
    if (!canRestorePrompts()) return;
    restoring = true;
    try {
      for (const [key, text] of defaults) {
        if (key.startsWith('lite_') === lite && differs(prompts?.[key], text)) await resetPrompt(key);
      }
      // The selected example has its own original, distinct from the shipped author_note.
      if (lite) for (const entry of [pov, comic]) {
        if (entry.changedExample()) await entry.pickPreset(entry.presetNow());
      }
      const example = changedExample();
      if (changedExample(true)) await pickPreset(selected2, true);
      if (example && !await write('prm:' + note, example.text)) throw new Error('예제를 되돌리지 못했어요');
    } finally { restoring = false; }
  }

  return {local, take, changedExample, presetOptions, presetNow, pickPreset, noteTyped, savePreset, presetDeletable, deletePreset, canRestorePrompts, resetAllPrompts};
}

const full = editor(false), lite = editor(true);
const comic = editor(true, 'comic'), pov = editor(true, 'pov');
function active(key?: unknown) {
  if (key === 'prm:lite_comic_author_note' || key === 'liteNoteComicEdit') return comic;
  if (key === 'prm:lite_pov_author_note' || key === 'liteNotePovEdit') return pov;
  return read('card.lite_mode') === true ? lite : full;
}
export const presetOptions = (key?: unknown) => active(key).presetOptions();
export const presetNow = (second = false, key?: string) => active(key).presetNow(second);
export const pickPreset = (id: string, second = false, key?: string) => active(key).pickPreset(id, second);
export const noteTyped = (text: string, second = false, key?: string) => active(key).noteTyped(text, second);
export const savePreset = (second = false, key?: string) => active(key).savePreset(second);
export const presetDeletable = (second = false, key?: string) => active(key).presetDeletable(second);
export const deletePreset = (second = false, key?: string) => active(key).deletePreset(second);
export const canRestorePrompts = () => active().canRestorePrompts();
export const hasPromptUpdate = () => pending.size > 0 && active().canRestorePrompts(true);
export const resetAllPrompts = () => active().resetAllPrompts();

/** One prompt back to the text it shipped with. */
export async function resetPrompt(key: string): Promise<void> {
  const reply = await ask<{ text?: string }>(`/v1/prompts/${encodeURIComponent(key)}/reset`, {});
  const fresh = await ask<{ text?: string }>(`/v1/prompts/${encodeURIComponent(key)}`);
  if (prompts) prompts[key] = String(fresh.text ?? reply.text ?? '');
  pending.delete(key);
}

const differs = (text: string | undefined, shipped: string): boolean =>
  text !== undefined && text.replace(/\r\n/g, '\n') !== shipped.replace(/\r\n/g, '\n');

/** Reads the prompt texts and the presets; `changed` runs when they are in. */
export async function loadNotes(changed: () => void): Promise<void> {
  try {
    const [texts, listing, liteListing] = await Promise.all([ask<{ prompts?: { key: string; text: string }[] }>('/v1/prompts'), ask<Listing>(presetPath(false)), ask<Listing>(presetPath(true))]);
    if (!defaults.size) {
      for (const key of PROMPT_KEYS) {
        if (RETIRED_PROMPT_KEYS.has(key)) continue;
        if (key.endsWith('author_note') && !['author_note','lite_pov_author_note','lite_comic_author_note'].includes(key)) continue;
        const text = promptText(key);
        shipped.set(key, text);
        if (!key.endsWith('author_note')) defaults.set(key, text);
      }
    }
    pending = new Set(await pendingPromptDefaults(shipped).catch(() => []));
    prompts = Object.fromEntries((texts.prompts || []).map(row => [row.key, row.text]));
    full.take(listing);
    lite.take(liteListing);
    comic.take(liteListing.comic || {});
    pov.take(liteListing.pov || {});
    changed();
  } catch { /* the rows stay empty; the next opening asks again */ }
}
