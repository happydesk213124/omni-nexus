import type { ShotCharacter } from '../../core/types';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text';
import { showsSpot, type Frame } from './frame';

const LOOK = 'looking at another';

function aimed(actor: ShotCharacter, gaze: string): ShotCharacter {
  // look chooses the target. Eye contact can still have a direction relative to the viewer.
  const action = splitTagTokens(cleanText(actor.action, 4000)).flatMap(tag => {
    const weight = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    const kept = (weight ? splitTagTokens(weight[2]) : [tag]).filter(part => {
      const match = /^looking (up|down)(?: at viewer)?$/i.exec(part);
      if (gaze === 'looking at viewer' && match) {
        const phrase = 'looking ' + match[1]!.toLowerCase() + ' at viewer';
        gaze = weight ? weight[1] + '::' + phrase + '::' : phrase;
      }
      return !/^(?:source#|mutual#)?looking (?:at\b|away|down|up)/i.test(part);
    });
    if (!kept.length) return [];
    return weight ? [weight[1] + '::' + kept.join(', ') + '::'] : kept;
  });
  return { ...actor, gaze, action: action.join(', ') };
}

/** Match both ends within one shot or cut. Never change the original cast saved for rerolls. */
export function gazeByActor(
  cast: ShotCharacter[], viewers: ShotCharacter[], viewOf: (who: ShotCharacter) => Frame | null,
): Map<ShotCharacter, ShotCharacter> {
  const result = new Map<ShotCharacter, ShotCharacter>();
  const looks = new Map<ShotCharacter, ShotCharacter>();
  for (const actor of cast) {
    const name = cleanText(actor.look, 200);
    if (!name || viewers.includes(actor) || !showsSpot(viewOf(actor), 'eyes')) continue;
    const target = cast.find(other => other !== actor && cleanText(other.name, 200) === name);
    const viewer = target ? viewers.includes(target) : name === 'viewer';
    if (!target || viewer) {
      result.set(actor, aimed(actor, viewer ? 'looking at viewer' : LOOK));
      continue;
    }
    const view = viewOf(target);
    if (view?.parts.size === 1 && view.parts.has('hands')) result.set(actor, aimed(actor, 'looking at hands'));
    else looks.set(actor, target);
  }
  for (const [actor, target] of looks) {
    const mutual = looks.get(target) === actor;
    result.set(actor, aimed(result.get(actor) ?? actor, (mutual ? 'mutual#' : 'source#') + LOOK));
    if (!mutual) {
      // Being watched needs no visible eyes. Keep the recipient's own gaze and contact verbs.
      const other = result.get(target) ?? target;
      result.set(target, { ...other, target: joinTags(other.target, LOOK) });
    }
  }
  return result;
}
