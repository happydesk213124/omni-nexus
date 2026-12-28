import { normalizePovRatio } from './character/pov-share';
/**
 * ⚡ 빠른 설정: a few answers, turned into the settings they mean. Pure, so the mapping is tested on its
 * own: the sheet reads the current settings into answers, asks, and writes what this returns. Anything
 * not asked about stays as it was (a feature left off is switched off and nothing else of it is touched).
 */
export type QuickFeature = 'image' | 'comic' | 'tts' | 'bgm' | 'sfx' | 'viewer';
export const QUICK_FEATURES: readonly QuickFeature[] = ['image', 'comic', 'tts', 'bgm', 'sfx', 'viewer'];
export type QuickKey = 'naiKey' | 'routerKey' | 'fishKey';
export interface QuickAnswers {
  features: QuickFeature[];
  /** Keys typed in: '' leaves the saved one. One OpenRouter key serves the helper model, JEV and embedding. */
  naiKey: string;
  fishKey: string;
  routerKey: string;
  /** stream: the chat model writes the image tags as it replies (as 그림삽화·아르곤 삽화모듈 do); tagger: the helper model reads the reply after. */
  lite?: boolean;
  keywords?: string;
  tagMode: 'stream' | 'places' | 'keyword' | 'tagger';
  /** The model Omni asks for its own work: Risu's helper (보조) model, its main model, or one of its own on OpenRouter. */
  helper: 'aux' | 'main' | 'custom';
  helperModel: string;
  /** What picks voices, places and music for a scene: JEV, embedding, or the helper model and free guesses. */
  picker: 'jev' | 'embedding' | 'off';
  /** Images per reply: one, one to two, two to three, three to four. */
  images: 1 | 2 | 3 | 4;
  /** With 만화 on: this share of the images are comics (100: all of them, no illustrations). */
  comicShare: 25 | 50 | 75 | 100;
  /** Comic pages carry the lines in speech bubbles. */
  speech: boolean;
  /** 내 시점 (POV): shots through the user's eyes, their hands in frame (card.pov_mode). Asked only when something draws. */
  pov: boolean;
  /** With 내 시점 on: the target share of scenes (card.pov_ratio, domain/character/pov-share.ts). */
  povShare: 25 | 50 | 75 | 100;
  /** The main tagger's author's note: none of ours (선택 안 함), 퀄리티 향상, or the same with the junction / cross-section rules. */
  quality: QuickQuality;
  /** TTS: a new reply is read at once (else only when ▶ is pressed). */
  ttsAuto: boolean;
  /** TTS: narration is read too (else the spoken lines alone). */
  narration: boolean;
  /**
   * TTS: what voice someone new is read in. default: the 48 kinds of 기본 목소리, by the two emoji before the line, no
   * model asked (tts defaultOnly); model: a model picks one from the whole list. An answer from before the question
   * (none) leaves the setting as it is.
   */
  voicePick?: 'default' | 'model';
  /** How an effect word finds its sound: the glossary and then the models, the embedding with the scene alone, or free word matching. */
  sfxMatcher: 'auto' | 'embedding-only' | 'tag';
  /** NAI 버전: the style's 1순위 preset's own (안 씀), V5 or V4.5 for every shot, or the tagging model choosing per shot (card.nai5_only · nai4_only · nai5_first). */
  naiVer?: QuickNaiVer;
}
export type QuickNaiVer = 'preset' | 'v5' | 'v4' | 'auto';
export type QuickQuality = 'off' | 'quality' | 'section';
/** The answer the two saved switches read as: 항상 V5만 wins over the per-scene choice, as routing.ts has it. */
export const quickNaiVerOf = (card: Record<string, unknown>): QuickNaiVer => (card.nai5_only === true ? 'v5' : card.nai4_only === true ? 'v4' : card.nai5_first === true ? 'auto' : 'preset');
export interface QuickPlan {
  settings: { card: Record<string, unknown>; nai?: { api_key: string }; llm?: Record<string, unknown> };
  tts: { enabled: boolean; selector: 'llm' | 'jev' | 'embedding'; autoReply?: boolean; narration?: boolean; defaultOnly?: boolean; fishKey?: string; jevKey?: string };
  sound: { bgmEnabled: boolean; sfxEnabled: boolean; sfxMatcher?: QuickAnswers['sfxMatcher']; embedKey?: string };
  emotion: { enabled: boolean };
  viewer: { bgPick: 'auto' | 'jev' | 'embedding' };
  quality: QuickQuality;
}

/** JEV through OpenRouter, as the TTS model settings fill it in. */
export const JEV_OPENROUTER = { url: 'https://openrouter.ai/api/alpha/decisions', model: 'typesafe/jev-1.13', format: 'openrouter' } as const;
/** The 퀄리티 향상 example's id among the author's note presets. */
export const QUALITY_PRESET_ID = 'example-quality';
/** The author's note preset each answer picks: 퀄리티 향상, and the same with the junction / cross-section rules. */
export const QUALITY_PRESET_IDS: Record<Exclude<QuickQuality, 'off'>, string> = { quality: QUALITY_PRESET_ID, section: 'example-quality-section' };
/** The answer a picked preset reads as: anything but the two (직접 입력, another example, a saved preset) is 선택 안 함. */
export const quickQualityOf = (selected: unknown): QuickQuality => (selected === QUALITY_PRESET_IDS.section ? 'section' : selected === QUALITY_PRESET_IDS.quality ? 'quality' : 'off');
/** A saved answer as one of the three (an older caller's true / false reads as 퀄리티 향상 / 선택 안 함). */
export const quickQuality = (value: unknown): QuickQuality => (value === 'section' ? 'section' : value === 'quality' || value === true ? 'quality' : 'off');

export const QUICK_IMAGES: Record<QuickAnswers['images'], readonly [number, number]> = { 1: [1, 1], 2: [1, 2], 3: [2, 3], 4: [3, 4] };
/** The images-per-reply answer a saved minimum and maximum read as. */
export function quickImagesOf(min: number, max: number): QuickAnswers['images'] {
  const top = Number(max) || 3, low = Number(min) || top;
  return top <= 1 ? 1 : top === 2 ? 2 : top === 3 ? (low <= 1 ? 2 : 3) : 4;
}
/** The comic share nearest a saved ratio. */
export function quickComicShareOf(ratio: number): QuickAnswers['comicShare'] {
  const r = Number(ratio);
  return !Number.isFinite(r) || r <= 0 ? 50 : r >= 88 ? 100 : r >= 63 ? 75 : r >= 38 ? 50 : 25;
}

/** The 내 시점 share nearest a saved ratio (a saved 0 reads as 가끔: turning it on starts small). */
export function quickPovShareOf(ratio: unknown): QuickAnswers['povShare'] {
  const r = normalizePovRatio(ratio);
  return r <= 0 ? 25 : r >= 88 ? 100 : r >= 63 ? 75 : r >= 38 ? 50 : 25;
}

const has = (a: QuickAnswers, feature: QuickFeature) => a.features.includes(feature);
/**
 * 삽화 is the switch for drawing at all; 만화 and 내 시점 are kinds of picture under it, so neither counts with it off.
 * Comics alone are 삽화 on, 만화 on and 그림 중 만화 전부 (100): they used to be 만화 on with 삽화 off, so a saved 100%
 * opened as 삽화 off.
 */
export const quickDraws = (a: QuickAnswers): boolean => has(a, 'image');
export const quickComics = (a: QuickAnswers): boolean => has(a, 'image') && has(a, 'comic');
export const quickSounds = (a: QuickAnswers): boolean => has(a, 'tts') || has(a, 'bgm') || has(a, 'sfx');
/**
 * Something is picked for a scene on its own (a voice, a place, a track): only then does the picker matter. Voices
 * read from 기본 목소리 are picked by nobody.
 */
export const quickPicks = (a: QuickAnswers): boolean => (has(a, 'tts') && a.voicePick !== 'default') || has(a, 'bgm') || has(a, 'sfx') || has(a, 'viewer');

/** The sheet's steps in order; one with nothing to ask (no pictures, no sound) is passed over. */
export type QuickStep = 'features' | 'draw' | 'sound' | 'models' | 'keys' | 'review';
export const QUICK_STEPS: readonly QuickStep[] = ['features', 'draw', 'sound', 'models', 'keys', 'review'];
export function quickStepSkipped(step: QuickStep, a: QuickAnswers): boolean {
  return step === 'draw' ? !quickDraws(a) : step === 'sound' ? !quickSounds(a) : false;
}

/** Which keys the answers call for, and what each is for. One not called for is left alone. */
export interface QuickKeyNeed { key: QuickKey; needed: boolean; why: string }
export function quickKeyNeeds(a: QuickAnswers): QuickKeyNeed[] {
  const draws = quickDraws(a), nai = [draws && (quickComics(a) ? '삽화·만화' : '삽화'), has(a, 'viewer') && '옴니 뷰어 스탠딩'].filter(Boolean);
  const router = [a.helper === 'custom' && '보조 모델', quickPicks(a) && a.picker === 'jev' && 'JEV', (quickPicks(a) && a.picker === 'embedding' || has(a, 'sfx') && a.sfxMatcher === 'embedding-only') && '임베딩'].filter(Boolean);
  return [
    { key: 'naiKey', needed: nai.length > 0, why: nai.join(' · ') },
    { key: 'routerKey', needed: router.length > 0, why: router.join(' · ') },
    { key: 'fishKey', needed: has(a, 'tts'), why: has(a, 'tts') ? 'TTS 음성' : '' },
  ];
}
/** Whether a typed key looks like that service's keys: a hint under the field, never a refusal (formats change). */
export function quickKeyLooksRight(key: QuickKey, value: string): boolean {
  const v = value.trim();
  if (!v) return true;
  return key === 'naiKey' ? /^pst-[\w-]{20,}$/.test(v) : key === 'routerKey' ? /^sk-or-[\w-]{20,}$/.test(v) : /^[a-f\d]{32}$/i.test(v);
}

/**
 * `opened`: the answers the sheet opened with (the settings as they were, read into answers). Three answers are
 * coarser than the settings behind them (2~3장 for a saved 3~3, 반반 for a saved 40%, 자동 for a saved JEV): one left
 * as it opened is not written, so opening the sheet and applying it untouched changes none of them.
 */
export function planQuickSetup(a: QuickAnswers, helper: { endpoint: string; model: string }, opened?: QuickAnswers): QuickPlan {
  const draws = quickDraws(a), [min, max] = QUICK_IMAGES[a.images];
  const kept = (key: 'images' | 'comicShare' | 'sfxMatcher' | 'povShare' | 'naiVer') => !!opened && opened[key] === a[key];
  const card: Record<string, unknown> = { power: draws || quickSounds(a) || has(a, 'viewer'), illustration_enabled: draws };
  if (draws) {
    if(a.tagMode==='keyword' && typeof a.keywords==='string' && a.keywords!==opened?.keywords)card.stream_keywords=a.keywords.trim().slice(0,4000);
    if (typeof a.lite === 'boolean' && a.lite !== opened?.lite) card.lite_mode = a.lite;
    // At 100% (전부) comics are every image, and the tagger is told so.
    const share = kept('comicShare') ? null : a.comicShare;
    Object.assign(card, kept('images') ? {} : { image_min: min, image_max: max },
      opened?.tagMode === a.tagMode && quickDraws(opened) ? {} : {
        stream_timing: a.tagMode === 'tagger' ? 'after' : 'during',
        stream_writer: a.tagMode === 'stream' ? 'main' : 'aux',
        stream_basis: a.tagMode === 'keyword' ? 'keyword' : 'places',
        stream_inline_tags: a.tagMode === 'stream', stream_keywords_enabled: a.tagMode === 'keyword',
        omni_helper_prompt: a.tagMode === 'places',
        ...(a.tagMode === 'tagger' ? {auto_gen_on_reply:true} : {stream_inline_autogen:true}),
      },
      quickComics(a) ? { comic_gen: 'on', ...(share === null ? {} : { comic_gen_ratio: share }), comic_llm_batch: 'with_main', nai5_speech: a.speech } : { comic_gen: 'off' },
      // An answer from before the question (no pov) leaves 내 시점 as it is.
      // Its share, like the comic share, is written only when it was changed (가끔 stands for a saved 30% too).
      typeof a.pov === 'boolean' ? { pov_mode: a.pov, ...(a.pov && a.povShare && !kept('povShare') ? { pov_ratio: a.povShare } : {}) } : {},
      // Both switches on reads as NAI5 항상: left as it opened, neither is written.
      a.naiVer && !kept('naiVer') ? { nai5_only: a.naiVer === 'v5', nai4_only: a.naiVer === 'v4', nai5_first: a.naiVer === 'auto' } : {});
  }
  const router = a.routerKey.trim();
  const llm = a.helper === 'custom'
    ? { source: 'custom', provider: 'openrouter', endpoint: helper.endpoint, model: a.helperModel.trim() || helper.model, ...(router ? { api_key: router } : {}) }
    : { source: a.helper };
  const picks = a.picker === 'off' ? 'llm' : a.picker;
  const embeds = a.picker === 'embedding' || (has(a, 'sfx') && a.sfxMatcher === 'embedding-only');
  return {
    settings: { card, ...(a.naiKey.trim() ? { nai: { api_key: a.naiKey.trim() } } : {}), llm },
    tts: { enabled: has(a, 'tts'), selector: picks, ...(has(a, 'tts') ? { autoReply: a.ttsAuto, narration: a.narration, ...(a.voicePick ? { defaultOnly: a.voicePick === 'default' } : {}) } : {}),
      ...(a.fishKey.trim() ? { fishKey: a.fishKey.trim() } : {}), ...(a.picker === 'jev' && router ? { jevKey: router } : {}) },
    // Embedding through OpenRouter takes JEV's key when it has none of its own: one key, both.
    sound: { bgmEnabled: has(a, 'bgm'), sfxEnabled: has(a, 'sfx'), ...(has(a, 'sfx') && !kept('sfxMatcher') ? { sfxMatcher: a.sfxMatcher } : {}), ...(embeds && router ? { embedKey: router } : {}) },
    emotion: { enabled: has(a, 'viewer') },
    viewer: { bgPick: a.picker === 'off' ? 'auto' : a.picker },
    quality: !draws || a.lite ? 'off' : quickQuality(a.quality),
  };
}

/**
 * About how many tokens a text costs a model: English runs near four characters a token, Hangul near one a
 * syllable. A label's estimate (「약 N 토큰」), never a count to budget by.
 */
export function estimateTokens(text: string): number {
  let ascii = 0, other = 0;
  for (const ch of text) { if (ch.charCodeAt(0) < 128) ascii++; else if (/\S/.test(ch)) other++; }
  return Math.round(ascii / 4 + other * 0.9);
}
