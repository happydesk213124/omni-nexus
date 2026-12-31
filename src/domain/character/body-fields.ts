/**
 * 부위별 칸: looks kept by where they sit on the body, beside the one 외형 line that held all of them. A framing
 * (frame.ts) sends a slot only with its part in the picture; with no framing every slot goes, as 외형 does.
 *
 * Every one is optional and empty by default: a character saved before these existed has them all in 외형, where
 * frame.ts tells them apart tag by tag, and nothing about them changes until someone fills a slot in.
 */
import { cleanText, splitTagTokens } from '../../core/util/text.ts';
import type { FramePart } from './frame.ts';

/**
 * `hands` and `shoes` are worn, and still kept as look slots: a costume overrides them the way it overrides a hair
 * style (`[base]` on a costume takes the default one's), with none of the lock and sync a 상의/하의 slot carries.
 */
export const BODY_LOOK_FIELDS = ['face', 'breast_size', 'upper_body', 'lower_body', 'hands', 'shoes', 'nude_upper', 'nude_lower'] as const;
export type BodyLookField = typeof BODY_LOOK_FIELDS[number];

/** The part of the body each slot sits on. */
export const BODY_FIELD_PART: Record<BodyLookField, FramePart> = {
  face: 'face', breast_size: 'upper', upper_body: 'upper', lower_body: 'lower', hands: 'hands', shoes: 'feet', nude_upper: 'upper', nude_lower: 'lower',
};

export const BREAST_SIZES = ['flat chest', 'small breasts', 'medium breasts', 'large breasts', 'huge breasts', 'gigantic breasts'] as const;
export type BreastSize = typeof BREAST_SIZES[number];
const BREAST_SET = new Set<string>(BREAST_SIZES);

/** The six Danbooru size tags only; a bare size word is taken for its tag. Anything else (and `[base]`) → "". */
export function normalizeBreastSize(raw: unknown): BreastSize | '' {
  const t = cleanText(raw, 40).toLowerCase().replace(/_/g, ' ').trim();
  if (!t) return '';
  if (BREAST_SET.has(t)) return t as BreastSize;
  if (t === 'flat' || t === 'none') return 'flat chest';
  for (const size of ['small', 'medium', 'large', 'huge', 'gigantic'] as const) if (t === size) return `${size} breasts`;
  return '';
}

/** Model edits accept only a known size or costume reference in this slot. */
export function cleanBodyField(key: BodyLookField, value: unknown): string {
  if (key !== 'breast_size') return cleanText(value, 400);
  const raw = cleanText(value, 82);
  return /^\[[^\[\],]+\]$/.test(raw) ? raw : normalizeBreastSize(raw);
}

/** User input can also be a list of weighted tags. Keep costume links until the outfit is resolved. */
export function storedBodyField(key: BodyLookField, value: unknown): string {
  if (key !== 'breast_size') return cleanText(value, 400);
  if (typeof value !== 'string') return '';
  return normalizeBreastSize(value) || cleanText(value, 400);
}

/** Named links have already been resolved. Other bracketed words are valid emphasis. */
export function breastTags(value: unknown): string {
  return splitTagTokens(storedBodyField('breast_size', value))
    .filter(tag => !/^\[(?:base|\d+)\]$/.test(tag)).join(', ');
}

/** The slots of a record that are filled in, cleaned. An empty slot has no key: a saved row and an API row stay as small as before. */
export function bodyFieldsOf(rec: Record<string, unknown> | null | undefined): Partial<Record<BodyLookField, string>> {
  const out: Partial<Record<BodyLookField, string>> = {};
  for (const key of BODY_LOOK_FIELDS) {
    const value = storedBodyField(key, rec?.[key]);
    if (value) out[key] = value;
  }
  return out;
}

const SIZE_TAG =/^(?:flat chest|(?:small|medium|large|huge|gigantic) breasts)$/;
/** A tag without its weight or brackets, as it is compared. */
export const plainTag = (tag: string): string => tag.toLowerCase().replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/_/g, ' ').trim();

/** 외형 less its own size tags: with the size slot set, the slot is the one that says it (`large breasts` and `small breasts` together draw neither). */
export function withoutBreastSizeTags(tags: unknown): string {
  return splitTagTokens(tags).filter(tag => !SIZE_TAG.test(plainTag(tag))).join(', ');
}

/** `plain`: a tag already through plainTag. */
export const isBreastSizeTag = (plain: string): boolean => SIZE_TAG.test(plain);
