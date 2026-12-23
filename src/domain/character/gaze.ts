import type { ShotCharacter } from '../../core/types';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text';
import { resolveCostumeWear } from './costume';
import { resolveView, showsSpot, type Frame } from './frame';
import type { CharacterInput } from './identity';
import { normalizeHairColorSlot } from './looks-fields';
import { resolveCharacterGender } from './tags';

/** Resolve the name only inside this picture. Keep the original shot intact for later edits and rerolls. */
export function withGaze(
  actor: ShotCharacter, cast: ShotCharacter[], viewers: ShotCharacter[],
  storedOf: (who: ShotCharacter) => CharacterInput | null,
  viewOf: (who: ShotCharacter) => Frame | null = resolveView,
): ShotCharacter {
  const name = cleanText(actor.look, 200);
  if (!name || !showsSpot(viewOf(actor), 'eyes')) return actor;
  const target = cast.find(other => other !== actor && cleanText(other.name, 200) === name);
  let label = 'another';
  if ((!target && name === 'viewer') || (target && viewers.includes(target))) label = 'viewer';
  else if (target) {
    const view = viewOf(target);
    const saved = storedOf(target);
    const stored = saved && { ...saved, ...resolveCostumeWear(saved, target.costume, saved.active_costume) };
    const sex = resolveCharacterGender(target, stored);
    const gender = sex === 'f' ? 'girl' : sex === 'm' ? 'boy' : 'human';
    const color = !view || view.parts.has('hair')
      ? normalizeHairColorSlot(stored?.hair_color).split(',')[0]?.trim() : '';
    label = color ? `${color} ${gender}` : gender;
    if (view?.parts.size === 1 && view.parts.has('hands')) label = 'hands';
  }
  // look chooses the target. Eye contact can still have a direction relative to the viewer.
  let gaze = 'looking at ' + label;
  const action = splitTagTokens(cleanText(actor.action, 4000)).filter(tag => {
    const match = /^(?:(-?\d+(?:\.\d+)?)::)?looking (up|down)(?: at viewer)?(?:::)?$/i.exec(tag);
    if (label === 'viewer' && match) {
      const phrase = 'looking ' + match[2]!.toLowerCase() + ' at viewer';
      gaze = match[1] ? match[1] + '::' + phrase + '::' : phrase;
      return false;
    }
    return !/^looking (?:at\b|away|down|up)/i.test(tag);
  });
  return { ...actor, gaze: '', action: joinTags(...action, gaze) };
}
