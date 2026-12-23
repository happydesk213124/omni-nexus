import { stripCbs } from '../core/util/text';
import { getConfig } from './context';
import { getPrompt } from './settings';
import { BODY_SLOT_NAMES, bodySlotRules } from '../domain/character/body-llm';
import { namePartRules } from '../domain/character/name-llm';

/** One editable rule set; callers own only references and response envelopes. */
export async function characterPrompt(shape: 'single' | 'batch' | 'scene' = 'batch'): Promise<string> {
  const envelope = shape === 'single'
    ? `Return one character JSON object with name, surname, given_name, surname_variants, given_name_variants, aliases, original, gender, hair_color, hair_style, eye_color, height, age, penis_size, appearance, ${BODY_SLOT_NAMES}, attire, bottoms, accessories.`
    : shape === 'batch'
      ? 'Return {"new_characters":[...]} only, including named costumes when applicable. No scenes.'
      : 'Return new or incomplete character records in new_characters alongside the requested scenes.';
  const underwear = shape !== 'single' && getConfig().card.underwear_enabled
    ? `\n\nnew_characters[] and costumes[]${shape === 'scene' ? ' (incl. new_costumes[].costumes[])' : ''}: underwear_top (bra), underwear_bottom (panties/briefs). Infer when appropriate. attire/bottoms = outer clothes only. Whenever it would look natural with the outfit, feel free to add "bra strap" to attire, "visible through clothes" to the matching attire/bottoms, or both.`
    : '';
  // 부위별 칸 and 성 · 이름 · 표기: placed here, after the prompt, so a user's rewritten character rules get them too
  // (body-llm.ts, name-llm.ts).
  const common = stripCbs(await getPrompt('character_common'));
  const links = shape === 'single' || common.includes('[costumeName]') ? '' :
    '\nCostume fields may also inherit from another existing set via [1], [2] or [costumeName], e.g. "[school], scarf". Avoid cycles.';
  return `${common}${links}\n\n${bodySlotRules()}\n\n${namePartRules()}${underwear}\n\n${envelope}`;
}
