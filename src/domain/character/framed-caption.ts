import type { CharacterRecord, ShotCharacter } from '../../core/types';
import { joinTags, splitTagTokens } from '../../core/util/text';
import { editedFrameTags, frameEdit } from './frame-settings';
import { framingTags, withoutBodySpots, type Frame } from './frame';
import { characterIsUnderage, composeCharacterCaptionTags } from './tags';
import { underageRules, withoutExposureTags } from './underage';

export function framedCaption(
  stored: Partial<CharacterRecord> | null | undefined, slot: ShotCharacter,
  view: Frame | null, decided: boolean,
  options: NonNullable<Parameters<typeof composeCharacterCaptionTags>[2]>,
): string {
  const caption = composeCharacterCaptionTags(stored, { ...slot, frame: view ?? 'full' }, options);
  // Preserve any existing emphasis on matching action tags.
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 구도 태그는 가드 밖에서 붙는다. 미성년으로 그려지는 캐릭터에게는 몸을 겨누는 구도 태그(breast focus, ass focus, crotch focus …)를 붙이지 않는다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  // (`beside_minor`: someone under 18 shares the page; everyone on it is treated the same, as the final gate does.)
  const underage = options.beside_minor === true || characterIsUnderage(stored, slot, underageRules(options));
  const edit = underage ? undefined : frameEdit(view, options);
  // A plain action cue shouldn't suppress the illustration's weighted focus. Keep explicit weights and editor tags.
  const focus = !underage && edit?.tags === undefined && view?.illustrationFocus;
  const looks0 = focus ? splitTagTokens(caption).filter(tag => {
    const cue = tag.toLowerCase().replace(/[_ -]+/g, ' ');
    return cue !== focus + ' focus' && !(focus === 'feet' && cue === 'foot focus');
  }).join(', ') : caption;
  const framing = edit?.tags !== undefined ? editedFrameTags(view, edit, looks0) : decided ? framingTags(underage ? withoutBodySpots(view) : view, looks0) : '';
  const safeFraming = framing && underage ? withoutExposureTags(framing) : framing;
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  return safeFraming ? joinTags(looks0, safeFraming) : looks0;
}
