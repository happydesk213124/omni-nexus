import { garmentDetails, layerFilter, layers, outerCue } from './underwear';
/**
 * The viewpoint person of a pov shot is no character of the picture. Sent as one (`boy`, at the bottom edge), the
 * model draws a body for them however little of their looks goes along: NovelAI draws what it is given. So they get
 * no caption and no place in the person count: their hands, what is on them, their legs and feet with what is on them
 * when the frame shows them, and what else of them the shot shows between the legs go into the main prompt, and
 * nothing more of them is sent. One rule, for a shot and for a comic
 * cut alike (it was a switch, POV 손만, beside two other ways of saying the same person).
 */
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import type { ShotCharacter } from '../../core/types.ts';
import { expandBaseTokens, resolveCostumeWear } from './costume.ts';
import { dressView, frameOf, lookSpot, wornInFrame, type Frame, type FramePart } from './frame.ts';
import { HALF_BOTTOM_TAGS, halfTopTags, TORN_TOP, TORN_BOTTOM, resolveWearState, wearOf, type WearState } from './wear-state.ts';
import { actsInView, withoutPostures } from './act-tags.ts';
import { normalizeGender, type CharacterInput } from './identity.ts';
import { normalizePenisSize, penisTags } from './looks-fields.ts';
import { povParts } from './pov.ts';
import { characterIsUnderage } from './tags.ts';
import { underageRules, withoutExposureTags } from './underage.ts';

export { isViewpoint } from './pov';

const PREFIX = /^(?:source|target|mutual)#\s*/i;
const HAS_PENIS = /\bpenis\b/i;

/** A worn tag as words of a phrase: a weight, NovelAI's brackets and underscores off. */
const words = (tag: string): string[] => {
  const group = /^-?\d+(?:\.\d+)?::([\s\S]*)::$/.exec(tag.trim());
  if (group) return splitTagTokens(group[1]).flatMap(words);
  const plain = tag.replace(/[{}[\]]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return plain ? [plain] : [];
};

/**
 * One tag for a part of the viewpoint person: `pov wristwatch girl hands`, `pov black thighhighs girl legs`,
 * `pov boy feet`. Said apart (`pov hands, wristwatch`), what they wear is a tag of the whole picture, and NovelAI puts
 * it on whoever it sees: the person looking at them wears the watch. Bound into the part's own tag it stays on that
 * part, and the gender says whose hand it is even with nothing on it. No gender known: `pov hands` as before.
 */
function partTag(items: string[], who: string, part: string): string {
  const worn = [...new Set(items.flatMap(words))];
  return !worn.length && !who && part === 'hands' ? 'pov hands' : ['pov', ...worn, who, part].filter(Boolean).join(' ');
}

// A waist crop can include the waistband without asking the model to draw legs.
function bodyTags(stored: CharacterInput | null | undefined, char: ShotCharacter, worn: ReturnType<typeof resolveCostumeWear>,
  frame: Frame | null, hands: boolean, who: string, outer: WearState, inner: ReturnType<typeof layers>,
  keep: (items: string[]) => string[], minor: boolean, filterLayers: ReturnType<typeof layerFilter>): string[] {
  const state = inner.state;
  const halves = wearOf(state);
  const top = expandBaseTokens(char.attire, worn.attire) || worn.attire;
  const bottoms = expandBaseTokens(char.bottoms, worn.bottoms) || worn.bottoms;
  const on = (part: FramePart): string[] => {
    if (outer === 'completely') return [];
    const view: Frame = { names: [], parts: new Set([part]), back: false, pov: true };
    const tags = joinTags(wornInFrame(bottoms, 'lower', view), wornInFrame(top, 'upper', view));
    if (part !== 'upper' && part !== 'lower') return splitTagTokens(tags);
    const visible = !minor && !!frame?.parts.has(part) && !frame.only?.has(part);
    return splitTagTokens(garmentDetails(filterLayers(tags), part === 'upper' ? 'top' : 'bottom', inner, visible));
  };
  // partTag strips weights from garment names. Keep the weighted cue beside the visible part.
  const garment = (part: 'upper' | 'lower', label: string, extra: string[] = []): string => {
    const upper = part === 'upper', half = upper ? halves.top : halves.bottom;
    const layer = upper ? inner.top : inner.bottom;
    const side = upper ? 'top' : 'bottom';
    const outerTag = layer ? outerCue(outer, side) : '';
    if (layer && label === 'waist') return outerTag;
    if (layer && frame?.only?.has(part) && label !== 'hips') return partTag(keep(extra), who, label);
    const items = layer ? [...(wearOf(outer)[side] === 'off' ? [] : on(part)), ...splitTagTokens(layer)]
      : half === 'off' ? [state === 'completely' ? 'nude' : upper ? 'topless' : 'bottomless'] : on(part);
    const cue = half === 'torn' ? (upper ? TORN_TOP : TORN_BOTTOM) : half === 'half' ? (upper ? halfTopTags(who === 'girl') : HALF_BOTTOM_TAGS) : '';
    const cueOnly = label === 'waist' && frame?.names.includes('upper') && (half === 'half' || half === 'torn');
    const kept = cueOnly ? [] : keep([...items, ...extra]);
    if (label === 'waist' && !kept.length && !cue) return '';
    return joinTags(partTag(kept, who, label), outerTag, cue);
  };
  const slot = (key: 'lower_body' | 'shoes'): string[] => splitTagTokens(cleanText(stored?.[key], 400));
  const result: string[] = [];
  if (hands) {
    const details = outer === 'completely' ? [] : splitTagTokens(cleanText(worn.hands, 400));
    result.push(partTag(keep([...details, ...on('hands')]), who, 'hands'));
  }
  if (!frame) return result;
  if (frame.parts.has('upper')) result.push(garment('upper', 'torso'));
  const spots = frame.only?.get('lower');
  if (frame.parts.has('lower') && (!spots || spots.has('thighs'))) {
    result.push(garment('lower', spots ? 'thighs' : 'legs', slot('lower_body')));
  } else if (frame.parts.has('upper') && !frame.parts.has('lower') && dressView(frame, 'wear')?.parts.has('lower')) {
    result.push(garment('lower', 'waist'));
  }
  if (inner.bottom && (spots?.has('genitals') || spots?.has('ass'))) {
    result.push(garment('lower', 'hips'));
  }
  if (frame.parts.has('feet')) result.push(partTag(keep([...on('feet'), ...(outer === 'completely' ? [] : slot('shoes'))]), who, 'feet'));
  return result;
}

// What the viewpoint person does with their tongue: their own verbs only (a `target` verb is done to them).
const TONGUE = /\b(?:tongue|tongues|licking|licks?|french kiss(?:ing)?)\b/i;

/**
 * Their lips, and their tongue when they use it, when the frame the tagger wrote shows their mouth (`mouth, pov`:
 * they kiss or lick someone): what of their looks sits on the mouth (red lips, fangs, lipstick) bound into the lips'
 * tag. Nothing else of their face goes: no eyes, no hair, no expression.
 */
function mouthOf(stored: CharacterInput | null | undefined, char: ShotCharacter, worn: ReturnType<typeof resolveCostumeWear>, said: Frame | null, who: string, keep: (items: string[]) => string[]): string[] {
  if (!said?.names.includes('mouth')) return [];
  const looks = splitTagTokens(joinTags(cleanText((stored as Record<string, unknown> | null | undefined)?.face, 400), cleanText(worn.appearance ?? stored?.appearance, 4000), cleanText(worn.attire, 4000), cleanText(worn.accessories, 4000)))
    .filter(tag => lookSpot(tag) === 'mouth' || /\blipstick\b/i.test(tag));
  const verbs = splitTagTokens(joinTags(char.pose, char.action, char.left_hand, char.right_hand, char.source, char.mutual, char.mouth_expression)).map(tag => tag.replace(PREFIX, ''));
  return [partTag(keep(looks), who, 'lips'), verbs.some(tag => TONGUE.test(tag)) ? partTag([], who, 'tongue') : ''].filter(Boolean);
}

/**
 * What of the viewpoint person goes into the main prompt. Their own caption would carry `source#grab`; here it is
 * the plain verb, since the main prompt has no characters to pair it between.
 */
export function viewpointMainTags(
  stored: CharacterInput | null | undefined,
  char: ShotCharacter,
  options: Parameters<typeof underageRules>[0] = undefined,
  besideMinor = false,
): string {
  const worn = resolveCostumeWear(stored || {}, char.costume, stored?.active_costume);
  // Whose hand it is: a costume of another gender is drawn as that gender (as a caption is).
  const sex = normalizeGender(char.gender) || normalizeGender(worn.gender) || normalizeGender(stored?.gender);
  const who = sex === 'girl' || sex === 'boy' ? sex : '';
  // What is worn goes inside a part's tag, past the tag-by-tag filter below: for someone drawn under 18 it is filtered
  // here first, by the same list.
  const minor = besideMinor || characterIsUnderage(stored, char, underageRules(options));
  const keep = (items: string[]): string[] => minor ? splitTagTokens(withoutExposureTags(items.join(', '))) : items;
  const state = minor ? 'clothed' : resolveWearState(char, stored?.wear_state);
  const dressed = { ...stored, ...worn };
  const inner = layers(dressed, char, state, options);
  const filterLayers = layerFilter(dressed, options, inner);
  const acts = splitTagTokens(filterLayers(joinTags(char.pose, char.left_hand, char.right_hand, char.action, char.source, char.target, char.mutual)))
    .map(tag => tag.replace(PREFIX, '').trim()).filter(Boolean)
    // `pov hands` the tagger wrote is said by the hands' own tag.
    .filter(tag => !/^pov hands?$/i.test(tag));
  // What of them the shot shows: their frame (`hands, pov`, `lower, pov`), or the older list (hands, and the hips when
  // it names what is there). Their own tags are read against it as anyone's are: no face, no posture.
  const said = frameOf(char.frame), old = povParts(char.pov);
  if ((said?.pov && !said.parts.size && !said.names.length) || (!said && old?.size === 0)) return 'pov';
  const parts = new Set<FramePart>(said ? said.parts : ['hands', ...(old?.has('penis') || old?.has('bottoms') ? ['lower' as const] : [])]);
  if (acts.some(tag => HAS_PENIS.test(tag))) parts.add('lower');
  parts.delete('hair'); parts.delete('face');
  const view: Frame = { names: [], parts, back: false, pov: true };
  // 성기 칸 · 직접 입력: the typed tags go with `penis` (looks-fields.ts `penisTags`); for someone drawn as under 18 only
  // a size is read, which the guard below takes out.
  const size = (characterIsUnderage(stored, char, underageRules(options)) ? normalizePenisSize(stored?.penis_size) : penisTags(stored?.penis_size)) || 'penis';
  const own = splitTagTokens(withoutPostures(actsInView(acts.join(', '), view))).map(tag => tag.toLowerCase() === 'penis' ? size : tag);
  // Between the legs only when the shot says it is in the picture: the older list names it, or their action does.
  const shown = old?.has('penis') === true || own.some(tag => HAS_PENIS.test(tag));
  const tags = joinTags('pov', ...bodyTags(stored, char, worn, said, parts.has('hands'), who, state, inner, keep, minor, filterLayers),
    ...mouthOf(stored, char, worn, said, who, keep), ...own, ...keep(splitTagTokens(filterLayers(expandBaseTokens(char.accessories, '')))), !inner.bottom && shown && !own.some(tag => HAS_PENIS.test(tag)) ? size : '');
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미성년으로 그려지는 시점 인물은 메인 프롬프트에서도 노출 태그를 뺀다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (characterIsUnderage(stored, char, underageRules(options))) {
    return withoutExposureTags(splitTagTokens(tags).filter(tag => !HAS_PENIS.test(tag)).join(', '));
  }
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  return tags;
}
