/**
 * POV 손만 (`card.pov_hands_only`): the viewpoint person is no character of the picture. Sent as one (`boy`, at the
 * bottom edge), the model draws a body for them however little of their looks goes along. So they get no caption and
 * no place in the person count: their hands, what is on them, and what else of them the shot shows between the legs
 * go into the main prompt, and nothing more of them is sent.
 */
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import type { ShotCharacter } from '../../core/types.ts';
import { resolveCostumeWear } from './costume.ts';
import { frameOf, wornPart } from './frame.ts';
import type { CharacterInput } from './identity.ts';
import { normalizePenisSize } from './looks-fields.ts';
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
  // What is on their hands: the 손 slot, and whatever in 상의 is worn there.
  const onHands = [...splitTagTokens(cleanText(worn.hands, 400)), ...splitTagTokens(cleanText(worn.attire, 4000)).filter(tag => wornPart(tag, 'upper') === 'hands')];
  const acts = splitTagTokens(joinTags(char.pose, char.left_hand, char.right_hand, char.action, char.source, char.target, char.mutual))
    .map(tag => tag.replace(PREFIX, '').trim()).filter(Boolean);
  const frame = frameOf(char.frame);
  // In the picture only when the shot says so: the older list names it, a frame reaches the hips, or their action has it.
  const shown = povParts(char.pov)?.has('penis') === true || frame?.parts.has('lower') === true || acts.some(tag => HAS_PENIS.test(tag));
  const size = normalizePenisSize(stored?.penis_size) || 'penis';
  const own = acts.map(tag => tag.toLowerCase() === 'penis' ? size : tag);
  const tags = joinTags('pov', 'pov hands', ...onHands, ...own, shown && !own.some(tag => HAS_PENIS.test(tag)) ? size : '');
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
