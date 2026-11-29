/**
 * 구도 (`characters[].frame`): how much of a person a shot shows. The tagger names the framing in one word and the
 * application sends only the saved looks of what is in it: a chest close-up with the hair colour, eye colour and
 * skirt beside it is drawn wider than asked, to fit them in.
 *
 * A name alone is the whole of it (`chest`); names may be joined (`upper, hands`); `back` and `pov` are added to one
 * (`upper, back`). `full`, an unknown word and an empty field all mean what a shot always meant: everything is sent.
 */
import { cleanText, splitTagTokens } from '../../core/util/text.ts';

export type FramePart = 'hair' | 'face' | 'upper' | 'hands' | 'lower' | 'feet';
export const FRAME_PARTS: readonly FramePart[] = ['hair', 'face', 'upper', 'hands', 'lower', 'feet'];
export type FrameName = 'full' | 'upper' | 'chest' | 'face' | 'lower' | 'feet' | 'hands';

/** What each framing shows. `chest` is the torso alone: no hair colour, no hands (the user's own rule). */
export const FRAME_SHOWS: Record<FrameName, readonly FramePart[]> = {
  full: FRAME_PARTS,
  upper: ['hair', 'face', 'upper', 'hands'],
  chest: ['upper'],
  face: ['hair', 'face'],
  lower: ['lower', 'feet'],
  feet: ['feet'],
  hands: ['hands'],
};

// The words a model reaches for instead of ours.
const NAME_WORDS: Record<string, FrameName> = {
  full: 'full', 'full body': 'full', fullbody: 'full', whole: 'full', 'whole body': 'full', all: 'full', wide: 'full', 'wide shot': 'full',
  upper: 'upper', 'upper body': 'upper', upperbody: 'upper', bust: 'upper', 'waist up': 'upper', portrait: 'upper', 'cowboy shot': 'upper',
  chest: 'chest', breasts: 'chest', breast: 'chest', torso: 'chest', 'chest only': 'chest', 'breast focus': 'chest',
  face: 'face', head: 'face', headshot: 'face', 'face only': 'face', 'close-up face': 'face',
  lower: 'lower', 'lower body': 'lower', lowerbody: 'lower', hips: 'lower', crotch: 'lower', legs: 'lower', ass: 'lower', thighs: 'lower', bottom: 'lower', bottoms: 'lower', 'waist down': 'lower',
  feet: 'feet', foot: 'feet', 'feet only': 'feet', 'foot focus': 'feet',
  hands: 'hands', hand: 'hands', 'hands only': 'hands', 'hand focus': 'hands',
};
const BACK_WORDS = new Set(['back', 'back view', 'from behind', 'behind', 'rear', 'rear view', 'facing away']);
const POV_WORDS = new Set(['pov', 'viewer', 'first person', 'first-person', 'viewpoint']);

export interface Frame {
  /** The framings named, in the order written. */
  names: FrameName[];
  /** What shows: the named framings joined, less the face from behind, less the head of the viewpoint person. */
  parts: Set<FramePart>;
  /** Seen from behind: the face (eyes, face marks, glasses) is out of the picture, the hair is not. */
  back: boolean;
  /** The viewpoint person: nothing of their head shows, nor their height or age. */
  pov: boolean;
}

const word = (value: unknown): string => cleanText(value, 60).toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * A shot character's `frame`. null: nothing to filter by (no field, `full` alone, or only words we do not know), so
 * the caption is what it always was. A model that leaves the key blank must not lose someone's looks.
 */
export function frameOf(value: unknown): Frame | null {
  const words = (Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,+/&;|]/) : []).map(word).filter(Boolean);
  if (!words.length) return null;
  const names: FrameName[] = [];
  let back = false, pov = false;
  for (const w of words) {
    if (BACK_WORDS.has(w)) back = true;
    else if (POV_WORDS.has(w)) pov = true;
    else if (NAME_WORDS[w] && !names.includes(NAME_WORDS[w]!)) names.push(NAME_WORDS[w]!);
  }
  // `pov` alone: the viewpoint person with nothing else said shows their hands.
  if (!names.length && pov) names.push('hands');
  if (!names.length && !back) return null;
  if (!names.length) names.push('full');
  if (names.length === 1 && names[0] === 'full' && !back && !pov) return null;
  const parts = new Set<FramePart>(names.flatMap(name => FRAME_SHOWS[name]));
  if (back || pov) parts.delete('face');
  if (pov) parts.delete('hair');
  return { names, parts, back, pov };
}

/** 구도 switched off: a `frame` a model sent anyway must change nothing. */
export function dropFrame(characters: Array<{ frame?: unknown }> | null | undefined): void {
  for (const character of characters || []) delete character.frame;
}

/** Height and age describe a whole person: with only hands or feet in the picture, or for the viewpoint person, they draw one in. */
export function frameShowsBuild(frame: Frame | null): boolean {
  if (!frame) return true;
  if (frame.pov) return false;
  return frame.parts.has('upper') || frame.parts.has('lower') || frame.parts.has('face') || frame.parts.has('hair');
}

/**
 * Where a worn thing sits, when it is not where its slot says. Clothes and jewellery share the 상의 slot, and an old
 * character has their skirt and boots there too, so a tag is placed by its own last word (`black gloves` → gloves).
 */
const HAIR_WEAR = new Set(['hat', 'cap', 'beret', 'helmet', 'hood', 'crown', 'tiara', 'headband', 'hairband', 'headdress', 'veil', 'headphones', 'hairclip', 'hairpin', 'scrunchie', 'kanzashi', 'bonnet', 'headpiece', 'headwear', 'halo', 'horns', 'ears']);
const FACE_WEAR = new Set(['glasses', 'eyewear', 'sunglasses', 'monocle', 'goggles', 'eyepatch', 'mask', 'earrings', 'earring', 'blindfold', 'lipstick', 'makeup', 'eyeshadow', 'eyeliner', 'piercing']);
const HAND_WEAR = new Set(['gloves', 'glove', 'mittens', 'gauntlets', 'ring', 'rings', 'bracelet', 'bracelets', 'bangle', 'bangles', 'wristband', 'wristbands', 'cuffs', 'nails', 'polish', 'watch', 'wristwatch']);
const FOOT_WEAR = new Set(['shoes', 'shoe', 'boots', 'boot', 'sneakers', 'heels', 'sandals', 'slippers', 'loafers', 'socks', 'sock', 'kneehighs', 'footwear', 'barefoot', 'anklet', 'geta', 'zouri', 'janes', 'pumps', 'flats', 'toenails']);
const LOWER_WEAR = new Set(['skirt', 'miniskirt', 'pants', 'shorts', 'jeans', 'trousers', 'panties', 'underwear', 'thighhighs', 'pantyhose', 'stockings', 'leggings', 'bloomers', 'tights', 'belt', 'garter', 'garters', 'hakama', 'thong', 'briefs', 'boxers', 'bottom', 'bottoms', 'legwear', 'sarong', 'loincloth']);

export function wornPart(tag: unknown, slot: 'upper' | 'lower'): FramePart {
  const text = cleanText(tag, 200).toLowerCase()
    .replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/_/g, ' ').trim();
  if (!text) return slot;
  if (/^hair (ornament|ribbon|bow|flower|band|tie|bobbles|bell|stick|tubes?)\b/.test(text) || /\bhair ornament$/.test(text)) return 'hair';
  if (/\b(animal|cat|fox|dog|wolf|rabbit|bunny|elf|pointy|horse|cow|bear|mouse|tiger) ears$/.test(text)) return 'hair';
  const last = text.split(' ').pop()!;
  if (HAIR_WEAR.has(last)) return 'hair';
  if (FACE_WEAR.has(last)) return 'face';
  if (HAND_WEAR.has(last)) return 'hands';
  if (FOOT_WEAR.has(last)) return 'feet';
  if (LOWER_WEAR.has(last)) return 'lower';
  return slot;
}

/** `tags` with only the tokens `keep` passes; a weighted group (`2::a, b::`) is opened, filtered and closed again. */
function keepTokens(tags: unknown, keep: (tag: string) => boolean): string {
  return splitTagTokens(tags).flatMap(tag => {
    const group = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    if (!group) return keep(tag) ? [tag] : [];
    const kept = keepTokens(group[2], keep);
    return kept ? [`${group[1]}::${kept}::`] : [];
  }).join(', ');
}

/** The worn tags of `slot` (상의 or 하의) that this framing shows. No frame: all of them, as written. */
export function wornInFrame(tags: unknown, slot: 'upper' | 'lower', frame: Frame | null): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  return keepTokens(text, tag => frame.parts.has(wornPart(tag, slot)));
}

/** The worn tags of `slot` less what sits on `bared`: the half of the body an undress state has uncovered. */
export function wornLess(tags: unknown, slot: 'upper' | 'lower', bared: 'upper' | 'lower'): string {
  return keepTokens(cleanText(tags, 4000), tag => wornPart(tag, slot) !== bared);
}

/**
 * Where a look tag sits on the body, or `always` for what any part of a person shows (skin, build, species, gender)
 * and for every tag not known here: a look left out by mistake changes who is drawn, one sent needlessly does not.
 * The 외형 slot of a character holds all of these together, so they are told apart tag by tag.
 */
export function lookPart(tag: unknown): FramePart | 'always' {
  const text = cleanText(tag, 200).toLowerCase()
    .replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/_/g, ' ').trim();
  if (!text) return 'always';
  // Skin and fur colour name a body part and still belong to all of it.
  if (/\b(skin|skinned|fur|furry|scales|tan|tanlines?|body)\b/.test(text) && !/\b(hair|eyes?)\b/.test(text)) return 'always';
  if (/\b(hair|ponytail|twintails|twin tails|braids?|bangs|ahoge|bun|buns|sidelocks|pigtails|drills?|bob cut|hime cut|pixie cut|undercut|mohawk|dreadlocks|afro|bald|horns?|antlers|halo)\b/.test(text)) return 'hair';
  if (/\b(animal|cat|fox|dog|wolf|rabbit|bunny|elf|pointy|horse|cow|bear|mouse|tiger|long|fluffy) ears\b/.test(text)) return 'hair';
  if (/\b(eyes?|eyed|eyelashes|eyebrows?|pupils|sclera|heterochromia|tsurime|tareme|jitome|freckles|fangs?|lips|teeth|tongue|beard|mustache|stubble|goatee|facial|face|cheeks?|nose|forehead|whiskers|tusks?|beak|snout)\b/.test(text)) return 'face';
  if (/\bmole (under|on|above|below) (eye|mouth|lip|cheek|nose|face)\b/.test(text)) return 'face';
  if (/\b(breasts?|chest|nipples?|areolae?|cleavage|abs|navel|belly|stomach|midriff|shoulders?|collarbone|back|wings?|armpits?|pectorals?|waist|ribs)\b/.test(text)) return 'upper';
  if (/\b(hands?|fingers?|fingernails?|nails|claws?|palms?|wrists?|paws)\b/.test(text)) return 'hands';
  if (/\b(feet|foot|toes?|toenails?|soles?|hooves|ankles?)\b/.test(text)) return 'feet';
  if (/\b(thighs?|hips?|ass|butt|buttocks|legs?|knees?|calves|tail|tails|penis|pussy|vagina|testicles|anus|pubic|crotch|groin|genitals?|bulge|futanari)\b/.test(text)) return 'lower';
  return 'always';
}

/** The look tags this framing shows: what sits on a part in frame, and everything that sits on none. No frame: all. */
export function lookInFrame(tags: unknown, frame: Frame | null): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  return keepTokens(text, tag => { const part = lookPart(tag); return part === 'always' || frame.parts.has(part); });
}
