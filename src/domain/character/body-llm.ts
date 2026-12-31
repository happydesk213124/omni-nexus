/**
 * 부위별 칸 and the LLM: what it is told of the slots, and what is done with what it returns.
 *
 * Every path an LLM fills a character by (a reply's new people, 외형 채우기, 에셋에서 · 모듈에서, the image autotag,
 * LLM한테 시키기, 명령수정) shares the two things here, so none of them is left writing a body in the 외형 line:
 * the rule text is placed by code after whichever character prompt the path uses (a user who rewrote that prompt
 * still gets it), and `settleBodyLooks` moves what a model wrote in the wrong place before a record is kept.
 */
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import { cleanBodyField, BODY_LOOK_FIELDS, BREAST_SIZES, isBreastSizeTag, normalizeBreastSize, plainTag } from './body-fields.ts';
import { PENIS_SIZES } from './looks-fields';
import { lookPart, shoeKeys, wornPart } from './frame.ts';

const SIZES = BREAST_SIZES.join(', ');

const LEGWEAR_RULE = 'bottoms: all hip and legwear. shoes: everything worn on the feet. For items covering both, use the identical tag in both fields (e.g. black pantyhose).';

export const sizeRegistration = `Adults only. Use explicit evidence for penis_size (${PENIS_SIZES.join(', ')}) and breast_size (${SIZES}). Omit unknown sizes. For newly established sizes on a saved character, send only name and missing size fields in new_characters. Costumes inherit sizes unless an explicit transformation changes them.`;

/** For whoever writes a whole character: placed after the shared character rules. */
export function bodySlotRules(): string {
  return [
    'Body slots (part of every character record, beside the fields above; a costume may override each like any look field):',
    '- face: marks on the face only (freckles, mole under eye, fangs, scar on cheek).',
    sizeRegistration,
    '- upper_body: the body above the waist (wings, abs, arm tattoo). lower_body: the body below it (thick thighs, wide hips, tail).',
    '- hands: what is worn on the hands (gloves, rings, bracelets, nail polish).',
    LEGWEAR_RULE,
    '- nude_upper, nude_lower: what shows only with that half undressed (a tattoo under the shirt, a piercing).',
    'appearance now holds only gender, skin, build and species (girl, pale skin, slender, elf): never a tag that belongs to a slot above, to hair or to eyes. Unknown or absent slots are "".',
  ].join('\n');
}

/** The slot names, for a reply shape that lists its fields. */
export const BODY_SLOT_NAMES = BODY_LOOK_FIELDS.join(', ');

/** For 명령수정, whose reply is add/remove deltas: placed after its own rules. */
export function commandBodySlotRules(): string {
  return [
    'To link a costume field, send a string instead of a delta: [base] for default or [1], [2], [costumeName] for the same field of another existing set. Example: "[school], scarf". Avoid cycles.',
    'Body slots: face, upper_body, lower_body, hands, shoes, nude_upper and nude_lower take the same add/remove delta shape, on the character and on a costume. They are in the snapshot beside the other fields.',
    `breast_size is replaced, never a delta: one of ${SIZES}, or "" to clear it.`,
    'appearance holds only gender, skin, build and species. A face mark goes to face, a chest size to breast_size, anything else of the body above the waist to upper_body and below it to lower_body, gloves and rings to hands, and what shows only undressed to nude_upper / nude_lower. When the instruction touches such a tag that sits in appearance, attire or bottoms, remove it there and add it to its slot.',
    LEGWEAR_RULE,
  ].join('\n');
}

// Shown only when exposed, by a rule of the caption's own that reads them where they are: they stay in 외형.
const EXPOSED_ONLY = /penis|pussy|vagina|testicles|anus|pubic|nipples?|areolae?|genitals?|futanari/i;
// Eye colour and eye shape have a slot of their own (눈), read from 외형 when it is there: `face` is for marks on the
// face, and a stray `violet eyes` is left where it always was. (`mole under eye` is a mark, and goes.)
const OF_THE_EYES = /(?:^|[\s-])(?:eyes|eyed)$|\b(?:eyelashes|eyebrows?|pupils|sclera|heterochromia|tsurime|tareme|jitome)\b/;

/**
 * A record with every look in the slot it belongs to: body tags out of 외형 (a face mark to `face`, a chest size to
 * `breast_size`, the rest by where it sits), gloves and footwear out of 상의/하의. A slot already filled is added to,
 * a chest size already chosen is kept. Skin, build, species and every tag not known here stay in 외형.
 *
 * Only for what an LLM or an import wrote: what a user typed into a slot is theirs, and is left where they put it.
 */
export function settleBodyLooks<T extends Record<string, unknown>>(rec: T): T {
  const out: Record<string, unknown> = { ...rec };
  const add = (key: string, tag: string): void => { out[key] = joinTags(cleanText(out[key], 400), tag); };
  let size = cleanBodyField('breast_size', rec.breast_size);
  const stay: string[] = [];
  for (const tag of splitTagTokens(rec.appearance)) {
    const plain = plainTag(tag);
    if (isBreastSizeTag(plain)) { if (!size) size = normalizeBreastSize(plain); continue; }
    if (EXPOSED_ONLY.test(plain) || OF_THE_EYES.test(plain)) { stay.push(tag); continue; }
    const part = lookPart(tag);
    if (part === 'face') add('face', tag);
    else if (part === 'upper') add('upper_body', tag);
    else if (part === 'lower') add('lower_body', tag);
    else stay.push(tag);
  }
  if (rec.appearance != null) out.appearance = stay.join(', ');
  // Don't let an unrecognized model value survive the spread as manual input.
  if (size || rec.breast_size != null) out.breast_size = size;
  const shoes = shoeKeys(rec.shoes);
  for (const [slot, field] of [['upper', 'attire'], ['lower', 'bottoms']] as const) {
    if (rec[field] == null) continue;
    const keep: string[] = [];
    for (const tag of splitTagTokens(rec[field])) {
      const part = wornPart(tag, slot, shoes);
      if (part === 'hands') add('hands', tag); else if (part === 'feet') add('shoes', tag); else keep.push(tag);
    }
    out[field] = keep.join(', ');
  }
  return out as T;
}
