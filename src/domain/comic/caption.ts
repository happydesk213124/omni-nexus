import { resolveCostumeWear } from '../character/costume';
/**
 * Comic char caption: roster looks + resolved costume (not action) + pose + bubble.
 * Dialogue uses the same `korean text:문장` form as illustration speech — quoted
 * `korean text, "문장"` is what V5 garbles on the first comic page.
 *
 * Closeup normally omits roster looks; the opt-in half caption preserves the
 * looks at low strength and actual wardrobe unchanged. Cross-section keeps the original exclusion.
 */
import type { CharacterRecord, ShotCharacter } from '../../core/types.ts';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import { characterIsUnderage, composeCharacterCaptionTags, isClothingTag } from '../character/tags.ts';
import { underageRules, withoutExposureTags } from '../character/underage.ts';
import { speechCaptionTag, speechStyleFromCard, type SpeechStyle } from '../nai/speech.ts';
import { comicCutHidesLooks, normalizeComicCutKind } from './page.ts';
import { resolveComicSlotCostume } from './costume.ts';
import { frameOf } from '../character/frame.ts';
import { weightCharacterPrompt, stripCharacterEmphasis, normalizeCharacterWeight } from '../prompt/character-weight';
import { parseWearState, resolveWearState, type WearState } from '../character/wear-state';

/** A close-up's word for the undress state its person is in. Dressed says nothing. */
const CLOSEUP_STATE: Record<WearState, string> = { clothed: '', torn: 'torn clothes', topless: 'topless', bottomless: 'bottomless', nude: 'nude', completely: 'completely nude' };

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
  options: { character_height?: unknown; character_age?: unknown; frame_tags?: unknown; comic_closeup_character_half?: unknown; comic_closeup_character_weight?: unknown; speech_bubble_weight?: unknown; speech_huge_text?: unknown; speech_text_weight?: unknown; } = {},
): string {
  // 구도에 맞는 태그만: a cut character with a frame is filtered by it, whatever the cut's kind. A close-up then keeps
  // the saved looks of what it closes in on (frame.ts), where one without a frame sends none.
  const frame = options.frame_tags === true && frameOf((slot as { frame?: unknown }).frame) ? (slot as { frame?: unknown }).frame : undefined;
  const half = !frame && options.comic_closeup_character_half === true
    && normalizeComicCutKind((slot as { cut_kind?: unknown }).cut_kind) === 'closeup';
  // Zoomed cuts: action + interaction + speech only. Passing null roster drops
  // looks, costume, and wear — the prompt already forbids them per cut.
  if (!half && !frame && comicCutHidesLooks((slot as { cut_kind?: unknown }).cut_kind)) {
    // The state they are in goes along, as one plain word: with nothing said a close-up dressed someone the cut
    // before had undressed. No clothes and no anatomy: which part the cut closes in on is not known here.
    const bare = joinTags(composeCharacterCaptionTags(null, {
      action: slot.action,
      source: slot.source,
      target: slot.target,
      mutual: slot.mutual,
      sex: slot.sex,
    }), CLOSEUP_STATE[resolveWearState(slot, stored?.wear_state)]);
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 외형만 빠질 뿐 누군지는 그대로다. 미성년으로 그려지는 캐릭터는 확대 컷에서도 노출 태그를 뺀다 (underage.ts).
    // ╚══════════════════════════════════════════════════════════════════════════╝
    const looks = characterIsUnderage(stored, slot, underageRules(options)) ? withoutExposureTags(bare) : bare;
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
  const looks = composeCharacterCaptionTags(fakeStored, {
    action: slot.action,
    source: slot.source,
    target: slot.target,
    mutual: slot.mutual,
    costume: '_comic',
    appearance: slot.appearance,
    sex: slot.sex,
    wear_state: slot.wear_state,
    nude: slot.nude,
    // A cut of the kind `upperbody` shows nobody below the waist, whatever was written in their action: the prompt asks
    // the model to leave bottoms out, but those are added here from the saved costume, where it has no say.
    frame: frame ?? (normalizeComicCutKind((slot as { cut_kind?: unknown }).cut_kind) === 'upperbody' ? 'upper' : undefined),
  }, options);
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
