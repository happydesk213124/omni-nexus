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

/**
 * What a setting may hold: one of NovelAI's types, or the one mix of two it has no single name for: the clothes and
 * the art style of a picture without the person in it. That one is sent as the same picture twice (Style and Outfit:
 * "You're free to mix and match reference types"), so it costs two references.
 */
export const STYLE_AND_OUTFIT = 'style+costume';
export type ReferenceChoice = ReferenceType | typeof STYLE_AND_OUTFIT;

/** 닮게 할 것 with all three off: the picture is not sent at all (as 안 씀), and the row keeps its place to pick again. */
export const REFERENCE_NONE = 'none';
export const isReferenceNone = (raw: unknown): boolean => String(raw ?? '').trim().toLowerCase() === REFERENCE_NONE;

export function normalizeReferenceType(raw: unknown, fallback: ReferenceChoice = 'character&style'): ReferenceChoice {
  const text = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (text === 'outfit' || text === 'clothes') return 'costume';
  if (text === STYLE_AND_OUTFIT) return STYLE_AND_OUTFIT;
  return (REFERENCE_TYPES as readonly string[]).includes(text) ? text as ReferenceType : fallback;
}

/**
 * The three things a reference can be copied for, as switches: the person, the clothes, the art style. Each mix is one
 * of the types above ("Prefer same outfit" is the clothes switch of the two character types). None on is not a type.
 */
export interface ReferenceParts { character: boolean; outfit: boolean; style: boolean }
const PARTS: ReadonlyArray<[ReferenceChoice, boolean, boolean, boolean]> = [
  ['character', true, false, false], ['character_mainoutfit', true, true, false],
  ['character&style_anyoutfit', true, false, true], ['character&style', true, true, true],
  ['style', false, false, true], ['costume', false, true, false], [STYLE_AND_OUTFIT, false, true, true],
];
export function referenceParts(type: unknown): ReferenceParts {
  const kind = normalizeReferenceType(type), row = PARTS.find(([name]) => name === kind)!;
  return { character: row[1], outfit: row[2], style: row[3] };
}
export function referenceTypeOf(parts: ReferenceParts): ReferenceChoice | null {
  return PARTS.find(row => row[1] === parts.character && row[2] === parts.outfit && row[3] === parts.style)?.[0] ?? null;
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
/** Every caption one reference picture is sent under: one, or two for the clothes-and-style mix (none where the model takes none of it). */
export function referenceCaptions(model: string, type: unknown): string[] {
  const kinds = normalizeReferenceType(type) === STYLE_AND_OUTFIT ? ['style', 'costume'] : [type];
  return kinds.map(kind => referenceCaption(model, kind)).filter((caption): caption is string => !!caption);
}
