import type { TtsCharacter, TtsSettings, TtsVoice } from '../core/tts-types';
import { bindVoice, boundVoiceKey, OWN_ENGINE_NAME, ownVoiceEngine } from '../domain/tts/engine-voice';
import { saveTtsData, ttsData, ttsEngine, ttsEngineVoices, updateTtsSettings } from '../storage/tts-store';
import type { Item } from './lists';

/**
 * 기본 목소리: who speaks a line no voice was chosen for, for the engine in use. A woman's and a man's default (a
 * card's gender picks one; a card of no gender, the woman's), and the narration (the global narrator card's voice under
 * this engine; with Fish, the 나레이션 voice as well). Each engine keeps its own: switching the engine and back finds
 * them as they were left. Chosen the way a character's voice is: a slot's sheet, then a tap on a voice in the list.
 */
type Engine = TtsSettings['engine'];
export type Slot = 'female' | 'male' | 'narration';
export const SLOTS: ReadonlyArray<readonly [Slot, string]> = [['female', '여자 기본 목소리'], ['male', '남자 기본 목소리'], ['narration', '나레이션']];
export const SLOT_ID = 'slot:';
const ready = (): boolean => { try { ttsData(); return true; } catch { return false; } };
const narrator = (): TtsCharacter | undefined => ttsData().characters.find(card => card.role === 'narrator' && card.scope === 'global');

/** A slot by the words a sheet or a row names it with. */
export const slotOf = (label: string): Slot | undefined => SLOTS.find(([, name]) => name === label)?.[0];
/** The voice key a slot holds now ('' for none). */
export function slotKey(slot: Slot): string {
  if (!ready()) return '';
  const engine = ttsEngine();
  if (slot !== 'narration') return ttsData().settings.defaultVoices?.[engine]?.[slot] ?? '';
  const card = narrator();
  return ownVoiceEngine(engine) ? (card ? boundVoiceKey(card, engine) : '') : (card?.voiceKey || ttsData().settings.narrationVoice || '');
}
export const slotVoice = (slot: Slot): TtsVoice | undefined => { const key = slotKey(slot); return key ? ttsEngineVoices().find(voice => voice.key === key) : undefined; };
/** What a slot's row shows at its end: the voice's name, or that none is chosen. */
export const slotState = (slot: Slot): string | [string, string] => slotVoice(slot)?.name.split(' · ')[0] ?? ['off', '정하지 않음'];

/** Gives a slot a voice (a key of the engine's list); '' takes it away. */
export async function setSlot(slot: Slot, key: string): Promise<void> {
  const engine: Engine = ttsEngine(), data = ttsData();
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

/** The 기본 목소리 tab of the voice list: one tile per slot, the voice it holds as its words. */
export function slotTiles(): Item[] {
  return SLOTS.map(([slot, name]): Item => {
    const voice = slotVoice(slot);
    return [name.replace(' 목소리', ''), voice ? voice.name.split(' · ')[0]! : '정하지 않음', voice ? '' : '!비어 있음', `${SLOT_ID}${slot}`, '', '', voice ? [voice.name, voice.tags.slice(0, 4).join(', ')].filter(Boolean).join(' · ') : '누르면 목록에서 골라요'];
  });
}
/** The badge a voice's tile wears for the slots it fills (여 기본, 남 기본, 나레이션). */
export function slotBadge(key: string): string {
  if (!ready()) return '';
  const names: Record<Slot, string> = { female: '여 기본', male: '남 기본', narration: '나레이션' };
  return SLOTS.filter(([slot]) => slotKey(slot) === key).map(([slot]) => names[slot]).join(' · ');
}
/** The engine the slots are for, said in the section's title. */
export const defaultVoiceEngine = (): string => (ready() ? (ownVoiceEngine(ttsEngine()) ? OWN_ENGINE_NAME[ttsEngine() as Exclude<Engine, 'fish'>] : 'Fish Audio') : '');
