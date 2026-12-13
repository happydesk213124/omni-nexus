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
import { frameOf, lookSpot, wornInFrame, wornLess, wornPart, type Frame, type FramePart } from './frame.ts';
import { resolveWearState, wearOf } from './wear-state.ts';
import { actsInView, withoutPostures } from './act-tags.ts';
import { normalizeGender, type CharacterInput } from './identity.ts';
import { normalizePenisSize, penisTags } from './looks-fields.ts';
import { povParts } from './pov.ts';
import { characterIsUnderage } from './tags.ts';
import { underageRules, withoutExposureTags } from './underage.ts';

/** The person a shot is seen through: named by a frame that ends in `pov`, or by the older `pov` list. */
export function isViewpoint(char: Pick<ShotCharacter, 'pov' | 'frame'> | null | undefined): boolean {
  if (!char) return false;
  return frameOf(char.frame)?.pov === true || povParts(char.pov) !== null;
}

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

/**
 * Their legs and feet, when the frame the tagger wrote shows them (`feet, pov`: someone at their feet, licking or
 * kissing them): what they wear there and the 하체 · 신발 slots, else NovelAI draws bare legs or dresses them as it
 * likes. Only by a written frame: hips added for an act between the legs, or the older `pov` list, send no clothes
 * (that list's clothes were never sent). A close-up of the hips alone (crotch, ass) is no leg; one of the thighs is.
 * A half the wear state bared wears nothing.
 */
function legsOf(stored: CharacterInput | null | undefined, char: ShotCharacter, worn: ReturnType<typeof resolveCostumeWear>, said: Frame | null, who: string, keep: (items: string[]) => string[]): string[] {
  if (!said) return [];
  const spots = said.only?.get('lower');
  const legs = said.parts.has('lower') && (!spots || spots.has('thighs')), feet = said.parts.has('feet');
  if (!legs && !feet) return [];
  const state = resolveWearState(char, stored?.wear_state), halves = wearOf(state);
  const bottoms = expandBaseTokens(char.bottoms, worn.bottoms) || worn.bottoms;
  // Legwear and shoes may sit in 상의 too (as gloves do): each worn tag goes by what it is.
  const on = (part: FramePart): string[] => {
    if (state === 'completely') return [];
    const view: Frame = { names: [], parts: new Set([part]), back: false, pov: true };
    const bared = (tags: string, slot: 'upper' | 'lower'): string => halves.bottom === 'off' ? wornLess(tags, slot, 'lower') : tags;
    return splitTagTokens(joinTags(bared(wornInFrame(bottoms, 'lower', view), 'lower'), bared(wornInFrame(worn.attire, 'upper', view), 'upper')));
  };
  const slot = (key: 'lower_body' | 'shoes'): string[] => splitTagTokens(cleanText((stored as Record<string, unknown> | null | undefined)?.[key], 400));
  return [
    legs ? partTag(keep([...on('lower'), ...slot('lower_body')]), who, spots ? 'thighs' : 'legs') : '',
    feet ? partTag(keep([...on('feet'), ...(state === 'completely' ? [] : slot('shoes'))]), who, 'feet') : '',
  ].filter(Boolean);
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
): string {
  const worn = resolveCostumeWear(stored || {}, char.costume, stored?.active_costume);
  // Whose hand it is: a costume of another gender is drawn as that gender (as a caption is).
  const sex = normalizeGender(char.gender) || normalizeGender(worn.gender) || normalizeGender(stored?.gender);
  const who = sex === 'girl' || sex === 'boy' ? sex : '';
  // What is worn goes inside a part's tag, past the tag-by-tag filter below: for someone drawn under 18 it is filtered
  // here first, by the same list.
  const minor = characterIsUnderage(stored, char, underageRules(options));
  const keep = (items: string[]): string[] => minor ? splitTagTokens(withoutExposureTags(items.join(', '))) : items;
  // What is on their hands: the 손 slot, and whatever in 상의 is worn there.
  const onHands = [...splitTagTokens(cleanText(worn.hands, 400)), ...splitTagTokens(cleanText(worn.attire, 4000)).filter(tag => wornPart(tag, 'upper') === 'hands')];
  const acts = splitTagTokens(joinTags(char.pose, char.left_hand, char.right_hand, char.action, char.source, char.target, char.mutual))
    .map(tag => tag.replace(PREFIX, '').trim()).filter(Boolean)
    // `pov hands` the tagger wrote is said by the hands' own tag.
    .filter(tag => !/^pov hands?$/i.test(tag));
  // What of them the shot shows: their frame (`hands, pov`, `lower, pov`), or the older list (hands, and the hips when
  // it names what is there). Their own tags are read against it as anyone's are: no face, no posture.
  const said = frameOf(char.frame), old = povParts(char.pov);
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
  const tags = joinTags('pov', parts.has('hands') ? partTag(keep(onHands), who, 'hands') : '', ...mouthOf(stored, char, worn, said, who, keep), ...legsOf(stored, char, worn, said, who, keep), ...own, shown && !own.some(tag => HAS_PENIS.test(tag)) ? size : '');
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
