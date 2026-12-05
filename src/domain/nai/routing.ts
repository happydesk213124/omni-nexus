/**
 * Per-shot NAI model + style-preset pick (V5 first, 1st/2nd preset, fallback).
 */
import type { CardSettings, NaiSettings, StylePreset, TaggedShot } from '../../core/types.ts';
import { isNaiV5, resolveModel } from '../../providers/nai/payload.ts';
import { cleanText } from '../../core/util/text.ts';
import { normalizeShotKind } from '../comic/kind.ts';

export type NaiFamily = 'v5' | 'v4';

export const V5_DEFAULT_MODEL = 'nai-diffusion-5-full';
export const V4_DEFAULT_MODEL = 'nai-diffusion-4-5-full';

export interface CharacterReferenceCandidate {
  id: string;
  scope: string;
}

export function characterReferenceCandidates(cast: readonly unknown[]): CharacterReferenceCandidate[] {
  const candidates: CharacterReferenceCandidate[] = [];
  const seen = new Set<string>();
  for (const entry of cast) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = cleanText(row.id, 200);
    const scope = cleanText(row.scope, 200);
    const key = `${scope}\0${id}`;
    if (id && scope && !seen.has(key)) {
      seen.add(key);
      candidates.push({ id, scope });
    }
  }
  return candidates;
}

export function effectiveCharacterReferenceMode(
  model: unknown,
  configuredMode: unknown,
): 'off' | 'vibe' | 'image' {
  const resolved = resolveModel(cleanText(model) || V4_DEFAULT_MODEL);
  const mode = cleanText(configuredMode).toLowerCase();
  // V5 takes image references and has no vibe transfer: a character's vibe is sent on V4.5 alone.
  if (resolved.includes('nai-diffusion-5')) return mode === 'image' ? 'image' : 'off';
  if (!resolved.includes('nai-diffusion-4-5')) return 'off';
  if (mode === 'vibe') return 'vibe';
  if (mode === 'image') return 'image';
  return 'off';
}

export function shouldPrepareSharedVibe(collectedDirectorReferenceCount: number): boolean {
  return collectedDirectorReferenceCount === 0;
}

export function naiFamilyOfModel(model: unknown): NaiFamily {
  return isNaiV5(model) ? 'v5' : 'v4';
}

export function normalizeNaiFamily(raw: unknown): NaiFamily {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'v5' || s === '5' || s === 'nai5' || s === 'naiv5') return 'v5';
  return 'v4';
}

export function normalizeShotComplexity(raw: unknown): 'simple' | 'dynamic' | '' {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'simple' || s === 'static' || s === 'easy') return 'simple';
  if (s === 'dynamic' || s === 'complex' || s === 'hard') return 'dynamic';
  return '';
}

export function cardFlagOn(raw: unknown, fallback = false): boolean {
  if (raw == null || raw === '') return fallback;
  return raw === true || raw === 'true' || raw === 1 || raw === '1' || raw === 'on';
}

/**
 * simple · dynamic is asked of the tagging model only under NAI 버전 › LLM이 알아서: that is the one place a shot's
 * answer is read (resolveShotFamily). Asked otherwise, every shot wrote a field that went nowhere.
 */
export function asksShotComplexity(card: Record<string, unknown>): boolean {
  return !cardFlagOn(card.nai5_only, false) && !cardFlagOn(card.nai4_only, false) && cardFlagOn(card.nai5_first, false);
}

/**
 * The tagger prompt and its answer format with the complexity field taken out: its line in the shot list and its
 * key in the JSON. They are the user's to edit, so each goes only where it still stands as shipped (near enough).
 */
export function withoutShotComplexity(text: string): string {
  return text
    .replace(/^[ \t]*-[ \t]*complexity[ \t]*:.*(?:\r?\n|$)/gim, '')
    .replace(/"complexity"[ \t]*:[ \t]*"[^"\n]*"[ \t]*,[ \t]*/g, '')
    .replace(/,[ \t]*"complexity"[ \t]*:[ \t]*"[^"\n]*"/g, '');
}

export function normalizeV5NaturalLang(raw: unknown): 'en' | 'ja' {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'ja' || s === 'jp' || s === 'japanese' || s === '日本語') return 'ja';
  return 'en';
}

export function findPresetById(
  presets: readonly unknown[],
  id: string,
): StylePreset | null {
  const want = cleanText(id, 120);
  if (!want) return null;
  for (const item of presets) {
    if (!item || typeof item !== 'object') continue;
    const row = item as StylePreset;
    if (cleanText(row.id, 120) === want) return row;
  }
  return null;
}

export function presetFamily(preset: StylePreset | null | undefined): NaiFamily {
  if (!preset) return 'v4';
  return normalizeNaiFamily(preset.model_family);
}

/** The style's 1순위 preset: the one picked (active_preset_id), else the first there is. */
function firstPreset(card: Record<string, unknown>): StylePreset | null {
  const presets = Array.isArray(card.presets) ? card.presets : [];
  return findPresetById(presets, cleanText(card.active_preset_id, 120)) || (presets[0] && typeof presets[0] === 'object' ? presets[0] as StylePreset : null);
}

/**
 * Which model family this shot should generate with (before quota fallback), by NAI 버전: V5 항상, V4.5 항상, LLM이
 * 알아서 (the shot's simple · dynamic), or 안 씀: the style's 1순위 preset's version, V5 with no preset. A comic cut is
 * always V5. The API 연결 버전 (V5 · V4, nai.model) no longer decides: 안 씀 said "the preset's version" and drew by it.
 */
export function resolveShotFamily(
  card: Pick<CardSettings, 'nai5_first' | 'nai5_only'> & Record<string, unknown>,
  shot: Pick<TaggedShot, 'complexity'> & Record<string, unknown>,
): NaiFamily {
  if (normalizeShotKind((shot as { kind?: unknown }).kind) === 'comic') return 'v5';
  if (cardFlagOn(card.nai5_only, false)) return 'v5';
  if (cardFlagOn(card.nai4_only, false)) return 'v4';
  if (cardFlagOn(card.nai5_first, false)) return normalizeShotComplexity(shot.complexity) === 'simple' ? 'v4' : 'v5';
  const first = firstPreset(card);
  return first ? presetFamily(first) : 'v5';
}

export function modelForFamily(
  nai: Pick<NaiSettings, 'model' | 'model_v5' | 'model_v4' | 'effort_v5'>,
  family: NaiFamily,
): string {
  const selected = cleanText(nai.model) || V4_DEFAULT_MODEL;
  if (family === 'v5') {
    const saved = cleanText(nai.model_v5);
    const model = saved && naiFamilyOfModel(saved) === 'v5' ? resolveModel(saved) : naiFamilyOfModel(selected) === 'v5' ? resolveModel(selected) : V5_DEFAULT_MODEL;
    return model === V5_DEFAULT_MODEL && nai.effort_v5 === 'medium' ? 'nai-diffusion-5-full-medium' : model;
  }
  const saved = cleanText(nai.model_v4);
  return saved && naiFamilyOfModel(saved) === 'v4' ? resolveModel(saved) : naiFamilyOfModel(selected) === 'v4' ? resolveModel(selected) : V4_DEFAULT_MODEL;
}

/**
 * 1st = active_preset_id. 2nd = secondary_preset_id (exclusive in UI).
 * Prefer the preset whose model_family matches the shot; both match → 1st;
 * neither matches → 1st.
 */
export function pickPresetForFamily(
  card: Pick<CardSettings, 'presets' | 'active_preset_id' | 'secondary_preset_id'>,
  family: NaiFamily,
): StylePreset | null {
  const presets = Array.isArray(card.presets) ? card.presets : [];
  if (!presets.length) return null;
  const first = findPresetById(presets, cleanText(card.active_preset_id, 120))
    || (typeof presets[0] === 'object' ? (presets[0] as StylePreset) : null);
  const second = findPresetById(presets, cleanText(card.secondary_preset_id, 120));
  if (first && presetFamily(first) === family) return first;
  if (second && presetFamily(second) === family) return second;
  return first;
}

export interface ShotNaiRoute {
  family: NaiFamily;
  model: string;
  preset: StylePreset | null;
  useV5Natural: boolean;
  useSpeech: boolean;
}

export function resolveShotRoute(
  card: CardSettings,
  nai: NaiSettings,
  shot: TaggedShot,
): ShotNaiRoute {
  const family = resolveShotFamily(card, shot);
  const preset = pickPresetForFamily(card, family);
  const speechOn = cardFlagOn(card.nai5_speech, false);
  return {
    family,
    model: modelForFamily(nai, family),
    preset,
    useV5Natural: family === 'v5',
    useSpeech: speechOn && family === 'v5' && normalizeShotKind(shot.kind) !== 'comic',
  };
}

/** Tagger should emit V5 natural rules when any upcoming shot (but a comic cut, which has its own) may go V5: as resolveShotFamily. */
export function taggerShouldUseV5Rules(card: CardSettings): boolean {
  if (cardFlagOn(card.nai5_only, false)) return true;
  if (cardFlagOn(card.nai4_only, false)) return false;
  if (cardFlagOn(card.nai5_first, false)) return true;
  const first = firstPreset(card as unknown as Record<string, unknown>);
  return first ? presetFamily(first) === 'v5' : true;
}

export function isNaiQuotaError(err: unknown): boolean {
  const msg = String((err as Error)?.message || err || '');
  return /HTTP 402\b/i.test(msg) || /anlas|quota|out of points/i.test(msg);
}

export function isNaiRetryableKeyError(err: unknown): boolean {
  const msg = String((err as Error)?.message || err || '');
  if (isNaiQuotaError(err)) return true;
  return /인증 실패|HTTP 401\b|HTTP 429\b|Rate limited/i.test(msg);
}
