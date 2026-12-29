import { visibleQwenVoices } from '../domain/tts/qwen3-presets';
import { geminiPrebuiltVoices } from '../domain/tts/gemini-voices';
import type { TtsCharacter, TtsData, TtsSettings, TtsVoice, VoiceSlot } from '../core/tts-types';
import { TONE_ACCENTS } from '../domain/tts/accent';
import { fillKindSlots, isVoiceSlot, KIND_SLOTS, PRESET_SLOTS, SLOT_GENDERS, seatNewVoices, type KindSlot } from '../domain/tts/default-slots';
import { ownVoiceEngine, ownVoices } from '../domain/tts/engine-voice';
import { irodoriPresetRows } from '../domain/tts/irodori-presets';
import { ttsDefaults, TTS_DEFAULT_EXCLUDES } from '../config/tts-defaults';
import { parseVoiceImport, voicesInFolders } from '../domain/tts/library';
import { botSoundNow } from './bot-sound';
import { ensureTtsRoleCards } from '../domain/tts/identity';
import { compactStore } from './compact-store';
import { settingsWereNew } from './settings-store';
import { isPresetVoice, presetVoiceRows, PRESET_SEED, upgradedPresetTags } from '../domain/tts/voice-words';
import { ttsExcludeTerms } from '../domain/tts/filter';
import { setTtsLineRules } from '../domain/tts/line-rules';
import { readBotTtsCharacters, writeBotTtsCharacters, ttsBotScope, validTtsCharacter } from './tts-roster';

export const TTS_DATA_KEY = 'omnitts.data';
const storage = compactStore(TTS_DATA_KEY, 'tts');
export const optimizeTtsStore = () => saveTail.then(storage.optimize);
let state: TtsData | undefined;
let loading: Promise<TtsData> | undefined;
let saveTail: Promise<void> = Promise.resolve();
const subscribers = new Set<() => void>();
export function subscribeTts(callback: () => void): () => void { subscribers.add(callback); return () => subscribers.delete(callback); }
export function ttsData(): TtsData {
  if (!state) throw new Error('TTS 설정을 아직 불러오지 않았습니다.');
  return state;
}
const ENGINES = new Set<string>(['fish', 'irodori', 'gemini', 'elevenlabs', 'qwen3', 'voicevox']);
export function normalizeTtsSettings(raw: Partial<TtsSettings>): TtsSettings {
  const defaults = ttsDefaults();
  const result = { ...defaults, ...raw, fish: { ...defaults.fish, ...raw.fish }, irodori: { ...defaults.irodori, ...raw.irodori }, llm: { ...defaults.llm, ...raw.llm },
    translation: { ...defaults.translation, ...raw.translation, llm: { ...defaults.translation.llm, ...raw.translation?.llm } },
    jev: { ...defaults.jev, ...raw.jev } };
  for (const field of Object.keys(defaults) as (keyof TtsSettings)[]) if (typeof defaults[field] === 'boolean' && typeof result[field] !== 'boolean') Object.assign(result, { [field]: defaults[field] });
  if (typeof result.excludeText !== 'string') result.excludeText = '';
  result.omitRegex = typeof result.omitRegex === 'string' ? result.omitRegex.slice(0, 4000) : '';
  if (typeof result.jevNote !== 'string') result.jevNote = '';
  // A save from before the note starts with its first line; one emptied since stays empty.
  result.cueNote = typeof raw.cueNote === 'string' ? raw.cueNote.slice(0, 2000) : defaults.cueNote;
  // 화자 이름 숨기기 once hid the emoji before the name as well: a save from then keeps its screen as it was.
  if (typeof raw.hideEmoji !== 'boolean') result.hideEmoji = result.hideName;
  // An empty list is intentional; only older saves inherit the bracket setting.
  if (typeof raw.omitCharacters !== 'string') result.omitCharacters = raw.stripBrackets === false ? '' : defaults.omitCharacters;
  // Older saves predate the default terms. Merge them once; later edits win.
  if (raw.excludeSeed !== 1) {
    const missing = TTS_DEFAULT_EXCLUDES.filter(term => !ttsExcludeTerms(result.excludeText).includes(term));
    if (missing.length) result.excludeText = [result.excludeText.trim(), missing.join(', ')].filter(Boolean).join(', ');
    result.excludeSeed = 1;
  }
  if (typeof result.tone !== 'string') result.tone = '';
  if (!TONE_ACCENTS.includes(result.toneAccent)) result.toneAccent = 'off';
  if (result.bareQuote !== 'always') result.bareQuote = 'narration';
  // Older saves read (작게) to Fish as a delivery tag. Add ( and ) once, and only them; a list
  // emptied on purpose stays empty, and removing them later sticks.
  if (raw.omitSeed !== 1) {
    const missing = result.omitCharacters.trim() ? ['(', ')'].filter(term => !ttsExcludeTerms(result.omitCharacters).includes(term)) : [];
    if (missing.length) result.omitCharacters = [result.omitCharacters.trim(), missing.join(', ')].filter(Boolean).join(', ');
    result.omitSeed = 1;
  }
  if (typeof result.translation.narrationLanguage !== 'string') result.translation.narrationLanguage = '';
  // Google and DeepL once shared one key: switched away and back, the other's empty field wrote over it.
  const translation = result.translation;
  // Read off the save itself: the defaults fill both fields in, which would hide an older save's one key.
  if (typeof raw.translation?.googleKey !== 'string') translation.googleKey = translation.provider === 'google' ? translation.key : '';
  if (typeof raw.translation?.deeplKey !== 'string') translation.deeplKey = translation.provider === 'deepl' ? translation.key : '';
  if (!['llm', 'jev', 'embedding'].includes(result.selector)) result.selector = defaults.selector;
  const clamp = (n: number, min: number, max: number, fallback: number) => Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  result.rate = clamp(result.rate, .25, 4, 1);
  result.skipChars = Math.floor(clamp(result.skipChars, 0, 8000, 1));
  result.volume = clamp(result.volume, 0, 1, .8);
  // Until it is set, narration is as loud as the voice (older saves have none).
  result.narrationVolume = typeof result.narrationVolume === 'number' && Number.isFinite(result.narrationVolume) ? clamp(result.narrationVolume, 0, 1, result.volume) : null;
  // Saved settings from before thought echo keep their original dry playback.
  if (!raw.thoughtEcho || !['off', 'light', 'medium', 'strong'].includes(raw.thoughtEcho)) result.thoughtEcho = 'off';
  result.concurrency = Math.floor(clamp(result.concurrency, 1, 5, 5));
  result.background = Math.floor(clamp(result.background, 1, result.concurrency, 5));
  result.prefetch = Math.floor(clamp(result.prefetch, 0, 50, 50));
  result.cacheMb = Number.isFinite(result.cacheMb) ? Math.max(1, result.cacheMb) : 100;
  result.rates = Array.isArray(result.rates) ? [...new Set(result.rates.filter(v => Number.isFinite(v) && v >= .25 && v <= 4))].sort((a, b) => a - b).slice(0, 32) : defaults.rates;
  if (!result.rates.length) result.rates = defaults.rates;
  if (!['all', 'chat', 'global'].includes(result.characterFilter)) result.characterFilter = 'all';
  if (typeof result.characterFolder !== 'string') result.characterFolder = '*';
  // The preview name was never a real model id; Fish documents it as drama-3.
  if (result.fish.model === 'drama-3-preview') result.fish.model = 'drama-3';
  result.fish = { ...defaults.fish, ...result.fish };
  if (result.fish.via !== 'openrouter') result.fish.via = 'fish';
  if (typeof result.fish.routerKey !== 'string') result.fish.routerKey = '';
  if (!ENGINES.has(result.engine)) result.engine = 'fish';
  // The two local engines of the one-click packs: an address, a voice, one line at a time unless more is set.
  result.qwen3 = { ...defaults.qwen3, ...result.qwen3 };
  if (typeof result.qwen3.url !== 'string') result.qwen3.url = defaults.qwen3.url;
  if (typeof result.qwen3.voice !== 'string') result.qwen3.voice = defaults.qwen3.voice;
  // Older saves always carried Sohee, even when no fallback was selected. Leave slot and card bindings intact.
  if (!raw.qwenVoiceMigrated && result.qwen3.voice.trim() === 'Sohee') result.qwen3.voice = '';
  result.qwenVoiceMigrated = true;
  result.qwen3.model = String(result.qwen3.model) === '0.6b' ? '0.6b' : '1.7b';
  result.qwen3.concurrency = Math.floor(clamp(result.qwen3.concurrency, 1, 5, 1));
  result.voicevox = { ...defaults.voicevox, ...result.voicevox };
  if (typeof result.voicevox.url !== 'string') result.voicevox.url = defaults.voicevox.url;
  if (typeof result.voicevox.voice !== 'string') result.voicevox.voice = '';
  result.voicevox.concurrency = Math.floor(clamp(result.voicevox.concurrency, 1, 5, 1));
  // 기본 목소리: per engine, a voice key for the woman's and the man's default and for each of the 48 kinds; anything else is left out.
  { const raw = result.defaultVoices && typeof result.defaultVoices === 'object' ? result.defaultVoices as Record<string, unknown> : {}, kept: NonNullable<TtsSettings['defaultVoices']> = {};
    for (const engine of ENGINES) { const row = raw[engine] && typeof raw[engine] === 'object' ? raw[engine] as Record<string, unknown> : null; if (!row) continue;
      const pick: Partial<Record<VoiceSlot, string>> = {};
      for (const [slot, key] of Object.entries(row)) if (isVoiceSlot(slot) && typeof key === 'string' && key) pick[slot] = key.slice(0, 200);
      if (Object.keys(pick).length) kept[engine as keyof typeof kept] = pick; }
    if (Object.keys(kept).length) result.defaultVoices = kept; else delete result.defaultVoices; }
  { const raw = result.defaultVoiceStyle && typeof result.defaultVoiceStyle === 'object' ? result.defaultVoiceStyle as Record<string, unknown> : {}, kept: NonNullable<TtsSettings['defaultVoiceStyle']> = {};
    for (const slot of Object.keys(raw).filter(isVoiceSlot)) { const row = raw[slot] && typeof raw[slot] === 'object' ? raw[slot] as Record<string, unknown> : null; if (!row) continue;
      const rate = Number(row.rate), style = { ...(row.rate !== undefined && row.rate !== '' && Number.isFinite(rate) && rate > 0 ? { rate: clamp(rate, 0.25, 4, 1) } : {}), ...(typeof row.language === 'string' && row.language.trim() ? { language: row.language.trim().slice(0, 40) } : {}), ...(typeof row.model === 'string' && row.model.trim() ? { model: row.model.trim().slice(0, 80) } : {}) };
      if (Object.keys(style).length) kept[slot] = style; }
    if (Object.keys(kept).length) result.defaultVoiceStyle = kept; else delete result.defaultVoiceStyle; }
  result.defaultOnly = result.defaultOnly === true; result.defaultOverCard = result.defaultOverCard === true;
  result.eleven = { ...defaults.eleven, ...result.eleven };
  for (const field of ['key', 'model', 'voice'] as const) if (typeof result.eleven[field] !== 'string') result.eleven[field] = defaults.eleven[field];
  if (!result.eleven.model.trim()) result.eleven.model = defaults.eleven.model;
  result.eleven.listed = result.eleven.listed === true; result.eleven.concurrency = Math.floor(clamp(result.eleven.concurrency, 1, 5, 2));
  // 감정 폭: a number from 0 to 1 when chosen; anything else is "the voice's own" (not sent).
  { const st = Number(result.eleven.stability); if (result.eleven.stability == null || result.eleven.stability === '' as unknown || !Number.isFinite(st)) delete result.eleven.stability; else result.eleven.stability = Math.max(0, Math.min(1, st)); }
  result.gemini = { ...defaults.gemini, ...result.gemini };
  for (const field of ['key', 'serviceAccountJson', 'location', 'model', 'voice'] as const) if (typeof result.gemini[field] !== 'string') result.gemini[field] = defaults.gemini[field];
  if (result.gemini.via !== 'vertex' && result.gemini.via !== 'openrouter') result.gemini.via = 'studio';
  result.gemini.persona = result.gemini.persona !== false; result.gemini.assign = result.gemini.assign === 'list' || result.gemini.assign === 'embedding' ? result.gemini.assign : 'design'; result.gemini.listed = result.gemini.listed === true;
  result.gemini.concurrency = Math.floor(clamp(result.gemini.concurrency, 1, 5, 3));
  for (const field of ['url', 'key', 'model', 'voice'] as const) if (typeof result.irodori[field] !== 'string') result.irodori[field] = defaults.irodori[field];
  if (result.irodori.version !== 'v5') result.irodori.version = 'v4';
  if (result.irodori.format !== 'wav') result.irodori.format = 'mp3';
  result.irodori.concurrency = Math.floor(clamp(result.irodori.concurrency, 1, 5, 1));
  if (result.viewerAnchor && (!Number.isFinite(result.viewerAnchor.right) || !Number.isFinite(result.viewerAnchor.top))) result.viewerAnchor = null;
  // The line parser reads its rules from here (every reader of a reply parses it, few of them hold the settings).
  setTtsLineRules(result.omitRegex);
  return result;
}
/** The engine in use; Fish until the data is read (the settings markup is built before the mount reads it). */
export function ttsEngine(): TtsSettings['engine'] { const engine = state?.settings.engine; return engine && ENGINES.has(engine) ? engine : 'fish'; }
/** The voice presets of the engine in use: Fish's library, or Irodori's own. */
export function visibleEngineVoices(): TtsVoice[] {
  return ttsEngine() === 'qwen3' ? visibleQwenVoices(ttsData()) : ttsEngineVoices();
}
export function ttsEngineVoices(): TtsVoice[] { const data = ttsData(); return ownVoiceEngine(data.settings.engine) ? ownVoices(data, data.settings.engine) : data.voices; }
/**
 * Voices the assignment engines may pick from: the folder chosen in the character tab (all voices if it is empty);
 * with Irodori, its presets (they have no folders).
 */
const GEMINI_CANDIDATES = 240;
/** A long preset list as a model is asked it: the least used first, a couple of hundred in all. */
function leastUsed(all: TtsVoice[], keyOf: (c: TtsCharacter) => string | undefined): TtsVoice[] {
  if (all.length <= GEMINI_CANDIDATES) return all;
  const uses = new Map<string, number>();
  for (const c of ttsData().characters) { const key = keyOf(c); if (key) uses.set(key, (uses.get(key) ?? 0) + 1); }
  return all.map((voice, i) => ({ voice, i, used: uses.get(voice.key) ?? 0 })).sort((a, b) => a.used - b.used || a.i - b.i).slice(0, GEMINI_CANDIDATES).map(row => row.voice);
}
export function ttsCandidateVoices(bot = ''): TtsVoice[] {
  // A voice switched off in its list (활성화) is no candidate, whatever the engine and the folders.
  return candidateVoices(bot).filter(voice => !voice.off);
}
function candidateVoices(bot: string): TtsVoice[] {
  if (ttsData().settings.engine === 'irodori') return ttsData().irodoriVoices;
  // ElevenLabs: the account's voices, a few dozen to a few hundred; the same cut as Gemini's when it is long.
  if (ttsData().settings.engine === 'elevenlabs') return leastUsed(ttsData().elevenVoices, c => c.elevenKey);
  if (ttsData().settings.engine === 'qwen3') return visibleQwenVoices(ttsData());
  if (ttsData().settings.engine === 'voicevox') return leastUsed(ttsData().voicevoxVoices, c => c.voicevoxKey);
  // Gemini's list can be hundreds long: a model is asked among the designed ones, then the least used, a couple of
  // hundred in all (the whole list in one prompt is more than it reads well).
  if (ttsData().settings.engine === 'gemini') return leastUsed(ttsData().geminiVoices, c => c.geminiKey);
  const { voices, settings } = ttsData(), folder = settings.characterFolder;
  // The bot's own folders (이 채팅 노트 › 소리 › 쓸 목소리) come before the settings' one: it chose them for its people.
  const own = ttsBotVoices(bot);
  if (own) return own;
  const pool = folder === '*' ? voices : voices.filter(v => v.folder === folder);
  return pool.length ? pool : voices;
}
/**
 * The voice-list voices in a bot's own folders, or null when it chose none (or the engine's voices are not the
 * voice list's: only that list has folders). Read from what bot-sound holds: loadBotSound() comes first.
 */
export function ttsBotVoices(bot: string): TtsVoice[] | null {
  if (!bot || ttsEngine() !== 'fish') return null;
  return voicesInFolders(ttsData().voices, botSoundNow(bot));
}
/** The bot some cards belong to (`bot:<id>`), '' when they are all shared ones. */
export const ttsBotOf = (cards: ReadonlyArray<{ scope: string }>): string => cards.map(card => card.scope).find(scope => scope.startsWith('bot:'))?.slice(4) || '';
/**
 * Gemini's presets as saved; none saved (an older save, or every one removed), the prebuilt ones: Gemini speaks with
 * them whatever a list holds.
 */
function geminiPresetRows(raw: unknown): TtsVoice[] {
  const rows = listedPresetRows(raw);
  return rows.length ? rows : geminiPrebuiltVoices();
}
/** Presets read from a service's voice list (Gemini's, ElevenLabs's): a preset's fields and the languages it speaks. */
function listedPresetRows(raw: unknown): TtsVoice[] {
  return irodoriPresetRows(raw).map((row, i) => { const langs = (raw as Array<{ languages?: unknown }>)[i]?.languages; return Array.isArray(langs) ? { ...row, languages: langs.filter((l): l is string => typeof l === 'string').slice(0, 8) } : row; });
}
export function loadTtsData(): Promise<TtsData> {
  if (state) return Promise.resolve(state);
  if (loading) return loading;
  loading = (async () => {
    const raw: unknown = await storage.load();
    if (raw == null || raw === '') {
      const settings = ttsDefaults();
      if (!settingsWereNew()) settings.thoughtEcho = 'off';
      state = { version: 1, settings, voices: parseVoiceImport(presetVoiceRows()), folders: [], characters: [], irodoriVoices: [], geminiVoices: geminiPrebuiltVoices(), elevenVoices: [], qwen3Voices: [], voicevoxVoices: [] };
    } else {
      const value = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<TtsData>;
      if (value.version !== 1 || !value.settings || !Array.isArray(value.voices) || !Array.isArray(value.characters) || !Array.isArray(value.folders)) throw new Error('TTS 저장 데이터 형식을 확인할 수 없습니다. 원본은 변경하지 않았습니다.');
      const strings = (v: unknown): boolean => Array.isArray(v) && v.every(s => typeof s === 'string');
      if (!value.voices.every(v => v && typeof v.key === 'string' && typeof v.name === 'string' && typeof v.fishId === 'string' && strings(v.tags) && ['female','male','unknown'].includes(v.gender) && typeof v.folder === 'string') ||
          !value.characters.every(validTtsCharacter) || !strings(value.folders)) throw new Error('TTS 목록 데이터가 손상되어 읽을 수 없습니다. 원본은 변경하지 않았습니다.');
      // 1.2.0 scoped characters to one chat. They now belong to the bot and
      // move into its lorebook the first time that bot is opened.
      const characters = value.characters.map(c => { const bot = legacyChatBot(c.scope); return bot ? { ...c, scope: ttsBotScope(bot) } : c; });
      // A sample voice still on the tags it first shipped with takes the finer ones (age, pitch, timbre).
      const voices = value.voices.map(row => { const tags = upgradedPresetTags(row); return tags === row.tags ? row : { ...row, tags }; }).map(voice => {
        const error = voice.error;
        if (!error || Number.isInteger(error.count) && error.count > 0 && Number.isFinite(error.lastAt) && error.lastAt >= 0 && Number.isInteger(error.status) && error.status >= 400 && error.status <= 599) return voice;
        const clean = { ...voice }; delete clean.error; return clean;
      });
      const settings = normalizeTtsSettings(value.settings);
      // Sample voices that came after this list was made (the elders) join it once; one deleted since stays deleted.
      const have = new Set(voices.map(voice => voice.fishId.toLowerCase())), later = presetVoiceRows(Number(value.settings.presetSeed) || 0).filter(row => !have.has(row.id.toLowerCase()));
      if (later.length) {
        const added = parseVoiceImport(later), held = settings.defaultVoices?.fish;
        if (held) settings.defaultVoices = { ...settings.defaultVoices, fish: seatNewVoices(held, added, voices.filter(voice => isPresetVoice(voice.fishId))) };
        voices.push(...added);
      }
      settings.presetSeed = PRESET_SEED;
      state = { version: 1, settings, voices, characters, folders: value.folders, irodoriVoices: irodoriPresetRows(value.irodoriVoices), geminiVoices: geminiPresetRows(value.geminiVoices), elevenVoices: listedPresetRows(value.elevenVoices), qwen3Voices: listedPresetRows(value.qwen3Voices), voicevoxVoices: listedPresetRows(value.voicevoxVoices) };
    }
    state.characters = ensureTtsRoleCards(state.characters, 'global', state.voices, state.settings.narrationVoice, state.settings.translation.narrationLanguage);
    // Remember the new-install choice across restarts, even if only picture settings are saved.
    if (raw == null && settingsWereNew()) await saveTtsData();
    return state;
  })().finally(() => { loading = undefined; });
  return loading;
}
function legacyChatBot(scope: string): string {
  if (!scope.startsWith('[')) return '';
  try { const ids: unknown = JSON.parse(scope); return Array.isArray(ids) && typeof ids[0] === 'string' ? ids[0] : ''; } catch { return ''; }
}
// Bots whose lorebook was read: their rows are written there, not to plugin storage.
const loadedBots = new Map<string, string>(), botLoads = new Map<string, Promise<void>>();
export function ensureBotTtsCharacters(characterId: string): Promise<void> {
  if (!characterId) return Promise.resolve();
  const running = botLoads.get(characterId); if (running) return running;
  const task = (async () => {
    const data = await loadTtsData(), scope = ttsBotScope(characterId);
    const stored = await readBotTtsCharacters(characterId);
    if (!stored) { botLoads.delete(characterId); return; }
    const legacy = data.characters.filter(c => c.scope === scope && !stored.some(row => row.id === c.id));
    data.characters = [...data.characters.filter(c => c.scope !== scope), ...stored, ...legacy];
    loadedBots.set(characterId, JSON.stringify(stored));
    await saveTtsData();
  })();
  botLoads.set(characterId, task);
  task.catch(() => { if (botLoads.get(characterId) === task) botLoads.delete(characterId); });
  return task;
}
export function saveTtsData(): Promise<void> {
  const data = ttsData();
  const characters = data.characters.filter(c => !(String(c.scope).startsWith('bot:') && loadedBots.has(String(c.scope).slice(4))));
  const persist = storage.snapshot({ ...data, characters });
  for (const subscriber of subscribers) subscriber();
  const result = saveTail.catch(() => {}).then(async () => {
    // Lorebooks first: a bot's legacy rows leave plugin storage only after its
    // lorebook holds them.
    for (const [id, written] of loadedBots) {
      const rows = ttsData().characters.filter(c => c.scope === ttsBotScope(id)), json = JSON.stringify(rows);
      if (json === written) continue;
      await writeBotTtsCharacters(id, rows); loadedBots.set(id, json);
    }
    await persist();
  });
  saveTail = result;
  return result;
}
/** How loud a line of this kind plays: narration at its own level once set, everything else (and it until then) at the voice's. */
export const ttsVolumeOf = (s: Pick<TtsSettings, 'volume' | 'narrationVolume'>, kind?: string): number => kind === 'narration' && s.narrationVolume !== null ? s.narrationVolume : s.volume;
/**
 * 빈 칸 채우기's work: Fish's empty kinds, each with the sample voice the 기본 프리셋 gives it (PRESET_SLOTS), and where
 * that one is gone from the list (or switched off, or failing) the nearest sample voice still in it, as
 * domain/tts/default-slots.ts places them. `held`: what the kinds hold now; a slot whose voice left the list is empty
 * on screen, and is filled as one. `base`: the preset's own voices for the woman's, the man's and the narration's
 * slot, for the caller to place or not. null: the list has no sample voice.
 */
export function fishKindFill(data: TtsData, anew = false): { held: Partial<Record<VoiceSlot, string>>; filled: Partial<Record<KindSlot, string>>; left: KindSlot[]; base: Partial<Record<'female' | 'male' | 'narration', string>> } | null {
  const held = { ...(data.settings.defaultVoices?.fish ?? {}) };
  // anew (기본 목소리 › 프리셋): every kind is placed again, the ones picked by hand too.
  for (const slot of KIND_SLOTS) if (anew || (held[slot] && !data.voices.some(voice => voice.key === held[slot]))) delete held[slot];
  const usable = data.voices.filter(voice => voice.fishId && isPresetVoice(voice.fishId) && !voice.off && !voice.error);
  const samples = usable.filter(voice => voice.gender === 'female' || voice.gender === 'male');
  if (!samples.length) return null;
  const own = (slot: VoiceSlot | 'narration'): string | undefined => { const id = PRESET_SLOTS[slot]; return id ? usable.find(voice => voice.fishId.toLowerCase() === id)?.key : undefined; };
  const set: Partial<Record<KindSlot, string>> = {}, base: Partial<Record<'female' | 'male' | 'narration', string>> = {};
  for (const slot of KIND_SLOTS) { const key = held[slot] ? undefined : own(slot); if (key) set[slot] = key; }
  for (const slot of ['female', 'male', 'narration'] as const) { const key = own(slot); if (key) base[slot] = key; }
  const near = fillKindSlots(samples, { ...held, ...set });
  return { held, filled: { ...set, ...near.filled }, left: near.left, base };
}
export function updateTtsSettings(patch: Partial<TtsSettings>): Promise<void> {
  const data = ttsData(), was = data.settings.defaultOnly === true;
  data.settings = normalizeTtsSettings({ ...data.settings, ...patch });
  // 기본 목소리만 쓰기 switched on with no kind filled (the first time: the 48 are not on show before): they fill
  // themselves, as 빈 칸 › 프리셋으로 채우기 would. Later the kinds are the reader's: one emptied stays empty. Settings
  // brought in whole (a backup, a transfer) carry their own kinds, and are kept as they are.
  if (!was && data.settings.defaultOnly && !('defaultVoices' in patch)) {
    const fill = fishKindFill(data);
    if (fill && !KIND_SLOTS.some(slot => fill.held[slot]) && Object.keys(fill.filled).length) {
      // The woman's and the man's too while nobody has chosen them: an empty kind falls back to them. The narration is
      // left alone here: this switch is about who speaks, and it is asked for outright (목소리 ⋯ › 기본 목소리 › 프리셋).
      const fish = { ...fill.held, ...fill.filled };
      for (const slot of SLOT_GENDERS) if (!fish[slot] && fill.base[slot]) fish[slot] = fill.base[slot];
      data.settings.defaultVoices = { ...data.settings.defaultVoices, fish };
    }
  }
  return saveTtsData();
}
