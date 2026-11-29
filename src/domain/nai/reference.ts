/**
 * NAI Precise Reference ("image reference"), as V4.5 and V5 each take it.
 *
 * V5 got it on 2026-11-24, with more to choose: an Outfit type that copies only the clothes, and for the two
 * character types whether the reference's outfit is kept ("Prefer same outfit"). V5 also drops Fidelity and lets
 * Strength run to 5. NovelAI documents the behaviour, not the request: the caption words below are what its own
 * site sends, read from two open clients that follow it (NAIS3, Glaze). Not confirmed against the live API here.
 * The size a V5 reference is cut to is in core/util/reference-bucket.ts (image preparation sits below this layer).
 */
export { referenceBucket } from '../../core/util/reference-bucket.ts';

/**
 * What a reference is used for, as the request names it. `_mainoutfit` and `_anyoutfit` are the two answers to
 * "Prefer same outfit" (V5 only); the plain names are that choice at its NovelAI default (off for character, on for
 * character & style). `costume` is the Outfit type.
 */
export const REFERENCE_TYPES = ['character', 'character_mainoutfit', 'character&style', 'character&style_anyoutfit', 'style', 'costume'] as const;
export type ReferenceType = typeof REFERENCE_TYPES[number];

export function normalizeReferenceType(raw: unknown, fallback: ReferenceType = 'character&style'): ReferenceType {
  const text = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (text === 'outfit' || text === 'clothes') return 'costume';
  return (REFERENCE_TYPES as readonly string[]).includes(text) ? text as ReferenceType : fallback;
}

/** `model`: the resolved NAI model name. */
export const isV5Model = (model: string): boolean => model.includes('nai-diffusion-5');
/** Precise Reference: V4.5 and V5 (Curated and Full alike). */
export const modelTakesReferences = (model: string): boolean => model.includes('4-5') || isV5Model(model);
/** Strength runs to 1 on V4.5 and to 5 on V5. */
export const referenceStrengthMax = (model: string): number => isV5Model(model) ? 5 : 1;

/**
 * The caption a reference is sent under. V4.5 knows the three plain types only: an outfit choice falls back to its
 * plain type there, and an Outfit reference is null (left out: V4.5 would read it as something it is not).
 */
export function referenceCaption(model: string, type: unknown): string | null {
  const kind = normalizeReferenceType(type);
  if (isV5Model(model)) return kind;
  if (kind === 'costume') return null;
  if (kind === 'character_mainoutfit') return 'character';
  if (kind === 'character&style_anyoutfit') return 'character&style';
  return kind;
}
