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
import { frameOf, lookSpot, wornInFrame, type Frame, type FramePart } from './frame.ts';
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

// Combine isolated parts before adding POV. An independent POV cue can widen a tight crop.
function bodyTags(char: ShotCharacter, worn: ReturnType<typeof resolveCostumeWear>,
  frame: Frame | null, hands: boolean, who: string, outer: WearState, inner: ReturnType<typeof layers>,
  keep: (items: string[]) => string[], minor: boolean, filterLayers: ReturnType<typeof layerFilter>, explicitPenis: boolean): string[] {
  const top = expandBaseTokens(char.attire, worn.attire) || worn.attire;
  const bottoms = expandBaseTokens(char.bottoms, worn.bottoms) || worn.bottoms;
  const spots = frame?.only?.get('lower');
  const torso = frame?.parts.has('upper'), legs = frame?.parts.has('lower') && !spots;
  const wide = torso || legs;
  const halves = wearOf(inner.state), clothes = wearOf(outer);
  const legsOnly = /\blegs?\b/i.test(String(char.frame));
  const limbCrop = !wide && (!frame || frame.names.every(name =>
    name === 'hands' || name === 'feet' || (name === 'thighs' && legsOnly)));
  const build = splitTagTokens(worn.appearance).filter(t => /^(?:slender|slim|muscular|athletic|petite|lean|chubby|toned|skinny|plump|athletic build|delicate build)$/i.test(t));
  const details: string[] = [], result: string[] = [];
  const slot = (key: 'hands' | 'upper_body' | 'lower_body' | 'shoes') => splitTagTokens(cleanText(worn[key], 400));
  function part(items: string[], label: string): void {
    const kept = keep(items);
    if (wide) { result.push(partTag(kept, who, label)); return; }
    const mods = [...new Set(kept.flatMap(words))];
    // "slim legs" already names the part.
    const named = mods.some(t => t.toLowerCase().endsWith(' ' + label));
    if (limbCrop) {
      const description = mods.join(' ');
      const link = label === 'hands' ? ' with ' : ' in ';
      details.push(named ? description : description ? label + link + description : label);
      return;
    }
    details.push(named ? mods.join(' ') : [...mods, mods.length ? who : '', label].filter(Boolean).join(' '));
  }
  function on(p: FramePart): string[] {
    if (outer === 'completely') return [];
    const view: Frame = { names: [], parts: new Set([p]), back: false, pov: true };
    const tags = joinTags(wornInFrame(bottoms, 'lower', view), wornInFrame(top, 'upper', view));
    if (p !== 'upper' && p !== 'lower') return splitTagTokens(tags);
    const visible = !minor && !!frame?.parts.has(p) && !frame.only?.has(p);
    return splitTagTokens(garmentDetails(filterLayers(tags), p === 'upper' ? 'top' : 'bottom', inner, visible));
  }
  function garment(side: 'top' | 'bottom', label: string, extra: string[]): void {
    const upper = side === 'top', half = halves[side];
    const items = clothes[side] === 'off' ? [] : on(upper ? 'upper' : 'lower');
    if (inner[side]) items.push(...splitTagTokens(inner[side]));
    else if (half === 'off' && wide) items.push(inner.state === 'completely' ? 'completely nude' : upper ? 'topless' : 'bottomless');
    part([...items, ...extra], label);
    if (inner[side]) result.push(outerCue(outer, side));
    if (half === 'torn') result.push(upper ? TORN_TOP : TORN_BOTTOM);
    if (half === 'half') result.push(upper ? halfTopTags(who === 'girl') : HALF_BOTTOM_TAGS);
  }

  if (hands) {
    const fingers = slot('hands').filter(t => outer !== 'completely' || /\b(?:fingers?|nails?|fingernails?|palms?|claws?)\b/i.test(t));
    part([...fingers, ...on('hands')], 'hands');
  }
  if (wide) {
    const upper = [...build, ...slot('upper_body')];
    const lower = slot('lower_body').filter(t => !HAS_PENIS.test(t));
    if (torso && legs && inner.state === 'completely') {
      part(['completely nude', ...upper, ...lower], 'body');
    } else {
      if (torso) garment('top', 'torso', upper);
      if (legs) garment('bottom', 'legs', lower);
      // An intact waistband can show at the edge, but never ask for an off-screen undress state.
      else if (frame?.names.includes('upper') && clothes.bottom === 'on') {
        const waist = on('lower');
        if (waist.length) part(waist, 'waist');
      }
    }
  }
  if (spots?.has('thighs')) {
    const traits = slot('lower_body').filter(t => /\b(?:legs?|knees?|calves|thighs?)\b/i.test(t));
    part([...(clothes.bottom === 'off' ? [] : on('lower')), ...traits], legsOnly ? 'legs' : 'thighs');
  }
  if (explicitPenis && !wide) details.push('penis');
  if (spots?.has('genitals') || spots?.has('ass')) {
    if (!explicitPenis || inner.bottom) garment('bottom', spots.has('ass') ? 'hips' : 'crotch', []);
    else if (halves.bottom === 'half') result.push(HALF_BOTTOM_TAGS);
    else if (halves.bottom === 'torn') result.push(TORN_BOTTOM);
  }
  if (frame?.parts.has('feet')) part([...on('feet'), ...(outer === 'completely' ? [] : slot('shoes'))], 'feet');
  if (frame?.names.includes('mouth')) {
    const looks = splitTagTokens(joinTags(worn.face, worn.appearance, worn.attire, worn.accessories))
      .filter(tag => lookSpot(tag) === 'mouth' || /\blipstick\b/i.test(tag));
    const verbs = splitTagTokens(joinTags(char.pose, char.action, char.left_hand, char.right_hand, char.source, char.mutual, char.mouth_expression));
    part(looks, 'lips');
    if (verbs.some(tag => TONGUE.test(tag))) part([], 'tongue');
  }
  if (details.length) {
    // One owner for the entire crop, even when several limbs share the same POV tag.
    const owner = limbCrop ? [...new Set(build), who ? who + "'s" : ''] : [];
    result.unshift(['only', ...owner, details.join(' and '), 'pov'].filter(Boolean).join(' '));
  }
  return result;
}

// What the viewpoint person does with their tongue: their own verbs only (a `target` verb is done to them).
const TONGUE = /\b(?:tongue|tongues|licking|licks?|french kiss(?:ing)?)\b/i;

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
    .filter(tag => !/^pov(?: hands?)?$/i.test(tag));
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
  const size = (minor ? normalizePenisSize(worn.penis_size) : penisTags(worn.penis_size)) || 'penis';
  const own = splitTagTokens(withoutPostures(actsInView(acts.join(', '), view))).map(tag => tag.toLowerCase() === 'penis' ? size : tag);
  const covered = inner.details?.bottom && wearOf(inner.state).bottom === 'on';
  const explicit = !minor && !covered && said?.names.includes('genitals') === true
    && /\bpenis\b/i.test(String(char.frame)) && (who === 'boy' || !!worn.penis_size);
  const shown = explicit || old?.has('penis') === true || own.some(tag => HAS_PENIS.test(tag));
  const visible = joinTags(...bodyTags(char, worn, said, parts.has('hands'), who, state, inner, keep, minor, filterLayers, explicit));
  const tags = joinTags(visible || 'pov', ...own, ...keep(splitTagTokens(filterLayers(expandBaseTokens(char.accessories, '')))),
    !minor && !covered && shown && (explicit || !own.some(tag => HAS_PENIS.test(tag))) ? size : '');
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
