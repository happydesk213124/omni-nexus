import type { TtsCharacter, TtsSettings, TtsVoice, VoiceSlot } from '../core/tts-types';
import { uuid } from '../core/util/text';
import { KIND_SLOTS, slotEmoji, slotGender, slotName, type KindSlot } from '../domain/tts/default-slots';
import { fishVoiceId } from '../domain/tts/library';
import { cloneFishId, localId } from '../services/fish-clones';
import { fetchFishVoice } from '../providers/tts/fish';
import { bindVoice, boundVoiceKey, OWN_ENGINE_NAME, ownVoiceEngine } from '../domain/tts/engine-voice';
import { fishKindFill, saveTtsData, ttsData, ttsEngine, ttsEngineVoices, updateTtsSettings } from '../storage/tts-store';
import type { Item } from './lists';
import { addStore } from './store';

/**
 * 기본 목소리: who speaks a line no voice was chosen for, for the engine in use. A woman's and a man's default (a
 * card's gender picks one; a card of no gender, the woman's), and the narration (the global narrator card's voice under
 * this engine; with Fish, the 나레이션 voice as well). Each engine keeps its own: switching the engine and back finds
 * them as they were left. Chosen the way a character's voice is: a slot's sheet, then a tap on a voice in the list.
 *
 * 기본 목소리만 쓰기 (domain/tts/default-slots.ts): 48 more, one per kind of person (gender, age, manner), shown only
 * while it is on. A speaker with no voice of their own then reads with their kind's; an empty kind, their gender's.
 */
type Engine = TtsSettings['engine'];
export type Slot = VoiceSlot | 'narration';
const BASE: ReadonlyArray<readonly [Slot, string]> = [['female', '여자 기본 목소리'], ['male', '남자 기본 목소리'], ['narration', '나레이션']];
/** Every slot with the words its sheet is titled with (a kind's: 여 · 청년 · 밝은). */
const EVERY: ReadonlyArray<readonly [Slot, string]> = [...BASE, ...KIND_SLOTS.map((slot): readonly [Slot, string] => [slot, slotName(slot)])];
const kindsOn = (): boolean => ready() && ttsData().settings.defaultOnly === true;
/** The slots on show: the three, and the 48 kinds while 기본 목소리만 쓰기 is on. */
export const shownSlots = (): ReadonlyArray<readonly [Slot, string]> => (kindsOn() ? EVERY : BASE);
export const SLOT_ID = 'slot:';
const ready = (): boolean => { try { ttsData(); return true; } catch { return false; } };
const narrator = (): TtsCharacter | undefined => ttsData().characters.find(card => card.role === 'narrator' && card.scope === 'global');

/** A slot by the words a sheet or a row names it with. */
export const slotOf = (label: string): Slot | undefined => EVERY.find(([, name]) => name === label)?.[0];
/** The words a slot's sheet is titled with, by the slot's id (a tile's). */
export const slotLabel = (slot: string): string | undefined => EVERY.find(([one]) => one === slot)?.[1];
/** The tab of the voice list a slot is filled from: 여, 남, or 전체 for the narration. */
export const slotScope = (slot: Slot | undefined): number => (!slot || slot === 'narration' ? 0 : slotGender(slot) === 'female' ? 1 : 2);
/** What reads in an emptied slot's place. */
export const slotEmptied = (slot: Slot): string => (slot === 'narration' || slot === 'female' || slot === 'male' ? '엔진의 기본 목소리로 읽어요' : `${slotName(slotGender(slot))} 목소리로 읽어요`);
/** The voice key a slot holds now ('' for none). */
export function slotKey(slot: Slot): string {
  if (!ready()) return '';
  const engine = ttsEngine();
  if (slot !== 'narration') return ttsData().settings.defaultVoices?.[engine]?.[slot] ?? '';
  const card = narrator();
  return ownVoiceEngine(engine) ? (card ? boundVoiceKey(card, engine) : '') : (card?.voiceKey || ttsData().settings.narrationVoice || '');
}
export function slotVoice(slot: Slot): TtsVoice | undefined {
  const key = slotKey(slot);
  if (!key) return;
  const original = ttsEngineVoices().find(voice => voice.key === key);
  const overlay = ttsData().settings.defaultVoiceDetails?.[ttsEngine()]?.[slot];
  return original ? { ...original, ...(overlay?.key === key ? overlay : {}), fishId: original.fishId } : undefined;
}

export async function saveSlotDetails(slot: Slot, voice: TtsVoice): Promise<void> {
  if (slotKey(slot) !== voice.key) return;
  const { key, name, gender, tags, languages, caption } = voice;
  const all = ttsData().settings.defaultVoiceDetails, engine = ttsEngine();
  await updateTtsSettings({ defaultVoiceDetails: { ...all, [engine]: { ...all?.[engine], [slot]: { key, name, gender, tags, languages, caption } } } });
}
/** What a slot's row shows at its end: the voice's name, or that none is chosen. */
export const slotState = (slot: Slot): string | [string, string] => slotVoice(slot)?.name.split(' · ')[0] ?? ['off', '정하지 않음'];

/** Gives a slot a voice (a key of the engine's list); '' takes it away. */
export async function setSlot(slot: Slot, key: string): Promise<void> {
  const engine: Engine = ttsEngine(), data = ttsData();
  const details = data.settings.defaultVoiceDetails?.[engine];
  if (details && slotKey(slot) !== key) delete details[slot];
  if (slot !== 'narration') {
    const all = { ...(data.settings.defaultVoices ?? {}) }, mine = { ...(all[engine] ?? {}) };
    if (key) mine[slot] = key; else delete mine[slot];
    all[engine] = mine;
    await updateTtsSettings({ defaultVoices: all });
    return;
  }
  const voice = key ? ttsEngineVoices().find(v => v.key === key) ?? null : null, card = narrator();
  if (card) bindVoice(card, voice, engine);
  // Fish: the settings' narration voice too, which a narrator card with none of its own falls back to.
  if (!ownVoiceEngine(engine)) await updateTtsSettings({ narrationVoice: voice?.key ?? '' });
  await saveTtsData();
}

/**
 * A slot filled straight from Fish (its sheet's 가져올 곳): a fish.audio link or a voice id. A voice of the list with that
 * id is taken; one the list has not is put into it first (named by Fish's own record of it, where that can be read),
 * since a slot holds a voice of the list. Says what was done, '' when nothing changed.
 */
let sourceRequest = 0;
export async function slotFromFish(slot: Slot, input: string): Promise<string> {
  if (!ready() || !['fish','irodori','qwen3'].includes(ttsEngine()) || !input.trim()) return '';
  const id = fishVoiceId(input);
  if (!id) throw new Error('Fish 목소리 ID나 fish.audio 링크를 적어 주세요');
  const data = ttsData(), engine = ttsEngine(), before = slotKey(slot);
  const request = ++sourceRequest;
  const target = engine === 'fish' ? id : localId(id);
  if (slotVoice(slot)?.fishId === target) return '';
  const known = ttsEngineVoices().find(one => one.fishId === target);
  let voice: TtsVoice;
  if (known) voice = known;
  else {
    const info = data.voices.find(v => v.fishId === id) ?? await fetchFishVoice(id, data.settings).catch(() => null);
    if (request !== sourceRequest || engine !== ttsEngine() || slotKey(slot) !== before) return '';
    const gender = info?.gender === 'female' || info?.gender === 'male' ? info.gender : slot === 'narration' ? 'unknown' : slotGender(slot);
    voice = { key: uuid(), name: info?.name || `Fish ${id.slice(0, 8)}`, fishId: target, tags: [...(info?.tags ?? [])], gender, folder: '', languages: [...(info?.languages ?? [])] };
    ttsEngineVoices().push(voice);
  }
  await setSlot(slot, voice.key);
  return !known ? `「${voice.name}」 목록에 넣고 이 칸의 목소리로 정했어요` : `「${voice.name}」 이 칸의 목소리로 정했어요`;
}
/** The fish.audio page of the voice a slot holds ('' for none, or another engine's). */
const sourceId = (slot: Slot): string => {
  const id = slotVoice(slot)?.fishId || '';
  return ttsEngine() === 'fish' ? fishVoiceId(id) : cloneFishId(id);
};
export const slotPage = (slot: Slot | undefined): string => { const id = slot && ready() ? sourceId(slot) : ''; return id ? `https://fish.audio/m/${id}/` : ''; };

/**
 * The 기본 목소리 tab of the voice list: one tile per slot, the voice it holds as its words. `find`: the search box,
 * through the slot's name and its voice's (노인: the twelve kinds of that age).
 */
export function slotTiles(find = ''): Item[] {
  const needle = find.trim().toLowerCase();
  return shownSlots().flatMap(([slot, name]): Item[] => {
    const voice = slotVoice(slot), kind = slot !== 'narration' && slot !== 'female' && slot !== 'male';
    // A kind's name without its spaces (여·어린애·보통): spaced, a tile's foot cut the manner off, the one word that
    // tells two tiles apart. A search may be typed either way, or as plain words (여 노인).
    const short = kind ? name.replaceAll(' · ', '·') : name.replace(' 목소리', '');
    if (needle && ![name, short, name.replaceAll(' · ', ' '), voice?.name ?? ''].some(text => text.toLowerCase().includes(needle))) return [];
    // A kind's words in the tile, whole (they wrap there; on a phone the foot cuts even the short name), after the two
    // emoji that lead to it: forty-eight tiles saying 「누르면 골라요」 said nothing.
    const words = kind ? `${slotEmoji(slot as KindSlot)} ${name}` : '';
    const blurb = voice ? [words, voice.name, kind ? '' : voice.tags.slice(0, 4).join(', ')].filter(Boolean).join(' · ') : words || '누르면 목록에서 골라요';
    return [[short, voice ? voice.name.split(' · ')[0]! : '정하지 않음', voice ? '' : '!비어 있음', `${SLOT_ID}${slot}`, '', '', blurb]];
  });
}
/** Whether 프리셋으로 채우기 has anything to do here: Fish speaks (the sample voices are Fish's) and the 48 kinds are on show. */
export const canMakeSlots = (): boolean => kindsOn() && ['irodori', 'qwen3'].includes(ttsEngine());
export const canFillSlots = (): boolean => kindsOn() && ttsEngine() === 'fish';
/**
 * 프리셋으로 채우기: every empty kind takes the nearest of the sample voices still in the list (not switched off, not
 * failing), as domain/tts/default-slots.ts places them. A kind that holds a voice keeps it. Says what it did, and
 * which kinds no sample voice is near enough for (they stay empty: their gender's default reads them).
 */
export async function fillSlotsFromPresets(): Promise<string> {
  if (!kindsOn()) return '「기본 목소리만 쓰기」를 켜면 48칸이 생겨요';
  if (ttsEngine() !== 'fish') return 'Fish Audio 프리셋으로만 채울 수 있어요';
  const data = ttsData(), fill = fishKindFill(data);
  if (!fill) return '목록에 기본 프리셋 목소리가 없어요';
  const { held, filled, left } = fill, count = Object.keys(filled).length;
  if (count) await updateTtsSettings({ defaultVoices: { ...(data.settings.defaultVoices ?? {}), fish: { ...held, ...filled } } });
  const names = left.map(slot => slotName(slot).replaceAll(' · ', ' '));
  const rest = !left.length ? '' : ` · 가까운 프리셋이 없어 비워 둔 칸: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` 외 ${names.length - 4}칸` : ''}`;
  return count ? `${count}칸을 채웠어요${rest}` : left.length ? `더 채울 칸이 없어요${rest}` : '빈 칸이 없어요';
}
/**
 * 목소리 ⋯ › 기본 목소리 › 프리셋: every slot back to the 기본 프리셋 (domain/tts/default-slots.ts, PRESET_SLOTS): the 48
 * kinds, and the woman's, the man's and the narration's with them, since the preset is one set of 51. The ones picked
 * by hand are let go too (asked first, where the button is). A slot whose preset voice is gone from the list takes
 * the nearest sample voice (a kind) or keeps what it holds (the three).
 */
export async function resetSlotsToPresets(): Promise<string> {
  if (!kindsOn()) return '「기본 목소리만 쓰기」를 켜면 48칸이 생겨요';
  if (ttsEngine() !== 'fish') return 'Fish Audio 프리셋으로만 되돌릴 수 있어요';
  const data = ttsData(), fill = fishKindFill(data, true);
  if (!fill) return '목록에 기본 프리셋 목소리가 없어요';
  const fish = { ...fill.held, ...fill.filled };
  if (fill.base.female) fish.female = fill.base.female;
  if (fill.base.male) fish.male = fill.base.male;
  await updateTtsSettings({ defaultVoices: { ...(data.settings.defaultVoices ?? {}), fish } });
  if (fill.base.narration) await setSlot('narration', fill.base.narration);
  const names = fill.left.map(slot => slotName(slot).replaceAll(' · ', ' '));
  return `${Object.keys(fill.filled).length + Object.keys(fill.base).length}칸을 기본 프리셋으로 되돌렸어요${names.length ? ` · 가까운 프리셋이 없어 비워 둔 칸: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` 외 ${names.length - 4}칸` : ''}` : ''}`;
}
/**
 * 기본 목소리 › 내보내기: every slot's voice (the three and the 48 kinds) of the engine in use, with how each reads, as
 * one file. A slot is kept by what its voice is (its id at the engine, its name and words), not by its place in this
 * list, so the file fills the slots on another device too.
 */
const SLOTS_FILE = 'omnitts-default-voices';
export function slotsFile(): string {
  const slots: Record<string, { name: string; fishId: string; gender: string; tags: string[]; languages: string[] }> = {};
  for (const [slot] of EVERY) { const voice = slotVoice(slot); if (voice) slots[slot] = { name: voice.name, fishId: voice.fishId, gender: voice.gender, tags: [...voice.tags], languages: [...(voice.languages ?? [])] }; }
  return JSON.stringify({ kind: SLOTS_FILE, version: 1, engine: ttsEngine(), slots, style: ttsData().settings.defaultVoiceStyle ?? {} }, null, 2);
}
/**
 * 기본 목소리 › 불러오기: the slots become what the file says (a kind the file leaves out is emptied; the narration
 * only when the file has one). A Fish voice the list has not is put into it first. Says what came in.
 */
export async function slotsFromFile(text: string): Promise<string> {
  let file: { kind?: unknown; engine?: unknown; slots?: unknown; style?: unknown };
  try { file = JSON.parse(text) as typeof file; } catch { throw new Error('기본 목소리 파일이 아니에요'); }
  if (!file || file.kind !== SLOTS_FILE || !file.slots || typeof file.slots !== 'object') throw new Error('기본 목소리 파일이 아니에요');
  const engine: Engine = ttsEngine(), data = ttsData();
  if (file.engine !== engine) throw new Error(`다른 엔진의 기본 목소리 파일이에요 · 지금은 ${defaultVoiceEngine()}로 읽고 있어요`);
  const rows = file.slots as Record<string, { name?: unknown; fishId?: unknown; gender?: unknown; tags?: unknown; languages?: unknown }>;
  const words = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);
  const picks: Partial<Record<Slot, string>> = {};
  const details: NonNullable<TtsSettings['defaultVoiceDetails']>[Engine] = {};
  let added = 0, missed = 0;
  for (const [slot] of EVERY) {
    const row = rows[slot], id = typeof row?.fishId === 'string' ? row.fishId.trim() : '';
    if (!id) continue;
    let voice = ttsEngineVoices().find(one => one.fishId === id);
    if (!voice && (engine === 'fish' || ((engine === 'irodori' || engine === 'qwen3') && cloneFishId(id)))) {
      const gender = row!.gender === 'female' || row!.gender === 'male' ? row!.gender : 'unknown';
      voice = { key: uuid(), name: typeof row!.name === 'string' && row!.name.trim() ? row!.name.trim() : `Fish ${id.slice(0, 8)}`, fishId: id, tags: words(row!.tags), gender, folder: '', languages: words(row!.languages) };
      ttsEngineVoices().push(voice); added++;
    }
    if (!voice) { missed++; continue; }
    picks[slot] = voice.key;
    if (typeof row?.name === 'string' && Array.isArray(row.tags)) {
      details[slot] = { key: voice.key, name: row.name, tags: words(row.tags), languages: words(row.languages),
        gender: row.gender === 'female' || row.gender === 'male' ? row.gender : 'unknown' };
    }
  }
  if (!Object.keys(picks).length) throw new Error(missed ? '파일의 목소리가 지금 목록에 하나도 없어요' : '파일에 기본 목소리가 없어요');
  if (added) await saveTtsData();
  const mine: Partial<Record<VoiceSlot, string>> = {};
  for (const [slot] of EVERY) if (slot !== 'narration' && picks[slot]) mine[slot] = picks[slot];
  const patch: Partial<TtsSettings> = { defaultVoices: { ...(data.settings.defaultVoices ?? {}), [engine]: mine } };
  if (file.style && typeof file.style === 'object') patch.defaultVoiceStyle = file.style as NonNullable<TtsSettings['defaultVoiceStyle']>;
  if (picks.narration) await setSlot('narration', picks.narration);
  patch.defaultVoiceDetails = { ...data.settings.defaultVoiceDetails, [engine]: details };
  await updateTtsSettings(patch);
  return `기본 목소리 ${Object.keys(picks).length}칸을 불러왔어요${added ? ` · 목록에 없던 목소리 ${added}개를 넣었어요` : ''}${missed ? ` · 목록에 없어 건너뛴 칸 ${missed}칸` : ''}`;
}
/** How many of Fish's 48 kinds hold a voice: 기본 목소리만 쓰기, switched on the first time, fills them by itself and says how many. */
export const kindsFilled = (): number => (ready() ? KIND_SLOTS.filter(slot => ttsData().settings.defaultVoices?.fish?.[slot]).length : 0);
/** The badge a voice's tile wears for the slots it fills (여 기본, 남 기본, 나레이션; a kind's: 여 · 청년 · 밝은). Past two: the first and how many more. */
export function slotBadge(key: string): string {
  if (!ready()) return '';
  const names = shownSlots().filter(([slot]) => slotKey(slot) === key).map(([slot]) => (slot === 'narration' ? '나레이션' : slotName(slot).replaceAll(' · ', ' ')));
  return names.length > 2 ? `${names[0]} 외 ${names.length - 1}` : names.join(' · ');
}
/** The engine the slots are for, said in the section's title. */
export const defaultVoiceEngine = (): string => (ready() ? (ownVoiceEngine(ttsEngine()) ? OWN_ENGINE_NAME[ttsEngine() as Exclude<Engine, 'fish'>] : 'Fish Audio') : '');

/**
 * A slot's sheet also says how its voice reads: 빠르기, 번역 and (Fish) 목소리 모델, as a character's 이 캐릭터만 does.
 * The woman's, the man's and each kind's are kept in the settings (any engine); the narration's are the global narrator card's own,
 * which is where 1.x kept them. Rows read and write `dfv:<field>` for the slot whose sheet is open.
 */
let openSlot: Slot | undefined;
export const showSlot = (slot: Slot | undefined): void => { openSlot = slot; };
const FIELDS = ['rate', 'language', 'model'] as const;
type Style = { rate?: number; language?: string; model?: string };
function styleOf(slot: Slot): Style {
  if (slot !== 'narration') return ttsData().settings.defaultVoiceStyle?.[slot] ?? {};
  const card = narrator();
  return card ? { rate: card.rate, language: card.language, model: card.model } : {};
}
addStore('dfv', {
  get: () => {
    if (!openSlot || !ready()) return undefined;
    const style = styleOf(openSlot);
    // source: the Fish id of the voice the slot holds (its sheet's 가져올 곳). Written by slotFromFish, not here: a new
    // voice may have to be put in the list first, and what was done is said.
    return { rate: style.rate === undefined ? '' : String(style.rate), language: style.language || '', model: style.model || '', source: sourceId(openSlot) };
  },
  set: async patch => {
    const slot = openSlot;
    if (!slot) return;
    const next: Style = { ...styleOf(slot) };
    for (const field of FIELDS) {
      const value = patch[field];
      if (typeof value !== 'string') continue;
      if (field === 'rate') { if (value === '') delete next.rate; else next.rate = Number(value); }
      else if (value) next[field] = value; else delete next[field];
    }
    if (slot !== 'narration') {
      const all = { ...(ttsData().settings.defaultVoiceStyle ?? {}) };
      if (Object.keys(next).length) all[slot] = next; else delete all[slot];
      await updateTtsSettings({ defaultVoiceStyle: all });
      return;
    }
    const card = narrator();
    if (!card) throw new Error('나레이션 카드가 아직 없어요');
    if (next.rate === undefined) delete card.rate; else card.rate = next.rate;
    card.language = next.language || '';
    if (next.model) card.model = next.model; else delete card.model;
    await saveTtsData();
  },
});
/** 빠르기: 전체 설정대로, the reader's rates, and the one in use if it left the list. */
export function slotRates(): [string, string][] {
  if (!ready()) return [['', '전체 설정대로']];
  const now = openSlot ? styleOf(openSlot).rate : undefined;
  const all = [...new Set([...ttsData().settings.rates, ...(now !== undefined ? [now] : [])])].sort((a, b) => a - b);
  return [['', '전체 설정대로'], ...all.map((rate): [string, string] => [String(rate), `${rate}×`])];
}
/** 번역: the listed languages, and one typed in 1.x if that is what is stored. */
export function slotLanguages(): [string, string][] {
  const base: [string, string][] = [['', '전체 설정대로'], ['original', '안 함'], ['ja', '일본어'], ['en', '영어'], ['ko', '한국어']];
  const now = openSlot && ready() ? styleOf(openSlot).language || '' : '';
  return base.some(([value]) => value === now) ? base : [...base, [now, now]];
}
