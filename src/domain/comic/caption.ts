import { resolveCostumeWear } from '../character/costume';
/**
 * Comic char caption: roster looks + resolved costume (not action) + pose + bubble.
 * Dialogue uses the same `korean text:문장` form as illustration speech — quoted
 * `korean text, "문장"` is what V5 garbles on the first comic page.
 *
 * A close-up cut is a view like any other: the looks and clothes of what it closes in on. The opt-in half caption
 * sends those looks at low strength. Only a cross-section cut sends no saved looks (it is a view inside a body).
 */
import type { CharacterRecord, ShotCharacter } from '../../core/types.ts';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import { characterIsUnderage, composeCharacterCaptionTags, isClothingTag } from '../character/tags.ts';
import { underageRules, withoutExposureTags } from '../character/underage.ts';
import { speechCaptionTag, speechStyleFromCard, type SpeechStyle } from '../nai/speech.ts';
import { normalizeComicCutKind } from './page.ts';
import { resolveComicSlotCostume } from './costume.ts';
import { closeupView, decideFrame, frameFromTags, framingTags, resolveView, withoutBodySpots } from '../character/frame.ts';
import { weightCharacterPrompt, stripCharacterEmphasis, normalizeCharacterWeight } from '../prompt/character-weight';
import { parseWearState, resolveWearState, type WearState } from '../character/wear-state';

/** A cross-section cut's word for the undress state its person is in. Dressed says nothing. */
const INSIDE_STATE: Record<WearState, string> = { clothed: '', torn: 'torn clothes', top_half: 'open clothes', bottom_half: 'clothes pull', half: 'open clothes, clothes pull',
  topless: 'topless', bottomless: 'bottomless', topless_bottom_half: 'topless, clothes pull', top_half_bottomless: 'open clothes, bottomless', completely: 'completely nude' };

export function comicCloseupCharacterInstruction(enabled: boolean, weight: unknown = 0.5): string {
  return enabled
    ? `Close-up character tags ON: for closeup cuts, include costume and wear_state as continuity data even if earlier rules omit them. Preserve now_wearing and the latest clothing state unless the prose explicitly changes them; do not dress or undress a character just because the camera zooms. Do not copy roster looks into action/base; the application adds only character appearance at weight ${normalizeCharacterWeight(weight)}, preserving costume, clothing-state, action and speech weights. Cross_section exclusions remain unchanged.`
    : '';
}

export function comicSpeechCaption(bubble: unknown, text: unknown, style: SpeechStyle = {}): string {
  const kind = cleanText(bubble, 40).toLowerCase();
  const shape = kind === 'thought' || kind === 'think' ? 'thought bubble'
    : kind === 'narration' || kind === 'narrator' || kind === 'box' ? 'narration box' : 'speech bubble';
  return speechCaptionTag(text, undefined, style, shape);
}

export function composeComicSlotCaption(
  stored: Partial<CharacterRecord> | null | undefined,
  slot: ShotCharacter & { bubble?: unknown },
  options: { character_height?: unknown; character_age?: unknown; beside_minor?: unknown; comic_closeup_character_half?: unknown; comic_closeup_character_weight?: unknown; speech_bubble_weight?: unknown; speech_huge_text?: unknown; speech_text_weight?: unknown; } = {},
): string {
  // What of them the cut shows is decided as for any shot character (frame.ts `resolveView`): their `frame`, a cut of
  // the kind upperbody, or the framing tags in their action. A close-up cut that says none of these (a reply in the
  // older format) is still a view: of what its base and their action name (`closeupView`). It used to send no saved
  // looks at all, and a chest close-up with no top was drawn bare.
  // Only a cross-section cut has nobody's looks to send: it is a view inside a body.
  const kind = normalizeComicCutKind((slot as { cut_kind?: unknown }).cut_kind);
  const written = frameFromTags(slot.action).decided;
  const said = decideFrame((slot as { frame?: unknown }).frame).decided || kind === 'upperbody' || written;
  const decided = said || kind === 'closeup';
  const view = said ? resolveView(slot, { upperCut: kind === 'upperbody' }) : kind === 'closeup' ? closeupView((slot as { cut_base?: unknown }).cut_base, slot.action) : null;
  // 클로즈업 컷 캐릭터 절반: the looks a close-up does send are weighted down (below).
  const half = options.comic_closeup_character_half === true && kind === 'closeup';
  if (!decided && kind === 'cross_section') {
    // The state they are in goes along, as one plain word: with nothing said the cut dressed someone the cut before
    // had undressed. No clothes and no anatomy: nothing of their outside is in view.
    const bare = joinTags(composeCharacterCaptionTags(null, {
      action: slot.action,
      source: slot.source,
      target: slot.target,
      mutual: slot.mutual,
      sex: slot.sex,
    }), INSIDE_STATE[resolveWearState(slot, stored?.wear_state)]);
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
  const wear = resolveComicSlotCostume(stored, slot.costume);
  const fakeStored: Partial<CharacterRecord> = {
    ...(stored || {}),
    costumes: [{
      ...resolveCostumeWear(stored, slot.costume),
      name: '_comic',
      note: '',
      attire: wear.attire,
      bottoms: wear.bottoms || '',
      accessories: wear.accessories,
    }],
    active_costume: 0,
    attire_locked: false,
    accessories_locked: false,
  };
  const looks0 = composeCharacterCaptionTags(fakeStored, {
    action: slot.action,
    source: slot.source,
    target: slot.target,
    mutual: slot.mutual,
    costume: '_comic',
    appearance: slot.appearance,
    sex: slot.sex,
    wear_state: slot.wear_state,
    nude: slot.nude,
    frame: decided ? view ?? 'full' : undefined,
  }, options);
  // The framing itself, as tags, when their action does not already say it: a cut's people are framed here now.
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 구도 태그는 가드 밖에서 붙는다. 미성년으로 그려지는 캐릭터에게는 몸을 겨누는 구도 태그(breast focus, ass focus, crotch focus …)를 붙이지 않는다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  // (`beside_minor`: someone under 18 shares the page; everyone on it is treated the same, as the final gate does.)
  const underage = options.beside_minor === true || characterIsUnderage(stored, slot, underageRules(options));
  const framing = decided && !written ? framingTags(underage ? withoutBodySpots(view) : view) : '';
  const safeFraming = framing && underage ? withoutExposureTags(framing) : framing;
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  const framed = safeFraming ? joinTags(looks0, safeFraming) : looks0;
  const looks = framed;
  const speech = comicSpeechCaption(slot.bubble, slot.speech || slot.text, speechStyleFromCard(options));
  if (half) {
    const appearance = composeCharacterCaptionTags({ ...fakeStored, costumes: [{
      ...resolveCostumeWear(fakeStored, '_comic'), attire: '', bottoms: '', accessories: '',
    }] }, { costume: '_comic', appearance: slot.appearance, sex: slot.sex }, options);
    const keys = new Set(splitTagTokens(appearance).filter(tag => {
      const plain = stripCharacterEmphasis(tag);
      return !parseWearState(plain) && !isClothingTag(plain);
    }).map(tag => tag.toLowerCase()));
    const tags = splitTagTokens(looks);
    const leading = tags.filter(tag => keys.has(tag.toLowerCase())).join(', ');
    const tail = tags.filter(tag => !keys.has(tag.toLowerCase())).join(', ');
    return [weightCharacterPrompt(leading, options.comic_closeup_character_weight), tail, speech].filter(Boolean).join(', ');
  }
  // Dialogue commas must survive; joinTags would split `korean text:안돼, 가지마`.
  const caption = speech ? (looks ? `${looks}, ${speech}` : speech) : looks;
  return caption;
}
