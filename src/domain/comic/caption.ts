import { layers } from '../character/underwear';
import { framedCaption } from '../character/framed-caption';
/**
 * Comic char caption: roster looks + resolved costume (not action) + pose + bubble.
 * Dialogue uses the same `korean text:문장` form as illustration speech — quoted
 * `korean text, "문장"` is what V5 garbles on the first comic page.
 *
 * A close-up cut is a view like any other: the looks and clothes of what it closes in on. Only a cross-section cut sends no saved looks (it is a view inside a body).
 */
import type { CharacterRecord, ShotCharacter } from '../../core/types.ts';
import { cleanText, joinTags } from '../../core/util/text.ts';
import { characterIsUnderage, composeCharacterCaptionTags } from '../character/tags.ts';
import { underageRules, withoutExposureTags } from '../character/underage.ts';
import { speechCaptionTag, speechStyleFromCard, type SpeechStyle } from '../nai/speech.ts';
import { normalizeComicCutKind } from './page.ts';
import { resolveComicSlotCostume } from './costume.ts';
import { closeupView, decideFrame, frameFromTags, resolveView } from '../character/frame.ts';
import { HALF_BOTTOM_TAGS, HALF_TOP_TAGS, TORN_TOP, TORN_BOTTOM, resolveWearState, type WearState } from '../character/wear-state';

/** A cross-section cut's word for the undress state its person is in. Dressed says nothing. */
const INSIDE_STATE: Record<WearState, string> = { clothed: '', torn: joinTags(TORN_TOP, TORN_BOTTOM),
  top_torn: TORN_TOP, bottom_torn: TORN_BOTTOM,
  top_torn_bottom_half: joinTags(TORN_TOP, HALF_BOTTOM_TAGS), top_half_bottom_torn: joinTags(HALF_TOP_TAGS, TORN_BOTTOM),
  top_torn_bottomless: joinTags(TORN_TOP, 'bottomless'), topless_bottom_torn: joinTags('topless', TORN_BOTTOM),
  top_half: HALF_TOP_TAGS, bottom_half: HALF_BOTTOM_TAGS, half: joinTags(HALF_TOP_TAGS, HALF_BOTTOM_TAGS),
  topless: 'topless', bottomless: 'bottomless', topless_bottom_half: joinTags('topless', HALF_BOTTOM_TAGS), top_half_bottomless: joinTags(HALF_TOP_TAGS, 'bottomless'), completely: 'completely nude' };

export function comicSpeechCaption(bubble: unknown, text: unknown, style: SpeechStyle = {}): string {
  const kind = cleanText(bubble, 40).toLowerCase();
  const shape = kind === 'thought' || kind === 'think' ? 'thought bubble'
    : kind === 'narration' || kind === 'narrator' || kind === 'box' ? 'narration box' : 'speech bubble';
  return speechCaptionTag(text, undefined, style, shape);
}

export function comicSlotFraming(slot: ShotCharacter, alone?: boolean) {
  // What of them the cut shows is decided as for any shot character (frame.ts `resolveView`): their `frame`, a cut of
  // the kind upperbody, or the framing tags in their action. A close-up cut that says none of these (a reply in the
  // older format) is still a view: of what its base and their action name (`closeupView`). It used to send no saved
  // looks at all, and a chest close-up with no top was drawn bare.
  // Only a cross-section cut has nobody's looks to send: it is a view inside a body.
  const kind = normalizeComicCutKind((slot as { cut_kind?: unknown }).cut_kind);
  const written = frameFromTags(slot.pose, slot.action, slot.gaze, slot.left_hand, slot.right_hand).decided;
  const said = decideFrame((slot as { frame?: unknown }).frame).decided || kind === 'upperbody' || written;
  const decided = said || kind === 'closeup';
  const view = !said && kind === 'closeup' ? closeupView(slot.cut_base, slot.action)
    : resolveView(slot, { upperCut: kind === 'upperbody', camera: slot.cut_base, alone: kind === 'normal' && alone });
  return { kind, decided, view };
}

export function composeComicSlotCaption(
  stored: Partial<CharacterRecord> | null | undefined,
  slot: ShotCharacter & { bubble?: unknown },
  options: import('../character/frame-settings').FrameOptions & { alone?: boolean; underwear_enabled?: boolean; character_height?: unknown; character_age?: unknown; beside_minor?: unknown; speech_bubble_weight?: unknown; speech_huge_text?: unknown; speech_text_weight?: unknown; } = {},
): string {
  const { kind, decided, view } = comicSlotFraming(slot, options.alone);
  if (!decided && kind === 'cross_section') {
    // The state they are in goes along, as one plain word: with nothing said the cut dressed someone the cut before
    // had undressed. No clothes and no anatomy: nothing of their outside is in view.
    const bare = joinTags(composeCharacterCaptionTags(null, {
      action: slot.action,
      source: slot.source,
      target: slot.target,
      mutual: slot.mutual,
      sex: slot.sex,
    }), INSIDE_STATE[layers(stored, slot, resolveWearState(slot, stored?.wear_state), options).state]);
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 외형만 빠질 뿐 누군지는 그대로다. 미성년으로 그려지는 캐릭터는 단면 컷에서도 노출 태그를 뺀다 (underage.ts).
    // ╚══════════════════════════════════════════════════════════════════════════╝
    const looks = options.beside_minor === true || characterIsUnderage(stored, slot, underageRules(options)) ? withoutExposureTags(bare) : bare;
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
    // ╚══════════════════════════════════════════════════════════════════════════╝
    const speech = comicSpeechCaption(slot.bubble, slot.speech || slot.text, speechStyleFromCard(options));
    if (!speech) return looks;
    return looks ? `${looks}, ${speech}` : speech;
  }
  // Older comic replies may supply clothing tags in costume instead of a catalog pick.
  const wear = slot.costume ? resolveComicSlotCostume(stored, slot.costume) : null;
  const actor = wear?.mode === 'raw'
    ? { ...slot, costume: '', attire: slot.attire || wear.attire, bottoms: slot.bottoms || '' }
    : slot;
  const looks = framedCaption(stored, actor, view, kind === 'normal' ? decideFrame(slot.frame).decided : decided, options);
  const speech = comicSpeechCaption(slot.bubble, slot.speech || slot.text, speechStyleFromCard(options));
  // Dialogue commas must survive; joinTags would split `korean text:안돼, 가지마`.
  const caption = speech ? (looks ? `${looks}, ${speech}` : speech) : looks;
  return caption;
}
