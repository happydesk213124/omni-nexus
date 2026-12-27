import { baseExpression, EMOTION_EXCLUDE_DEFAULT, NUDE_COSTUME } from '../domain/emotion/emotions';
import { compactStore } from './compact-store';

/**
 * TTS · 감정 에셋: settings, the faces each TTS character has shown, and the
 * sprites Omni made. The images themselves are the bot's character assets.
 */
export const EMOTION_DATA_KEY = 'omniemotion.data';
const storage = compactStore(EMOTION_DATA_KEY, 'faces');
export const optimizeEmotionStore = () => saveTail.then(storage.optimize);
export type EmotionFamily = 'v5' | 'v4';
export interface EmotionSettings {
  /** Sprites are looked up and shown (the viewer); off, nothing is read or made. */
  enabled: boolean;
  popup: boolean;
  /** Images already in the bot (its assets, emotion images, enabled modules) come first. */
  useExisting: boolean;
  /** A face the viewer needs and nobody has is made in the background. */
  autoGenerate: boolean;
  /** The place each reply opens in becomes a background with nobody in it (the viewer's stage). */
  placeBackgrounds: boolean;
  /** 배경 그림 프리셋: 'bot' the preset the bot draws with (its tags, negative and sampler), 'none' only the background's own tags. */
  bgPreset: 'bot' | 'none';
  /** 배경 선행 태그: before the place's tags in every background. Empty: none (the place's tags alone). */
  bgPrefix: string;
  family: EmotionFamily;
  /** NAI V5 effort for faces: the illustration settings', or its own (medium: faster, uses less). */
  effort: 'follow' | 'high' | 'medium';
  width: number;
  height: number;
  prefix: string;
  suffix: string;
  /** 이 태그가 들어가면 빼기: taken out of the preset and the looks, never out of `prefix` and `suffix`. Empty: nothing is. */
  excludeTags: string;
  /** 무기/기타 태그 빼기: the roster's accessories stay out of a standing portrait. */
  dropAccessories: boolean;
  pose: string;
  /** V5 only: a transparent background instead of a white one. */
  transparent: boolean;
  /**
   * 자동 누끼: a face drawn on a plain background (V4·V4.5, or V5 with 투명 배경 off) has it taken away before it is
   * saved. One drawn transparent (V5) is saved as it comes: never read at all.
   */
  autoCutout: boolean;
  cutoutTolerance: number;
  /**
   * 코스튬별 에셋: a cue naming a costume (`이름_2`) shows that costume's faces, and the writer is asked to name
   * it. Only with streaming tags and costumes on (the writer sees the costume list then).
   */
  costumes: boolean;
  /**
   * 기본 nude: everyone has a nude costume besides theirs (`이름_nude`, the default one's looks with the clothes and the
   * 무기/기타 left out), and the writer is asked to name it while they are naked. Only with streaming tags (the writer
   * sees the rule then). Whoever is written as under 18 (underage.ts) is never drawn in it (nudeForbidden).
   */
  nude: boolean;
  /** 천박모드: every face shown is the nude one, whatever costume a line names, and no other costume's is drawn. Nobody under 18 likewise. */
  nudeAll: boolean;
  /** Base face → its tags, where the user changed them. */
  faceTags: Record<string, string>;
  /** More words → a base face (`pouting` → `sad`). */
  words: Record<string, string>;
}
/**
 * A sprite Omni saved. `registered`: it is in the bot's asset list (writes wait for a reply to end). `costume`: not the
 * default one's. `from`: the picture it is with its background taken (a bot asset, or the face before), for 원본.
 */
export interface EmotionMade { bot: string; person: string; face: string; name: string; path: string; registered: boolean; at: number; costume?: number; from?: string }
/**
 * checked: the bot's own pictures 자동 누끼 has looked at already (their paths), each once: taken (its copy is Omni's
 * face now, and 지우기 on that copy leaves the bot's as it is) or left (see-through already, no one colour behind).
 */
export interface EmotionData { settings: EmotionSettings; seen: Record<string, string[]>; made: EmotionMade[]; checked: string[] }

/** What every background began with before it was a setting: nobody in it, and a wide place. */
export const BG_PREFIX_DEFAULT = '2::no humans::, scenery, wide shot, detailed background';
export const emotionDefaults = (): EmotionSettings => ({
  enabled: true, popup: false, useExisting: true, autoGenerate: true, placeBackgrounds: true, bgPreset: 'bot', bgPrefix: BG_PREFIX_DEFAULT, family: 'v5', effort: 'follow', width: 832, height: 1216,
  prefix: '', suffix: '', excludeTags: EMOTION_EXCLUDE_DEFAULT, dropAccessories: false, pose: '', transparent: true, autoCutout: true, cutoutTolerance: 12, costumes: false, nude: false, nudeAll: false, faceTags: {}, words: {},
});

let state: EmotionData | undefined;
let loading: Promise<EmotionData> | undefined;
let saveTail: Promise<void> = Promise.resolve();
const subscribers = new Set<() => void>();
export function subscribeEmotion(callback: () => void): () => void { subscribers.add(callback); return () => subscribers.delete(callback); }
export const emotionReady = (): boolean => !!state;
export const defaultCutoutTolerance = (): number => state?.settings.cutoutTolerance ?? emotionDefaults().cutoutTolerance;
export function emotionData(): EmotionData {
  if (!state) throw new Error('감정 에셋 설정을 아직 불러오지 않았습니다.');
  return state;
}

const text = (v: unknown, max: number): string => typeof v === 'string' ? v.slice(0, max) : '';
const record = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const size = (v: unknown, fallback: number): number => {
  const n = Math.round(Number(v) / 64) * 64;
  return Number.isFinite(n) && n >= 512 && n <= 1600 ? n : fallback;
};
export function normalizeEmotionSettings(raw: unknown): EmotionSettings {
  const d = emotionDefaults(), r = record(raw);
  const strings = (v: unknown, keep: (key: string, value: string) => boolean) => Object.fromEntries(Object.entries(record(v))
    .map(([k, value]) => [k.normalize('NFKC').toLowerCase().trim().slice(0, 40), text(value, 400).trim()] as const)
    .filter(([k, value]) => k && value && keep(k, value)).slice(0, 200));
  return {
    enabled: r.enabled !== false, popup: r.popup === true, useExisting: r.useExisting !== false, autoGenerate: r.autoGenerate !== false, placeBackgrounds: r.placeBackgrounds !== false,
    bgPreset: r.bgPreset === 'none' ? 'none' : 'bot', bgPrefix: typeof r.bgPrefix === 'string' ? text(r.bgPrefix, 2000) : d.bgPrefix,
    family: r.family === 'v4' ? 'v4' : 'v5', effort: r.effort === 'high' || r.effort === 'medium' ? r.effort : 'follow', width: size(r.width, d.width), height: size(r.height, d.height),
    prefix: text(r.prefix, 2000), suffix: text(r.suffix, 2000), excludeTags: typeof r.excludeTags === 'string' ? text(r.excludeTags, 2000) : d.excludeTags, dropAccessories: r.dropAccessories === true, pose: text(r.pose, 600), transparent: r.transparent !== false, autoCutout: r.autoCutout !== false, costumes: r.costumes === true,
    cutoutTolerance: typeof r.cutoutTolerance === 'number' && Number.isFinite(r.cutoutTolerance)
      ? Math.max(0, Math.min(100, Math.round(r.cutoutTolerance))) : d.cutoutTolerance,
    nude: r.nude === true, nudeAll: r.nudeAll === true,
    faceTags: strings(r.faceTags, () => true), words: strings(r.words, (_k, value) => !!baseExpression(value)),
  };
}
export function normalizeEmotionData(raw: unknown): EmotionData {
  const r = record(raw);
  const seen = Object.fromEntries(Object.entries(record(r.seen)).map(([id, faces]) => [id.slice(0, 120),
    [...new Set((Array.isArray(faces) ? faces : []).map(f => text(f, 40)).filter(Boolean))].slice(0, 60)] as const).filter(([id, faces]) => id && faces.length).slice(0, 500));
  const made = (Array.isArray(r.made) ? r.made : []).map(record).map(m => ({
    // A background's face is its place tags, far past a face's 40: cut there, it never matched again after a reload.
    bot: text(m.bot, 200), person: text(m.person, 120), face: text(m.face, 400), name: text(m.name, 200), path: text(m.path, 800),
    registered: m.registered === true, at: Number(m.at) || 0,
    ...(Number.isInteger(m.costume) && Number(m.costume) > 0 && (Number(m.costume) < 100 || m.costume === NUDE_COSTUME) ? { costume: Number(m.costume) } : {}),
    ...(text(m.from, 800) ? { from: text(m.from, 800) } : {}),
  })).filter(m => m.bot && m.name && m.path);
  const checked = [...new Set((Array.isArray(r.checked) ? r.checked : []).map(p => text(p, 800)).filter(Boolean))].slice(-1000);
  return { settings: normalizeEmotionSettings(r.settings), seen, made, checked };
}

export function loadEmotionData(): Promise<EmotionData> {
  if (state) return Promise.resolve(state);
  loading ??= (async () => { state = normalizeEmotionData(await storage.load()); return state; })().finally(() => { loading = undefined; });
  return loading;
}
export function saveEmotionData(): Promise<void> {
  const result = saveTail.catch(() => {}).then(storage.snapshot(emotionData()));
  saveTail = result;
  for (const callback of subscribers) callback();
  return result;
}
export async function updateEmotionSettings(patch: Partial<EmotionSettings>): Promise<void> {
  const data = await loadEmotionData();
  data.settings = normalizeEmotionSettings({ ...data.settings, ...patch });
  await saveEmotionData();
}
/** Faces a TTS character has shown. Returns true when one was new (the caller saves when it suits). */
export function noteSeenFaces(ttsCharacterId: string, faces: readonly string[]): boolean {
  const data = emotionData(), id = ttsCharacterId.slice(0, 120);
  if (!id || !faces.length) return false;
  const known = new Set(data.seen[id] || []), before = known.size;
  for (const face of faces) if (face) known.add(face.slice(0, 40));
  if (known.size === before) return false;
  data.seen[id] = [...known].slice(-60);
  return true;
}
export function resetEmotionStore(): void { storage.reset(); state = undefined; loading = undefined; saveTail = Promise.resolve(); }
