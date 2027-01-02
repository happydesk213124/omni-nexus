/**
 * 구도 (`characters[].frame`): how much of a person a shot shows. The tagger names the framing in one word and the
 * application sends only the saved looks of what is in it: a chest close-up with the hair colour, eye colour and
 * skirt beside it is drawn wider than asked, to fit them in.
 *
 * A name alone is the whole of it (`chest`); names may be joined (`upper, hands`); `back` and `pov` are added to one
 * (`upper, back`). `full`, an unknown word and an empty field all mean what a shot always meant: everything is sent.
 *
 * 세부 부위: a close-up tighter than a part names a spot on it (`eyes`, `mouth`, `armpits`, `belly`, `genitals`, `anus`,
 * `ass`, `thighs`). A part named only by its spots shows only those: of the saved looks the tags that sit on that
 * spot, and of what an undress state bares only what is there. Clothes are not cut that finely (one skirt covers all
 * of the hips): they follow the part.
 */
import { cleanText, splitTagTokens } from '../../core/util/text.ts';
import { isColorPhrase } from './looks-fields';
import { isBreastSizeTag } from './body-fields.ts';

export type FramePart = 'hair' | 'face' | 'upper' | 'hands' | 'lower' | 'feet';
export const FRAME_PARTS: readonly FramePart[] = ['hair', 'face', 'upper', 'hands', 'lower', 'feet'];
/** A spot on a part, for a close-up tighter than the part: the eyes of a face, the anus of the hips. */
export type FrameSpot = 'eyes' | 'mouth' | 'armpits' | 'belly' | 'genitals' | 'anus' | 'ass' | 'thighs';
export const SPOT_PART: Record<FrameSpot, FramePart> = { eyes: 'face', mouth: 'face', armpits: 'upper', belly: 'upper', genitals: 'lower', anus: 'lower', ass: 'lower', thighs: 'lower' };
export type FrameName = 'full' | 'cowboy' | 'upper' | 'onlyUpper' | 'chest' | 'body' | 'face' | 'portrait' | 'faceFocus' | 'upperShot' | 'hair' | 'lower' | 'feet' | 'hands' | 'tongue' | FrameSpot;
const isSpot = (name: FrameName): name is FrameSpot => Object.hasOwn(SPOT_PART, name);

/** What each framing shows. `chest` is the torso alone: no hair colour, no hands (the user's own rule). */
export const FRAME_SHOWS: Record<FrameName, readonly FramePart[]> = {
  full: FRAME_PARTS,
  // A cowboy shot ends at the thighs: everything but the feet.
  cowboy: ['hair', 'face', 'upper', 'hands', 'lower'],
  upper: ['hair', 'face', 'upper', 'hands'],
  onlyUpper: ['hair', 'face', 'upper', 'hands'],
  upperShot: ['hair', 'face', 'upper', 'hands'],
  chest: ['upper'],
  // Neck down: everything but the head (head out of frame), where `lower` was written for a body with its torso in it.
  body: ['upper', 'hands', 'lower', 'feet'],
  face: ['hair', 'face'],
  // A portrait and a face focus show what a face does; they differ only in what they send (FRAME_DRESSES).
  portrait: ['hair', 'face'],
  faceFocus: ['hair', 'face'],
  lower: ['lower', 'feet'],
  feet: ['feet'],
  hands: ['hands'],
  tongue: [], // POV detail only. Third-person tongue close-ups still use mouth.
  // Hair alone is only ever joined to something (`mouth, hair`: a mouth close-up with the hair in it, the eyes not).
  hair: ['hair'],
  eyes: ['face'], mouth: ['face'], armpits: ['upper'], belly: ['upper'], genitals: ['lower'], anus: ['lower'], ass: ['lower'], thighs: ['lower'],
};

/**
 * Upper keeps the outfit in case the hem shows, without adding legs to the picture.
 * Only upper crops at the waist. Explicit legacy portrait/upper shot fields retain their saved behavior.
 * A face includes the shoulders, so send the top without the torso's physical features.
 */
const FRAME_DRESSES: Partial<Record<FrameName, readonly FramePart[]>> = {
  // A shirt hem can cross the waist crop without the torso itself being in view.
  lower: ['upper', 'lower', 'feet'],
  belly: ['upper', 'lower'],
  ass: ['upper', 'lower'],
  upper: FRAME_SHOWS.cowboy, upperShot: FRAME_SHOWS.cowboy, portrait: FRAME_SHOWS.cowboy,
  faceFocus: ['hair', 'face', 'upper'], face: ['hair', 'face', 'upper'],
};
const FRAME_BODIES: Partial<Record<FrameName, readonly FramePart[]>> = { upperShot: FRAME_SHOWS.cowboy, portrait: FRAME_SHOWS.cowboy };

// The words a model reaches for instead of ours.
const NAME_WORDS: Record<string, FrameName> = {
  full: 'full', 'full body': 'full', fullbody: 'full', whole: 'full', 'whole body': 'full', all: 'full', wide: 'full', 'wide shot': 'full',
  cowboy: 'cowboy', 'cowboy shot': 'cowboy', 'thighs up': 'cowboy', 'knees up': 'cowboy',
  'only upper': 'onlyUpper', 'only upper body': 'onlyUpper',
  upper: 'upper', 'upper body': 'upper', upperbody: 'upper', bust: 'upper', 'waist up': 'upper', 'upper body shot': 'upperShot', 'upperbody shot': 'upperShot',
  chest: 'chest', breasts: 'chest', breast: 'chest', torso: 'chest', 'chest only': 'chest', 'breast focus': 'chest',
  body: 'body', 'neck down': 'body', neckdown: 'body', 'below neck': 'body', 'below the neck': 'body', headless: 'body', 'no head': 'body', 'head out of frame': 'body',
  face: 'face', head: 'face', headshot: 'face', 'face only': 'face', 'close-up face': 'face', portrait: 'portrait', 'face focus': 'faceFocus',
  lower: 'lower', 'lower body': 'lower', lowerbody: 'lower', hips: 'lower', bottom: 'lower', bottoms: 'lower', 'waist down': 'lower',
  waist: 'belly', 'waist view': 'belly', 'waist-view': 'belly',
  hair: 'hair', 'hair only': 'hair',
  eyes: 'eyes', eye: 'eyes', 'eyes only': 'eyes', 'eye focus': 'eyes',
  mouth: 'mouth', lips: 'mouth', tongue: 'mouth', 'mouth only': 'mouth', 'mouth focus': 'mouth',
  armpits: 'armpits', armpit: 'armpits', 'armpit focus': 'armpits',
  belly: 'belly', navel: 'belly', stomach: 'belly', midriff: 'belly', abs: 'belly', 'navel focus': 'belly', 'midriff focus': 'belly',
  genitals: 'genitals', crotch: 'genitals', pussy: 'genitals', penis: 'genitals', vagina: 'genitals', groin: 'genitals', 'between legs': 'genitals', 'crotch focus': 'genitals',
  anus: 'anus', asshole: 'anus', 'anus focus': 'anus',
  ass: 'ass', butt: 'ass', buttocks: 'ass', 'ass focus': 'ass',
  thighs: 'thighs', thigh: 'thighs', legs: 'thighs', leg: 'thighs', 'thigh focus': 'thighs',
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
  /** The body faces away. Looking back can still show the face. */
  back: boolean;
  /** The viewpoint person: nothing of their head shows, nor their height or age. */
  pov: boolean;
  /** In illustrations these two crops share a view but keep their own editor keys. */
  illustrationLower?: 'lower' | 'feet';
  /** The parts that show only in spots (a part named by its spots and by nothing wider), and which spots. */
  only?: Map<FramePart, Set<FrameSpot>>;
  /** The parts whose clothes go, when wider than `parts` (FRAME_DRESSES). */
  dressed?: Set<FramePart>;
  /** The parts whose saved looks and posture go, when wider than `parts` (FRAME_BODIES). */
  bodied?: Set<FramePart>;
}

/** The frame these names make, less what is cut from it. */
function frameWith(names: FrameName[], cut: { back?: boolean; lookingBack?: boolean; pov?: boolean; noHead?: boolean; noFeet?: boolean } = {}): Frame {
  const less = (set: Set<FramePart>): Set<FramePart> => {
    if ((cut.back && !cut.lookingBack) || cut.pov) set.delete('face');
    if (cut.pov) set.delete('hair');
    if (cut.noHead) { set.delete('hair'); set.delete('face'); }
    if (cut.noFeet) set.delete('feet');
    return set;
  };
  const parts = less(new Set<FramePart>(names.flatMap(name => FRAME_SHOWS[name])));
  const dressed = less(new Set<FramePart>(names.flatMap(name => FRAME_DRESSES[name] ?? FRAME_SHOWS[name])));
  const bodied = less(new Set<FramePart>(names.flatMap(name => FRAME_BODIES[name] ?? FRAME_SHOWS[name])));
  // `face, mouth` is a face; `mouth` alone is only the mouth.
  const whole = new Set<FramePart>(names.filter(name => !isSpot(name)).flatMap(name => FRAME_SHOWS[name]));
  const only = new Map<FramePart, Set<FrameSpot>>();
  for (const name of names) {
    if (!isSpot(name) || !parts.has(SPOT_PART[name]) || whole.has(SPOT_PART[name])) continue;
    only.set(SPOT_PART[name], (only.get(SPOT_PART[name]) || new Set<FrameSpot>()).add(name));
  }
  return { names, parts, back: !!cut.back, pov: !!cut.pov, ...(only.size ? { only } : {}),
    ...(dressed.size > parts.size ? { dressed } : {}), ...(bodied.size > parts.size ? { bodied } : {}) };
}

/**
 * The frame as the clothes ('wear') or the saved looks and posture ('body') are sent by it: its wider parts in place of
 * what it shows (FRAME_DRESSES, FRAME_BODIES). A spot named beside it still narrows its own part. No frame: all goes.
 */
export function dressView(frame: Frame | null, what: 'wear' | 'body'): Frame | null {
  const wider = what === 'wear' ? frame?.dressed : frame?.bodied;
  if (!frame || !wider) return frame;
  const { dressed: _dressed, bodied: _bodied, ...rest } = frame;
  return { ...rest, parts: wider };
}

/**
 * The frame with its body spots widened to their parts (`anus` → the hips, `armpits` → the torso); the eyes and the
 * mouth stay. For someone no close-up of a body spot is made of (tags.ts, the under-18 guard).
 */
export function withoutBodySpots(frame: Frame | null): Frame | null {
  if (!frame?.only) return frame;
  const { only, ...rest } = frame;
  const face = only.get('face');
  return face ? { ...rest, only: new Map([['face', face]]) } : rest;
}

/** All of this part shows, not only a spot on it. No frame: everything does. */
export function showsWhole(frame: Frame | null, part: FramePart): boolean {
  return !frame || (frame.parts.has(part) && !frame.only?.has(part));
}

/** The waist edge can carry clothing and action cues without admitting saved lower-body features. */
export function isUpperCrop(frame: Frame | null): boolean {
  return !!frame && !frame.pov && frame.names.includes('upper') && !frame.parts.has('lower');
}

/** This spot shows: its part whole, or the spot named. No frame: everything does. */
export function showsSpot(frame: Frame | null, spot: FrameSpot): boolean {
  if (!frame) return true;
  if (!frame.parts.has(SPOT_PART[spot])) return false;
  const only = frame.only?.get(SPOT_PART[spot]);
  return !only || only.has(spot);
}

const word = (value: unknown): string => cleanText(value, 60).toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

// Accept the compact wording some taggers copy from the finished POV prompt.
function frameWords(value: unknown): string[] {
  const tokens = (Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,+/&;|]/) : []).map(word).filter(Boolean);
  const parts = tokens.flatMap(t => {
    const prefix = /^(pov|first[ -]person|viewer|viewpoint) (.+)$/.exec(t);
    if (prefix) return [prefix[1]!, prefix[2]!];
    return t.endsWith(' pov') ? [t.slice(0, -4), 'pov'] : [t];
  });
  if (!parts.some(t => POV_WORDS.has(t))) return parts;
  return parts.flatMap(t => t.replace(/^only (?=hands?|feet|foot|legs?|thighs?|penis|crotch|mouth|tongue|torso|chest|body|lower)\b/, '').split(' and '));
}

// These two words collapse to one spot in frameOf, but together they show the surrounding clothing too.
export function pairedPovCrop(value: unknown): boolean {
  const words = frameWords(value);
  return words.includes('crotch') && words.includes('penis');
}

// Check before aliases collapse: "crotch, penis" and "penis" both resolve to the same genital spot.
export function povShowsTrunk(value: unknown, region?: 'lower'): boolean {
  return frameWords(value).some(word => {
    const name = NAME_WORDS[word];
    if (!name || name === 'thighs' || word === 'penis') return false;
    return FRAME_SHOWS[name].some(part => part === 'lower' || (!region && part === 'upper'));
  });
}

// Legs and thighs share clothing filters, but only an isolated leg gets a disembodied tag.
export function povLegCrop(value: unknown): boolean {
  const words = frameWords(value);
  return words.some(word => /^legs?$/.test(word)) && !words.some(word => /^thighs?$/.test(word));
}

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
  const words = frameWords(value);
  if (!words.some(w => BACK_WORDS.has(w) || POV_WORDS.has(w) || NAME_WORDS[w])) return UNDECIDED;
  return { decided: true, frame: frameOf(words) };
}

/**
 * A shot character's `frame`. null: nothing to filter by (no field, `full` alone, or only words we do not know), so
 * the caption is what it always was. A model that leaves the key blank must not lose someone's looks.
 */
export function frameOf(value: unknown): Frame | null {
  if (isFrame(value)) return value;
  const words = frameWords(value);
  if (!words.length) return null;
  const names: FrameName[] = [];
  // Seeing someone's back is an external view. A bare POV has no visible body parts.
  const back = words.some(w => BACK_WORDS.has(w));
  const pov = !back && words.some(w => POV_WORDS.has(w));
  for (const w of words) {
    const name = pov && w === 'tongue' ? 'tongue' : NAME_WORDS[w];
    if (name && !names.includes(name)) names.push(name);
  }
  if (!names.length && pov) return frameWith([], { pov });
  if (!names.length && !back) return null;
  if (!names.length) names.push('full');
  if (names.length === 1 && names[0] === 'full' && !back && !pov) return null;
  return frameWith(names, { back, pov });
}

// The framing tags a tagger writes in a person's action or in the shot's camera, as Danbooru names them.
const tagWord = (tag: string): string => tag.toLowerCase().replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
const TAG_FRAMES: ReadonlyArray<[RegExp, FrameName]> = [
  [/^(?:full body|fullbody|wide shot|very wide shot)$/, 'full'],
  [/^cowboy shot$/, 'cowboy'],
  [/^waist view$/, 'belly'],
  [/^lower ?body(?: (?:shot|view))?$/, 'lower'],
  [/^(?:headshot|face close up)$/, 'face'],
  [/^(?:eye focus|eyes focus)$/, 'eyes'],
  [/^(?:mouth focus|lip focus|lips focus|tongue focus)$/, 'mouth'],
  [/^(?:breast focus|chest focus|back focus|pectoral focus)$/, 'chest'],
  [/^armpit focus$/, 'armpits'],
  [/^(?:navel focus|midriff focus|belly focus|stomach focus)$/, 'belly'],
  [/^hip focus$/, 'lower'],
  [/^(?:crotch focus|pussy focus|penis focus|crotch|between legs)$/, 'genitals'],
  [/^anus focus$/, 'anus'],
  [/^(?:ass focus|butt focus)$/, 'ass'],
  [/^(?:thigh focus|leg focus)$/, 'thighs'],
  [/^(?:foot focus|feet focus|feet only)$/, 'feet'],
  [/^(?:hand focus|hands only)$/, 'hands'],
];
function frameCueWords(values: unknown[]): string[] {
  return splitTagTokens(values.map(value => cleanText(value, 2000)).filter(Boolean).join(', ')).map(tagWord).filter(Boolean);
}
const TAG_BACK = /^(?:from behind|back view|facing away|rear view|view from behind)$/;

/**
 * What a list of tags says of the framing (a person's own action, or the shot's camera). `close-up` alone says
 * nothing: it closes in on something, and only a tag that names what (`breast focus`) decides.
 */
export function frameFromTags(...values: unknown[]): FrameDecision {
  const tags = frameCueWords(values);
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
  const frame = frameWith(names.length ? names : ['full'], { back, noHead, noFeet });
  if (frame.parts.size === FRAME_PARTS.length && !frame.only) return { decided: true, frame: null };
  return { decided: true, frame };
}

/**
 * What of a person the picture shows, decided once and by the first that says: the `frame` the tagger wrote for
 * them; a comic cut of the kind upperbody; the framing tags among their own tags; the shot's camera, when they are
 * the only one in it. None of them: null, all of them shows.
 *
 * The generation caller controls whether to resolve a view.
 */
export function resolveView(
  char: { frame?: unknown; pose?: unknown; action?: unknown; gaze?: unknown; left_hand?: unknown; right_hand?: unknown } | null | undefined,
  ctx: { upperCut?: boolean; camera?: unknown; alone?: boolean } = {},
): Frame | null {
  const own = decideFrame(char?.frame);
  const cues = [char?.pose, char?.action, char?.gaze, char?.left_hand, char?.right_hand];
  if (own.decided) {
    // Keep the rear angle. Only the actor turning their head gets their face back within the original crop.
    if (own.frame?.back && !isFrame(char?.frame) && frameCueWords(cues).includes('looking back')) {
      return frameWith(own.frame.names, { back: true, lookingBack: true });
    }
    return own.frame;
  }
  if (ctx.upperCut) return frameOf('only upper');
  const said = frameFromTags(...cues);
  if (said.decided) return said.frame;
  if (ctx.alone) { const camera = frameFromTags(ctx.camera, ...cues); if (camera.decided) return camera.frame; }
  return null;
}

/** Leave the shared comic and POV definitions alone, including explicit combinations. */
export function illustrationView(view: Frame | null): Frame | null {
  if (!view || view.pov || view.names.length !== 1) return view;
  if (view.names[0] === 'lower') return { ...view, illustrationLower: 'lower' };
  if (view.names[0] !== 'feet') return view;
  return { ...frameWith(['lower'], { back: view.back }), names: view.names, illustrationLower: 'feet' };
}

// The body a close-up names, in its cut's base or its person's action.
const CLOSEUP_OF: ReadonlyArray<[RegExp, FrameName]> = [
  [/\b(?:breasts?|chest|nipples?|cleavage|paizuri|bust|pectorals?)\b/, 'chest'],
  [/\barmpits?\b/, 'armpits'],
  [/\b(?:navel|stomach|belly|midriff|abs)\b/, 'belly'],
  [/\b(?:face|ears?|cheeks?|blush|expression|neck)\b/, 'face'],
  [/\b(?:eyes?|tears?|teary|pupils?|eyelashes)\b/, 'eyes'],
  [/\b(?:mouth|lips?|tongue|teeth|kiss(?:ing)?|smile|fellatio|licking)\b/, 'mouth'],
  [/\b(?:hands?|fingers?|handjob|palms?|wrists?)\b/, 'hands'],
  [/\b(?:feet|foot|toes?|footjob|soles?)\b/, 'feet'],
  [/\bhips?\b/, 'lower'],
  [/\b(?:crotch|pussy|penis|vaginal|penetration|insertion|groin|panties|clitoris)\b/, 'genitals'],
  [/\b(?:anus|anal)\b/, 'anus'],
  [/\b(?:ass|butt|buttocks)\b/, 'ass'],
  [/\b(?:thighs?|legs?|knees?)\b/, 'thighs'],
];

/**
 * The view of a close-up cut that carries no `frame` (a reply in the older format: the cut's kind said "close-up" and
 * its base said of what). Such a cut used to send no saved looks at all, so a chest close-up went out with no top
 * and was drawn bare. It is a view like any other now: what it names shows (a spot when it names one: `eyes`,
 * `anus`), and a close-up that names nothing is of a face.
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

// The tag that closes in on a spot.
const SPOT_FOCUS: Record<FrameSpot, string> = { eyes: 'eye focus', mouth: 'mouth focus', armpits: 'armpit focus', belly: '1.5::midriff focus::', genitals: '2::crotch focus::', anus: 'anus focus', ass: 'ass focus', thighs: 'thigh focus' };

/**
 * The Danbooru tags that draw a view: what a tagger used to write itself (`close-up`, `upperbody`) for a comic cut,
 * and no longer needs to. A full body needs no extra tag.
 */
export function framingTags(frame: Frame | null, caption = ''): string {
  if (!frame) return '';
  const tags: string[] = [];
  const existing = new Set(splitTagTokens(caption).map(tagWord));
  if (existing.has('upper body')) existing.add('upperbody');
  const closeUp = (...focus: string[]): void => {
    const crop = ['close-up', ...focus]
      .filter(tag => !existing.has(tagWord(tag)));
    if (crop.length) tags.push(`2::${crop.join(', ')}::`);
  };
  const tightCrop = (...focus: string[]): void => closeUp('tight crop-shot', ...focus);
  const whole = (part: FramePart): boolean => showsWhole(frame, part);
  let spots = [...(frame.only?.values() || [])].flatMap(set => [...set]);
  const torso = whole('upper') && (frame.parts.has('face') || frame.parts.has('hair'));
  // Neck down: the whole body less its head (not the viewpoint person's, whose head is never drawn anyway).
  if (whole('upper') && whole('lower') && !torso && !frame.pov) tags.push('torso', 'waist', 'hips', 'legs');
  else if (whole('lower') && torso) {
    // Cowboy filters out footwear without forcing a camera angle. Keep the cue for other combined views.
    if (!whole('feet') && !frame.names.includes('cowboy')) tags.push('cowboy shot');
  } else if (torso) {
    tags.push(frame.names.includes('onlyUpper') ? '2::upper body of frame::' : isUpperCrop(frame) ? 'upperbody' : 'upper body');
    if (isUpperCrop(frame)) closeUp(...(whole('face') ? ['face focus'] : []));
  } else if (whole('lower')) {
    tags.push('lower body', '1.5::lower focus::');
    if (frame.illustrationLower) tightCrop('hairless', 'out of frame');
    else tightCrop('hairless');
    if (frame.illustrationLower === 'feet') tags.push('2::feet focus::');
  } else if (whole('upper')) tags.push('close-up', '2::chest focus::');
  // A spot is closed in on, whatever is joined to it (`mouth, hair`): a portrait would bring the eyes back.
  else if (spots.includes('belly')) {
    tags.push(SPOT_FOCUS.belly);
    tightCrop('midriff', 'waist', 'hips', 'hairless');
    spots = spots.filter(spot => spot !== 'belly');
  } else if (spots.includes('ass')) {
    tightCrop(SPOT_FOCUS.ass, 'hairless');
    spots = spots.filter(spot => spot !== 'ass');
  } else if (spots.length) tags.push('close-up');
  else if (whole('face') && frame.names.includes('face')) tags.push('2::face focus::');
  else if (whole('face')) tags.push('close-up', 'face focus');
  else if (whole('hair')) tags.push('close-up', 'hair focus');
  else if (whole('feet')) tags.push('close-up', 'foot focus');
  else if (whole('hands')) tags.push('close-up', 'hand focus');
  tags.push(...spots.map(spot => SPOT_FOCUS[spot]));
  if (frame.back) tags.push('from behind');
  return tags.filter(tag => tag && !existing.has(tagWord(tag))).join(', ');
}

/** POV switched off: `pov` in a frame a model wrote anyway is not said (the framing beside it stands). */
export function dropFramePov(characters: Array<{ frame?: unknown }> | null | undefined): void {
  for (const character of characters || []) {
    if (typeof character.frame !== 'string') continue;
    if (frameOf(character.frame)?.pov || /\bpov\b/i.test(character.frame)) {
      character.frame = frameWords(character.frame).filter(part => !POV_WORDS.has(part)).join(', ');
    }
  }
}

/** Height and age describe a whole person: with only hands or feet in the picture, or for the viewpoint person, they draw one in. */
export function frameShowsBuild(frame: Frame | null): boolean {
  if (!frame) return true;
  if (frame.pov) return false;
  // A spot alone is no more of a person than a hand is.
  return showsWhole(frame, 'upper') || showsWhole(frame, 'lower') || showsWhole(frame, 'face') || (frame.parts.has('hair') && !frame.only);
}

/**
 * Where a worn thing sits, when it is not where its slot says. Clothes and jewellery share the 상의 slot, and an old
 * character has their skirt and boots there too, so a tag is placed by its own last word (`black gloves` → gloves).
 */
const HAIR_WEAR = new Set(['hat', 'cap', 'beret', 'helmet', 'hood', 'crown', 'tiara', 'headband', 'hairband', 'headdress', 'veil', 'headphones', 'hairclip', 'hairpin', 'scrunchie', 'kanzashi', 'bonnet', 'headpiece', 'headwear', 'halo', 'horns', 'ears']);
const FACE_WEAR = new Set(['glasses', 'eyewear', 'sunglasses', 'monocle', 'goggles', 'eyepatch', 'mask', 'earrings', 'earring', 'blindfold', 'lipstick', 'makeup', 'eyeshadow', 'eyeliner', 'piercing']);
const HAND_WEAR = new Set(['gloves', 'glove', 'mittens', 'gauntlets', 'ring', 'rings', 'bracelet', 'bracelets', 'bangle', 'bangles', 'wristband', 'wristbands', 'cuffs', 'nails', 'polish', 'watch', 'wristwatch']);
const SHOES = new Set(['shoes', 'shoe', 'boots', 'boot', 'sneakers', 'heels', 'sandals', 'slippers', 'loafers', 'footwear', 'geta', 'zouri', 'janes', 'pumps', 'flats']);
const FOOT_WEAR = new Set([...SHOES, 'socks', 'sock', 'kneehighs', 'barefoot', 'anklet', 'toenails']);
// Of what is worn on a face, where: a close-up of the eyes has the glasses in it, one of the mouth the mask.
const EYE_WEAR = new Set(['glasses', 'eyewear', 'sunglasses', 'monocle', 'goggles', 'eyepatch', 'blindfold', 'eyeshadow', 'eyeliner']);
const MOUTH_WEAR = new Set(['mask', 'lipstick', 'gag']);
const LOWER_WEAR = new Set(['skirt', 'miniskirt', 'pants', 'shorts', 'jeans', 'trousers', 'panties', 'underwear', 'thighhighs', 'pantyhose', 'stockings', 'leggings', 'bloomers', 'tights', 'belt', 'garter', 'garters', 'hakama', 'thong', 'briefs', 'boxers', 'bottom', 'bottoms', 'legwear', 'sarong', 'loincloth']);

/** A tag as plain words: no weight, no brackets, no underscores. */
const plainLook = (tag: unknown): string => cleanText(tag, 200).toLowerCase()
  .replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/_/g, ' ').trim();

export function shoeKeys(tags: unknown): ReadonlySet<string> {
  const keys = new Set<string>();
  keepTokens(tags, tag => { keys.add(plainLook(tag)); return false; });
  return keys;
}

export function wornPart(tag: unknown, slot: 'upper' | 'lower', shoes?: ReadonlySet<string>): FramePart {
  const text = plainLook(tag);
  if (!text) return slot;
  // An explicit second copy in shoes already covers the feet. Keep this copy with the legs.
  if (slot === 'lower' && shoes?.has(text)) return 'lower';
  if (/\bon (?:the |her |his |their )?head$/.test(text)) return 'hair';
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

// Footwear may be duplicated across shoes and bottoms. Filter this person's tags only, before POV turns them into prose.
export function footwearFilter(action: unknown, view: Frame | null): ((tags: string) => string) | null {
  if (!/barefoot|no[ _]+shoes/i.test(String(action ?? ''))) return null;
  const cues = shoeKeys(action);
  const bare = cues.has('barefoot');
  if (!bare && !cues.has('no shoes')) return null;
  const feet = !view || view.parts.has('feet');
  return tags => keepTokens(tags, tag => {
    const text = plainLook(tag);
    if (text === 'no shoes') return false;
    if (text === 'barefoot') return feet && bare;
    if (!feet) return true;
    if (SHOES.has(text.split(' ').pop()!) || /\b(?:sneaker|heel|sandal|slipper|loafer|clogs?|zori|flip[ -]flops?|platforms?|oxfords?|moccasins?|stilettos?)$/.test(text)) return false;
    return !bare || !/\b(?:socks?|stockings?|pantyhose|tights|(?:knee|thigh|ankle)[ -]?highs?|hosiery|tabi)$/.test(text);
  });
}

// Older actions may still name the crop. Read it for framing, then omit it from the rendered caption.
export function torsoCropTags(tags: string): string {
  return keepTokens(tags, tag => {
    const part = wornPart(tag, 'upper');
    return part !== 'hair' && part !== 'face' && tagWord(tag) !== 'head out of frame';
  });
}

/** The worn tags of `slot` (상의 or 하의) that this framing shows. No frame: all of them, as written. */
export function wornInFrame(tags: unknown, slot: 'upper' | 'lower', frame: Frame | null, shoes?: ReadonlySet<string>): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  return keepTokens(text, tag => {
    const part = wornPart(tag, slot, shoes);
    if (!frame.parts.has(part)) return false;
    // Clothes follow the part, not the spot (one skirt covers all of the hips). Only a face is worn on in spots.
    const only = part === 'face' ? frame.only?.get('face') : undefined;
    if (!only) return true;
    const last = plainLook(tag).split(' ').pop()!;
    return (EYE_WEAR.has(last) && only.has('eyes')) || (MOUTH_WEAR.has(last) && only.has('mouth'));
  });
}

/** The worn tags of `slot` less what sits on `bared`: the half of the body an undress state has uncovered. */
export function wornLess(tags: unknown, slot: 'upper' | 'lower', bared: 'upper' | 'lower', shoes?: ReadonlySet<string>): string {
  return keepTokens(cleanText(tags, 4000), tag => wornPart(tag, slot, shoes) !== bared);
}

/**
 * Where a look tag sits on the body, or `always` for what any part of a person shows (skin, build, species, gender)
 * and for every tag not known here: a look left out by mistake changes who is drawn, one sent needlessly does not.
 * The 외형 slot of a character holds all of these together, so they are told apart tag by tag.
 */
export function lookPart(tag: unknown): FramePart | 'always' {
  const text = plainLook(tag);
  if (!text) return 'always';
  // Hair that is not on a head.
  if (/\b(pubic|leg) hair\b/.test(text)) return 'lower';
  if (/\b(armpit|chest) hair\b/.test(text)) return 'upper';
  if (/\bbody hair\b/.test(text)) return 'always';
  // Skin and fur colour name a body part and still belong to all of it.
  if (/\b(skin|skinned|fur|furry|scales|tan|tanlines?|body)\b/.test(text) && !/\b(hair|eyes?)\b/.test(text)) return 'always';
  if (/\b(hair|ponytail|twintails|twin tails|braids?|bangs|ahoge|bun|buns|sidelocks|pigtails|drills?|bob cut|hime cut|pixie cut|undercut|mohawk|dreadlocks|afro|bald|horns?|antlers|halo)\b/.test(text)) return 'hair';
  if (/\b(animal|cat|fox|dog|wolf|rabbit|bunny|elf|pointy|horse|cow|bear|mouse|tiger|long|fluffy) ears\b/.test(text)) return 'hair';
  if (/\b(eyes?|eyed|eyelashes|eyebrows?|pupils|sclera|heterochromia|tsurime|tareme|jitome|freckles|fangs?|lips|teeth|tongue|beard|mustache|stubble|goatee|facial|face|cheeks?|nose|forehead|whiskers|tusks?|beak|snout)\b/.test(text)) return 'face';
  if (/\bmole (under|on|above|below) (eye|mouth|lip|cheek|nose|face)\b/.test(text)) return 'face';
  if (/\b(breasts?|chest|nipples?|areolae?|cleavage|abs|navel|belly|stomach|midriff|shoulders?|collarbone|back|wings?|armpits?|pectorals?|waist|ribs)\b/.test(text)) return 'upper';
  if (/\b(hands?|fingers?|fingernails?|nails|claws?|palms?|wrists?|paws)\b/.test(text)) return 'hands';
  if (/\b(feet|foot|toes?|toenails?|soles?|hooves|ankles?)\b/.test(text)) return 'feet';
  if (/\b(thighs?|hips?|ass|butt|buttocks|legs?|knees?|calves|tail|tails|penis|pussy|vagina|testicles|anus|pubic|crotch|groin|genitals?|bulge|futanari|clitoris|labia|womb)\b/.test(text)) return 'lower';
  return 'always';
}

/** The spot a look tag sits on, of the eight a close-up can name. null: on its part and on no one spot of it. */
export function lookSpot(tag: unknown): FrameSpot | null {
  const text = plainLook(tag);
  if (/\b(eyes?|eyed|eyelashes|eyebrows?|pupils|sclera|heterochromia|tsurime|tareme|jitome)\b/.test(text)) return 'eyes';
  if (/\b(fangs?|lips?|teeth|tongue|mouth|tusks?|beard|mustache|stubble|goatee)\b/.test(text)) return 'mouth';
  if (/\barmpits?\b/.test(text)) return 'armpits';
  if (/\b(abs|navel|belly|stomach|midriff|waist)\b/.test(text)) return 'belly';
  if (/\banus\b/.test(text)) return 'anus';
  if (/\b(penis|pussy|vagina|testicles|pubic|crotch|groin|genitals?|bulge|futanari|clitoris|labia|womb)\b/.test(text)) return 'genitals';
  if (/\b(ass|butt|buttocks)\b/.test(text)) return 'ass';
  if (/\b(thighs?|legs?|knees?|calves)\b/.test(text)) return 'thighs';
  return null;
}

/**
 * The spot of a face a tag the tagger wrote is about (an expression, a gaze, an act of the mouth). null: the face as
 * a whole (`blush`, `angry`), which a close-up of either spot may carry.
 */
export function faceTagSpot(tag: unknown): 'eyes' | 'mouth' | null {
  const text = plainLook(tag);
  if (/\b(eyes?|eyed|tears?|teary|crying|sobbing|wink|winking|glaring|staring|looking|gaze|eyebrows?|squinting)\b/.test(text)) return 'eyes';
  if (/\b(mouth|lips?|tongue|teeth|smile|smiling|grin|smirk|laughing|pout|drooling|saliva|kiss|kissing|licking|biting|yawning|screaming|shouting)\b/.test(text)) return 'mouth';
  return null;
}

/** The tagger's face tags (expressions, gaze) this framing shows. No frame: all; no face in it: none. */
export function faceTagsInFrame(tags: unknown, frame: Frame | null): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  if (!frame.parts.has('face')) return '';
  const only = frame.only?.get('face');
  if (!only) return text;
  return keepTokens(text, tag => { const spot = faceTagSpot(tag); return !spot || only.has(spot); });
}

/** The tags of a slot whose part is known (부위별 칸): all with the part in frame, of a part shown in spots those on them. */
export function slotInFrame(tags: unknown, part: FramePart, frame: Frame | null): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  if (!frame.parts.has(part)) return '';
  const only = frame.only?.get(part);
  if (!only) return text;
  return keepTokens(text, tag => { const spot = lookSpot(tag); return !!spot && only.has(spot); });
}

/** The look tags this framing shows: what sits on a part in frame, and everything that sits on none. No frame: all. */
export function lookInFrame(tags: unknown, frame: Frame | null, overrides?: { breast?:boolean; eyes?:boolean; hairColor?:boolean; hairStyle?:boolean }): string {
  const text = cleanText(tags, 4000);
  if (!frame || !text) return text;
  return keepTokens(text, tag => {
    const part = lookPart(tag);
    // Legacy appearance strings may contain tags now kept in dedicated fields.
    if (overrides) {
      const plain = plainLook(tag);
      if (overrides.breast !== undefined && isBreastSizeTag(plain)) return overrides.breast;
      if (part === 'face' && overrides.eyes !== undefined && / eyes?$/.test(plain) && isColorPhrase(plain.replace(/ eyes?$/, ''))) {
        return overrides.eyes && (!frame.back || frame.parts.has('face'));
      }
      if (part === 'hair' && /(?:hair|ponytail|twintails|braids?|bangs|ahoge|bun|sidelocks|pigtails|bob cut|bald)$/.test(plain)) {
        const allowed = plain.endsWith(' hair') && isColorPhrase(plain.slice(0,-5)) ? overrides.hairColor : overrides.hairStyle;
        if (allowed !== undefined) return allowed;
      }
    }
    if (part === 'always') return true;
    if (!frame.parts.has(part)) return false;
    const only = frame.only?.get(part);
    if (!only) return true;
    // Older characters keep the size in appearance instead of the dedicated slot.
    if (only.has('belly') && isBreastSizeTag(plainLook(tag))) return true;
    const spot = lookSpot(tag);
    return !!spot && only.has(spot);
  });
}
