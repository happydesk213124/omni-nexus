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
export type FrameName = 'full' | 'cowboy' | 'upper' | 'chest' | 'face' | 'lower' | 'feet' | 'hands';

/** What each framing shows. `chest` is the torso alone: no hair colour, no hands (the user's own rule). */
export const FRAME_SHOWS: Record<FrameName, readonly FramePart[]> = {
  full: FRAME_PARTS,
  // A cowboy shot ends at the thighs: everything but the feet.
  cowboy: ['hair', 'face', 'upper', 'hands', 'lower'],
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
  cowboy: 'cowboy', 'cowboy shot': 'cowboy', 'thighs up': 'cowboy', 'knees up': 'cowboy',
  upper: 'upper', 'upper body': 'upper', upperbody: 'upper', bust: 'upper', 'waist up': 'upper',
  chest: 'chest', breasts: 'chest', breast: 'chest', torso: 'chest', 'chest only': 'chest', 'breast focus': 'chest',
  face: 'face', head: 'face', headshot: 'face', 'face only': 'face', 'close-up face': 'face', portrait: 'face', 'face focus': 'face',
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
 * An answer to "what of them shows". `decided` false: the source says nothing of it, and the next one is asked.
 * `frame` null with `decided` true: all of them shows, said outright (`full`), and nothing further is asked.
 */
export interface FrameDecision { decided: boolean; frame: Frame | null }
const UNDECIDED: FrameDecision = { decided: false, frame: null };
const isFrame = (value: unknown): value is Frame => !!value && typeof value === 'object' && (value as Frame).parts instanceof Set;

/** A shot character's `frame` field as an answer. A frame already worked out (resolveView) is passed through. */
export function decideFrame(value: unknown): FrameDecision {
  if (isFrame(value)) return { decided: true, frame: value };
  const words = (Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,+/&;|]/) : []).map(word).filter(Boolean);
  if (!words.some(w => BACK_WORDS.has(w) || POV_WORDS.has(w) || NAME_WORDS[w])) return UNDECIDED;
  return { decided: true, frame: frameOf(words) };
}

/**
 * A shot character's `frame`. null: nothing to filter by (no field, `full` alone, or only words we do not know), so
 * the caption is what it always was. A model that leaves the key blank must not lose someone's looks.
 */
export function frameOf(value: unknown): Frame | null {
  if (isFrame(value)) return value;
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

// The framing tags a tagger writes in a person's action or in the shot's camera, as Danbooru names them.
const tagWord = (tag: string): string => tag.toLowerCase().replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
const TAG_FRAMES: ReadonlyArray<[RegExp, FrameName]> = [
  [/^(?:full body|fullbody|wide shot|very wide shot)$/, 'full'],
  [/^cowboy shot$/, 'cowboy'],
  [/^upper ?body(?: (?:shot|view|portrait|framing))?$/, 'upper'],
  [/^lower ?body(?: (?:shot|view))?$/, 'lower'],
  [/^(?:portrait|face focus|eye focus|headshot|face close up)$/, 'face'],
  [/^(?:breast focus|chest focus|navel focus|armpit focus|back focus|pectoral focus)$/, 'chest'],
  [/^(?:ass focus|crotch focus|hip focus|thigh focus|pussy focus|penis focus|leg focus|crotch|between legs)$/, 'lower'],
  [/^(?:foot focus|feet focus|feet only)$/, 'feet'],
  [/^(?:hand focus|hands only)$/, 'hands'],
];
const TAG_BACK = /^(?:from behind|back view|facing away|rear view|view from behind)$/;

/**
 * What a list of tags says of the framing (a person's own action, or the shot's camera). `close-up` alone says
 * nothing: it closes in on something, and only a tag that names what (`breast focus`) decides.
 */
export function frameFromTags(...values: unknown[]): FrameDecision {
  const tags = splitTagTokens(values.map(value => cleanText(value, 2000)).filter(Boolean).join(', ')).map(tagWord).filter(Boolean);
  const names: FrameName[] = [];
  let back = false, noHead = false, noFeet = false;
  for (const tag of tags) {
    const hit = TAG_FRAMES.find(([re]) => re.test(tag));
    if (hit && !names.includes(hit[1])) names.push(hit[1]);
    if (TAG_BACK.test(tag)) back = true;
    if (tag === 'head out of frame') noHead = true;
    if (tag === 'feet out of frame') noFeet = true;
  }
  // Looking back over the shoulder shows the face after all.
  if (back && tags.includes('looking back')) back = false;
  if (!names.length && !back && !noHead && !noFeet) return UNDECIDED;
  const parts = new Set<FramePart>((names.length ? names : ['full' as FrameName]).flatMap(name => FRAME_SHOWS[name]));
  if (back) parts.delete('face');
  if (noHead) { parts.delete('hair'); parts.delete('face'); }
  if (noFeet) parts.delete('feet');
  if (parts.size === FRAME_PARTS.length) return { decided: true, frame: null };
  return { decided: true, frame: { names: names.length ? names : ['full'], parts, back, pov: false } };
}

/**
 * What of a person the picture shows, decided once and by the first that says: the `frame` the tagger wrote for
 * them; a comic cut of the kind upperbody; the framing tags among their own tags; the shot's camera, when they are
 * the only one in it. None of them: null, all of them shows.
 *
 * This reading is always on. 구도에 맞는 태그만 only decides whether the tagger is asked to write `frame`.
 */
export function resolveView(
  char: { frame?: unknown; pose?: unknown; action?: unknown; gaze?: unknown; left_hand?: unknown; right_hand?: unknown } | null | undefined,
  ctx: { upperCut?: boolean; camera?: unknown; alone?: boolean } = {},
): Frame | null {
  const own = decideFrame(char?.frame);
  if (own.decided) return own.frame;
  if (ctx.upperCut) return frameOf('upper');
  const said = frameFromTags(char?.pose, char?.action, char?.gaze, char?.left_hand, char?.right_hand);
  if (said.decided) return said.frame;
  if (ctx.alone) { const camera = frameFromTags(ctx.camera); if (camera.decided) return camera.frame; }
  return null;
}

// The body a close-up names, in its cut's base or its person's action.
const CLOSEUP_OF: ReadonlyArray<[RegExp, FrameName]> = [
  [/\b(?:breasts?|chest|nipples?|cleavage|paizuri|bust|pectorals?|navel|stomach|belly|armpits?)\b/, 'chest'],
  [/\b(?:face|eyes?|mouth|lips?|tongue|kiss(?:ing)?|ears?|cheeks?|tears?|teary|blush|smile|expression|neck)\b/, 'face'],
  [/\b(?:hands?|fingers?|handjob|palms?|wrists?)\b/, 'hands'],
  [/\b(?:feet|foot|toes?|footjob|soles?)\b/, 'feet'],
  [/\b(?:crotch|pussy|penis|ass|hips?|thighs?|legs?|vaginal|penetration|insertion|anus|groin|panties)\b/, 'lower'],
];

/**
 * The view of a close-up cut that carries no `frame` (a reply in the older format: the cut's kind said "close-up" and
 * its base said of what). Such a cut used to send no saved looks at all, so a chest close-up went out with no top
 * and was drawn bare. It is a view like any other now: what it names shows, and a close-up that names nothing is of
 * a face.
 * The cut's own line is asked first, the person's action only when that names no body: an action carries what goes
 * on outside the cut too (the author's note asks for `sex` and a posture in every cut, for continuity).
 */
export function closeupView(base: unknown, action?: unknown): Frame {
  const named = (value: unknown): FrameName[] => {
    const text = cleanText(value, 2000).toLowerCase().replace(/[_-]+/g, ' ');
    return CLOSEUP_OF.filter(([re]) => re.test(text)).map(([, name]) => name);
  };
  const of = named(base);
  const names = of.length ? of : named(action);
  return frameOf(names.length ? names : ['face'])!;
}

/**
 * The Danbooru tags that draw a view: what a tagger used to write itself (`close-up`, `upperbody`) for a comic cut,
 * and no longer needs to. A cowboy shot and a full body say nothing here: they are what a cut is without one.
 */
export function framingTags(frame: Frame | null): string {
  if (!frame) return '';
  const p = frame.parts, tags: string[] = [];
  const torso = p.has('upper') && (p.has('face') || p.has('hair'));
  if (p.has('lower') && torso) tags.push(p.has('feet') ? '' : 'cowboy shot');
  else if (torso) tags.push('upper body');
  else if (p.has('lower')) tags.push('lower body');
  else if (p.has('upper')) tags.push('close-up', 'breast focus');
  else if (p.has('face') || p.has('hair')) tags.push('close-up', 'portrait');
  else if (p.has('feet')) tags.push('close-up', 'foot focus');
  else if (p.has('hands')) tags.push('close-up', 'hand focus');
  if (frame.back) tags.push('from behind');
  return tags.filter(Boolean).join(', ');
}

/** POV switched off: `pov` in a frame a model wrote anyway is not said (the framing beside it stands). */
export function dropFramePov(characters: Array<{ frame?: unknown }> | null | undefined): void {
  for (const character of characters || []) {
    if (typeof character.frame !== 'string') continue;
    character.frame = character.frame.split(/[,+/&;|]/).map(part => part.trim()).filter(part => part && !POV_WORDS.has(word(part))).join(', ');
  }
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
