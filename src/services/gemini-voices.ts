import type { TtsCharacter, TtsSettings, TtsVoice } from '../core/tts-types';
import { dbg } from '../core/debug';
import { GEMINI_PREBUILT_NAMES, geminiPrebuiltVoices } from '../domain/tts/gemini-voices';
import { englishVoiceTags } from '../domain/tts/voice-words';
import { spreadEvenly, voicePitch } from '../domain/tts/voice-fit';
import { deleteGeminiVoice, designGeminiVoice, geminiReady, listGeminiVoices } from '../providers/tts/gemini';
import { saveTtsData, ttsData, updateTtsSettings } from '../storage/tts-store';

/**
 * Gemini's voices beyond the thirty prebuilt ones (thirty voices over a bot's whole cast is the same few actors again
 * and again): Google's catalog read in by either way in (a key, or a Vertex service account), and a voice of a
 * card's own designed from what the card says of them (voice design: a new voice from a description).
 */
const EMOJI = /\p{Extended_Pictographic}/u;
const GENDER: Record<string, string> = { female: 'female', male: 'male' };
const LANGUAGE: Record<string, string> = { ko: 'ko-KR', ja: 'ja-JP', en: 'en-US' };
/** The language lines are read in: a card's own, else the translation's target, else Korean (the chat's). */
function readLanguage(c?: Pick<TtsCharacter, 'language'>, settings: Pick<TtsSettings, 'translation'> = ttsData().settings): string {
  const read = c?.language && c.language !== 'original' ? c.language : settings.translation.provider !== 'off' ? settings.translation.language : 'ko';
  return String(read || 'ko').toLowerCase().split(/[-_]/)[0] || 'ko';
}
const own = (voice: Pick<TtsVoice, 'fishId'>): boolean => /^voice(key)?_/.test(voice.fishId);
const prebuilt = new Set(GEMINI_PREBUILT_NAMES);
/** The prebuilt voices a rebuilt list starts with: those still on the list (one taken off stays off), or all thirty. */
function prebuiltKept(restore: boolean): TtsVoice[] {
  const there = new Set(ttsData().geminiVoices.map(v => v.fishId));
  return geminiPrebuiltVoices().filter(v => restore || there.has(v.fishId));
}
/**
 * Google refuses to design a voice described as a child's (어린이 → "child"), and the refusal names no field. The same
 * voice asked for by its sound — high-pitched and bright — is made. Korean words for a small child that are not in
 * the word table go the same way.
 */
const CHILD_WORDS = new Set(['child', 'kid', 'toddler', 'baby', '아이', '꼬마', '아기', '유아']);
const CHILD_SOUND = ['high-pitched', 'bright'];
/** A card's traits as a model reads them: English, no emoji, a handful. With none of its own, its Fish voice's. */
function traits(c: Pick<TtsCharacter, 'tags' | 'voiceKey'>): string[] {
  const tags = c.tags.length ? c.tags : ttsData().voices.find(v => v.key === c.voiceKey)?.tags ?? [];
  const words = englishVoiceTags(tags.filter(tag => !EMOJI.test(tag))).flatMap(tag => CHILD_WORDS.has(tag.toLowerCase()) ? CHILD_SOUND : [tag]);
  return [...new Set(words)].filter(tag => tag.length <= 30).slice(0, 6);
}
/**
 * 캐릭터 특징을 말투에: who speaks, in a few words, sent as the style of each of their lines. Two cards given the same
 * voice (more cards than voices) still sound apart; a voice designed for the card needs none, it is them already.
 */
export function geminiPersona(c: Pick<TtsCharacter, 'tags' | 'voiceKey' | 'gender'> | undefined, voiceId: string): string {
  if (!c || own({ fishId: voiceId })) return '';
  const words = traits(c), gender = GENDER[c.gender];
  return words.length ? `${gender ? `${gender} ` : ''}character voice: ${words.join(', ')}` : '';
}
/**
 * What a card's voice is designed from: their gender and traits (in one order, whatever order the card holds them
 * in), and the language they are read in. The description is the voice's name among the designed ones: two cards it
 * comes out the same for speak with one voice.
 */
export function voiceDesignOf(c: TtsCharacter, settings: Pick<TtsSettings, 'translation'> = ttsData().settings): { name: string; description: string; gender?: 'female' | 'male'; language?: string } {
  const words = traits(c).sort(), gender = c.gender === 'female' || c.gender === 'male' ? c.gender : undefined;
  const language = LANGUAGE[readLanguage(c, settings)] ?? LANGUAGE.ko;
  const description = `A distinctive ${gender ? `${gender} ` : ''}voice for a story character${words.length ? `: ${words.join(', ')}` : ''}. Natural and expressive, as a voice actor would play them.`;
  return { name: c.name.slice(0, 80), description, ...(gender ? { gender } : {}), language };
}
/** The designed voice already made for these very traits (and gender), if any. With no traits there is none to share: gender alone would give a whole cast one voice. */
function voiceOfTraits(c: TtsCharacter): TtsVoice | undefined {
  if (!traits(c).length) return undefined;
  const design = voiceDesignOf(c);
  return ttsData().geminiVoices.find(v => own(v) && v.caption === design.description);
}
/** Whether the card speaks with the voice of its traits (with none: a designed voice no other card has). */
function hasTraitVoice(c: TtsCharacter): boolean {
  const voice = c.geminiKey ? ttsData().geminiVoices.find(v => v.key === c.geminiKey) : undefined;
  if (!voice || !own(voice)) return false;
  // (One made for them alone carries their name after the same words: theirs, and kept.)
  return traits(c).length ? !!voice.caption?.startsWith(voiceDesignOf(c).description) : !ttsData().characters.some(other => other.id !== c.id && other.geminiKey === c.geminiKey);
}
/** A bot's people (and the shared ones) not yet speaking with the voice of their traits: who 「캐릭터마다 새 목소리」 gives one. */
export function cardsWithoutOwnVoice(scope: string): TtsCharacter[] {
  return ttsData().characters.filter(c => !c.role && !c.fixed && (c.scope === scope || c.scope === 'global') && !hasTraitVoice(c));
}
/** A shared voice's name in the list: the traits it is the voice of (Korean, as the card shows them). */
const traitName = (c: TtsCharacter): string => [c.gender === 'female' ? '여성' : c.gender === 'male' ? '남성' : '', ...c.tags.filter(tag => !EMOJI.test(tag)).slice(0, 4).sort()].filter(Boolean).join(' · ').slice(0, 80) || c.name.slice(0, 80);
const designing = new Map<string, Promise<{ voice: TtsVoice; sample?: ArrayBuffer; reused?: boolean }>>();
/**
 * The voice of the card's traits, the card's from now on: the one already made for that combination (`reused`), else
 * designed now and kept among the presets under the traits' own name. `fresh`: a new one whatever exists (the
 * sheet's 새로 만들기: this one is theirs alone). One at a time a card; the same combination asked for by two cards
 * at once is made once.
 */
const making = new Map<string, Promise<{ voice: TtsVoice; sample?: ArrayBuffer }>>();
export function designVoiceFor(c: TtsCharacter, fresh = false): Promise<{ voice: TtsVoice; sample?: ArrayBuffer; reused?: boolean }> {
  const running = designing.get(c.id);
  if (running) return running;
  const job = (async () => {
    const design = voiceDesignOf(c), shared = !fresh && traits(c).length > 0, held = shared ? voiceOfTraits(c) : undefined;
    const bind = async (voice: TtsVoice) => { const card = ttsData().characters.find(row => row.id === c.id); if (card) card.geminiKey = voice.key; await saveTtsData(); };
    if (held) { await bind(held); return { voice: held, reused: true }; }
    const inFlight = shared ? making.get(design.description) : undefined;
    if (inFlight) { const first = await inFlight; await bind(first.voice); return { voice: first.voice, reused: true }; }
    const create = designGeminiVoice({ gemini: ttsData().settings.gemini }, shared ? { ...design, name: traitName(c) } : design);
    if (shared) { making.set(design.description, create); void create.catch(() => undefined).finally(() => making.delete(design.description)); }
    // A voice made for one card alone is named by a description of its own: no other card's traits come out as it.
    const made = shared ? await create : await create.then(m => ({ ...m, voice: { ...m.voice, caption: `${design.description} [${c.name}]` } }));
    const data = ttsData(), card = data.characters.find(row => row.id === c.id);
    data.geminiVoices = [...data.geminiVoices.filter(v => v.key !== made.voice.key), { ...made.voice, tags: c.tags.filter(tag => !EMOJI.test(tag)).slice(0, 8) }];
    if (card) card.geminiKey = made.voice.key;
    await saveTtsData();
    return made;
  })().finally(() => designing.delete(c.id));
  designing.set(c.id, job);
  return job;
}
/** A voice designed with no card in mind (the tab's + 목소리 만들기): kept among the presets. */
export async function designVoice(input: { name: string; description: string; gender?: 'female' | 'male' }): Promise<{ voice: TtsVoice; sample?: ArrayBuffer }> {
  const made = await designGeminiVoice({ gemini: ttsData().settings.gemini }, { ...input, language: LANGUAGE[readLanguage()] ?? LANGUAGE.ko });
  const data = ttsData();
  data.geminiVoices = [...data.geminiVoices.filter(v => v.key !== made.voice.key), made.voice];
  await saveTtsData();
  return made;
}
/**
 * A preset taken off the list, a prebuilt one too; a designed voice is let go at Google as well (its place in the
 * project's 200), and the cards that spoke with it read with the default voice. A prebuilt voice taken off stays off
 * (reading the list does not bring it back) until 기본 목록 불러오기; it can still be named as the default voice.
 */
export async function removeGeminiVoice(key: string): Promise<void> { await removeGeminiVoices([key]); }
/** The same for many at once (다중선택 › 삭제): one save. Returns how many left the list. */
export async function removeGeminiVoices(keys: readonly string[]): Promise<number> {
  const data = ttsData(), drop = new Set(keys), gone = data.geminiVoices.filter(v => drop.has(v.key));
  if (!gone.length) return 0;
  // A few at a time: a selection can hold every designed voice (200).
  const made = gone.filter(own);
  for (let i = 0; i < made.length; i += 4) await Promise.all(made.slice(i, i + 4).map(voice => deleteGeminiVoice({ gemini: data.settings.gemini }, voice.fishId).catch(error => dbg('tts.gemini', { message: `목소리 삭제: ${String((error as Error)?.message || error)}` }, 'warn'))));
  data.geminiVoices = data.geminiVoices.filter(v => !drop.has(v.key));
  for (const c of data.characters) if (c.geminiKey && drop.has(c.geminiKey)) delete c.geminiKey;
  await saveTtsData();
  return gone.length;
}
/**
 * The voice list read in: the prebuilt voices first (cards speak with them; those taken off the list stay off,
 * `restore` brings all thirty back), the voices designed here kept, then what the list holds, each once. Kept to `max`: the whole list is saved with the TTS data, and a few thousand rows
 * is a write of half a megabyte every time anything in it changes. The count returned is what the list offered.
 */
export async function loadGeminiVoiceList(language = '', max = 300, restore = false): Promise<number> {
  const data = ttsData(), listed = await listGeminiVoices({ gemini: data.settings.gemini }, language, 1000);
  const keep = [...prebuiltKept(restore), ...data.geminiVoices.filter(own)], have = new Set(keep.map(v => v.fishId));
  const bound = new Set(data.characters.map(c => c.geminiKey).filter(Boolean));
  // A voice a card speaks with stays whatever the new list holds.
  const kept = data.geminiVoices.filter(v => bound.has(v.key) && !have.has(v.fishId));
  for (const v of kept) have.add(v.fishId);
  const fresh = listed.filter(v => !have.has(v.fishId) && !prebuilt.has(v.fishId));
  // What room is left is filled evenly, by gender and pitch: cut off its top, the list is whatever it opens with.
  data.geminiVoices = [...keep, ...kept, ...spreadEvenly(fresh, max - keep.length - kept.length, v => `${v.gender}|${voicePitch(v.tags)}`)];
  await saveTtsData();
  return fresh.length;
}
/**
 * The list as a new install reads it: in the language lines are read in, else the whole catalog (one with no voice
 * so marked), kept to 300 and even by gender and pitch. What was read before goes; the prebuilt, the designed and
 * those a card speaks with stay. `restore` (기본 목록 불러오기): the prebuilt voices taken off the list come back too.
 * Returns how many the list offered.
 */
export async function loadDefaultGeminiVoiceList(settings: Pick<TtsSettings, 'translation'> = ttsData().settings, restore = false): Promise<number> {
  return await loadGeminiVoiceList(readLanguage(undefined, settings), 300, restore) || await loadGeminiVoiceList('', 300, restore);
}
/**
 * The catalog voices read in are let go, back to the list of a new install before it read any: the prebuilt voices
 * still on the list, the voices designed here and those a card speaks with stay. Nothing is asked of Google, and the list is not read
 * again by itself afterwards (목록 불러오기 reads it when wanted). Returns how many went.
 */
export async function clearLoadedGeminiVoices(): Promise<number> {
  const data = ttsData(), bound = new Set(data.characters.map(c => c.geminiKey).filter(Boolean));
  const keep = [...prebuiltKept(false), ...data.geminiVoices.filter(own)], have = new Set(keep.map(v => v.fishId));
  const gone = data.geminiVoices.filter(v => !have.has(v.fishId) && !bound.has(v.key)).length;
  data.geminiVoices = [...keep, ...data.geminiVoices.filter(v => bound.has(v.key) && !have.has(v.fishId))];
  // Else the first line spoken would read the three hundred in again.
  data.settings.gemini = { ...data.settings.gemini, listed: true };
  await saveTtsData();
  return gone;
}
let listing: Promise<void> | undefined;
/**
 * Once, by itself, the first time Gemini is ready to speak: the catalog's voices in the language read (the thirty
 * prebuilt ones are all there is until then). A list that cannot be read is not asked for again by itself (목록
 * 불러오기 still asks).
 */
export function ensureGeminiVoiceList(): Promise<void> {
  const s = ttsData().settings;
  // Through OpenRouter there is no voices list to read (Google's own routes only): the built-in names are used.
  if (s.engine !== 'gemini' || s.gemini.listed || s.gemini.via === 'openrouter' || !geminiReady(s)) return Promise.resolve();
  return listing ??= (async () => {
    await updateTtsSettings({ gemini: { ...ttsData().settings.gemini, listed: true } });
    // In the language read first (a voice of that language reads it as its own); a catalog with none so marked, whole.
    const added = await loadDefaultGeminiVoiceList(s);
    dbg('tts.gemini', { message: `목소리 목록 ${added}개를 불러왔습니다.` });
    if (typeof document !== 'undefined') document.dispatchEvent(new Event('omnitts-library'));
  })().catch(error => { dbg('tts.gemini', { message: `목소리 목록: ${String((error as Error)?.message || error)}` }, 'warn'); }).finally(() => { listing = undefined; });
}
