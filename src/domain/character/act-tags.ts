/**
 * The tags a tagger writes of a person (action, pose, gaze, acts), read against what the picture shows of them.
 *
 * NovelAI draws every tag it is given. A smile on a chest close-up brings the face in, `deep penetration` on a shot
 * that ends at the waist everything below it. So what a tag needs to be seen is asked of each one, and one whose part
 * is out of the picture is not sent. A posture (`sitting`, `lying`) is never held back: it does not pull a close-up
 * out to a whole body, and it still shapes the angle and the hair (the user's call; it was held back from 2f2bb59d). A tag not known here
 * needs nothing and always goes: what is left out by mistake cannot be put back by the model.
 */
import { cleanText, splitTagTokens } from '../../core/util/text.ts';
import { faceTagSpot, isUpperCrop, showsWhole, type Frame } from './frame.ts';

export type ActNeed = 'face' | 'lower';

// The whole body's bearing. Always said of a person drawn; never of the viewpoint person, who is not one (pov-hands.ts).
const POSTURE = /^(?:standing|standing on one leg|sitting|sitting on .*|kneeling|on one knee|squatting|crouching|all fours|lying|lying on .*|on back|on stomach|on side|seiza|wariza|yokozuwari|indian style|bent over|leaning forward|leaning back|leaning on .*|reclining|arched back|walking|running|jumping|floating|fetal position|top-down bottom-up|prone|supine)$/;
/** `tags` less the postures: for the viewpoint person, whose body is never drawn. */
export function withoutPostures(tags: unknown): string {
  return splitTagTokens(cleanText(tags, 4000)).filter(tag => !POSTURE.test(plain(tag))).join(', ');
}

const plain = (tag: string): string => tag.toLowerCase()
  .replace(/^(?:source|target|mutual)#\s*/, '').replace(/^-?\d+(?:\.\d+)?::|::$/g, '').replace(/[(){}[\]]/g, '').replace(/:-?\d+(?:\.\d+)?$/, '').replace(/_/g, ' ').trim();

// On a face: an expression, where the eyes look, what the mouth does.
const FACE = /^(?:smile|smiling|grin|smirk|evil smile|light smile|sad smile|laughing|blush|full-face blush|nose blush|light blush|frown|pout|angry|annoyed|sad|happy|embarrassed|surprised|scared|shy|nervous|worried|serious|expressionless|crying|crying with eyes open|tears|teary eyes|tearing up|sobbing|ahegao|drooling|saliva|open mouth|closed mouth|parted lips|tongue|tongue out|closed eyes|half-closed eyes|wide-eyed|wink|one eye closed|eye contact|rolling eyes|rolled eyes|clenched teeth|licking lips|biting lip|lip biting|naughty face|torogao|fucked silly|heavy breathing|gasping|panting|moaning|screaming|shouting|sweatdrop|raised eyebrows?|furrowed brow|glaring|staring|:d|:o|:3|;\)|\^ \^|>:\(|looking (?:at|away|down|up|back|to the side|ahead|afar)(?: .*)?|.* eyes|.* expression)$/;
// What happens below the waist: an act between the legs, or the parts themselves.
const LOWER = /^(?:sex|vaginal|anal|penetration|deep penetration|imminent penetration|insertion|sex from behind|standing sex|missionary|cowgirl position|reverse cowgirl position|girl on top|boy on top|doggystyle|mating press|spooning|piledriver|prone bone|suspended congress|full nelson|straddling|leg lock|spread legs|legs apart|legs up|m legs|fingering|cunnilingus|handjob|footjob|thigh sex|buttjob|grinding|tribadism|pussy juice|creampie|cum in pussy|cum in ass|cum overflow|cum on (?:ass|pussy|thighs|legs|lower body|stomach)|after sex|after vaginal|after anal|spread pussy|spread ass|ass grab|pussy|penis|.* penis|erection|anus|testicles|clitoris|pubic hair|dildo|vibrator|object insertion|pov crotch)$/;

/** What the picture must show for this tag to be said. null: nothing, it always goes. */
export function actNeeds(tag: unknown): ActNeed | null {
  const text = plain(cleanText(tag, 200));
  if (!text) return null;
  if (LOWER.test(text)) return 'lower';
  if (FACE.test(text)) return 'face';
  return null;
}

/** A body is in the picture to carry a posture: the hips, or the chest with the head above it. A chest, a face, a hand or a spot alone is not one. */
export function frameShowsTorso(frame: Frame | null): boolean {
  if (!frame) return true;
  return showsWhole(frame, 'lower') || (showsWhole(frame, 'upper') && (frame.parts.has('face') || frame.parts.has('hair')));
}

function shown(need: ActNeed | null, frame: Frame, tag = ''): boolean {
  if (!need) return true;
  if (need === 'face') {
    if (!frame.parts.has('face')) return false;
    // A close-up of the eyes carries no smile, one of the mouth no gaze.
    const only = frame.only?.get('face'), spot = only ? faceTagSpot(plain(tag)) : null;
    return !only || !spot || only.has(spot);
  }
  if (need === 'lower') {
    if (!frame.parts.has('lower')) return isUpperCrop(frame);
    // An act between the legs is seen at the crotch, the anus or the ass; a close-up of thighs does not show it.
    const only = frame.only?.get('lower');
    return !only || only.has('genitals') || only.has('anus') || only.has('ass');
  }
  return true;
}

/**
 * `tags` with only what this framing shows. No frame: all of them, as written. A weighted group (`2::a, b::`) is
 * opened, filtered and closed again. `only`: ask of these needs alone (a contact verb is held back for the hips
 * being out of the picture, never for a face: `source#kiss` belongs to both people whichever of them shows theirs).
 */
export function actsInView(tags: unknown, frame: Frame | null, only?: readonly ActNeed[], lowerAllowed?: boolean): string {
  const text = cleanText(tags, 4000);
  if (!text || (!frame && lowerAllowed !== false)) return text;
  const keep = (tag: string): boolean => {
    const need = actNeeds(tag);
    if (need === 'lower' && lowerAllowed !== undefined) return lowerAllowed;
    return !frame || !need || (only && !only.includes(need)) || shown(need, frame, tag);
  };
  const walk = (value: string): string => splitTagTokens(value).flatMap(tag => {
    const group = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    if (!group) return keep(tag) ? [tag] : [];
    // One tag in a weight (`2::sex::`) is that tag; several are opened.
    if (!group[2]!.includes(',')) return keep(group[2]!) ? [tag] : [];
    const kept = walk(group[2]!);
    return kept ? [`${group[1]}::${kept}::`] : [];
  }).join(', ');
  return walk(text);
}

/**
 * The scene's own tags (camera, situation, action) for a picture of these people: what happens below the waist is
 * retained for waist crops too. Anyone with no framing shows everything.
 */
export function sceneActsInView(tags: unknown, frames: ReadonlyArray<Frame | null>): string {
  const text = cleanText(tags, 4000);
  if (!text || !frames.length || frames.some(frame => !frame || frame.parts.has('lower') || isUpperCrop(frame))) return text;
  return splitTagTokens(text).filter(tag => actNeeds(tag) !== 'lower').join(', ');
}
