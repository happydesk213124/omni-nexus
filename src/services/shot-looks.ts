/**
 * 외형 없는 인물은 보조 모델로 채우고 생성 (card.stream_fill_looks): a streaming block draws someone who is registered
 * nowhere and whose looks it did not write. The story model was told only of this chat's people (a longer list is
 * written into the story, name by name), so it takes a person it knows from the bot's description for a registered
 * one and writes their name alone. Who is registered is ours to know, not the model's: the block's job finds them
 * here, has the character LLM make them (as the Omni viewer's 외형 없음 · 눌러서 만들기 does, speaker-looks.ts), and
 * only then is drawn.
 */
import type { CharacterRecord, ShotCharacter } from '../core/types';
import { dbg } from '../core/debug';
import { cleanText, joinTags, unifiedSessionIdForCharacter } from '../core/util/text';
import { isViewpoint } from '../domain/character/pov-hands';
import { resolveCharacter } from '../domain/character/roster';
import { linesNaming, shotLooksInstruction } from '../domain/character/speaker-looks';
import { characterHasAppearance } from '../domain/character/tags';
import { describeCharacters } from './character-create';

type Made = Awaited<ReturnType<typeof describeCharacters>>['chars'];

/**
 * The people of these shots with no looks to draw them from: nobody of that name in the roster, or a row with none.
 * (Looks a block wrote for someone itself are already in the roster by now: mergeRosterFromTagged.) Each name once.
 * The viewpoint person of a pov shot is never drawn as a person, and is not asked for.
 */
export function peopleWithoutLooks(chars: readonly ShotCharacter[], roster: readonly CharacterRecord[], povOn: boolean): ShotCharacter[] {
  const seen = new Set<string>();
  return chars.filter(char => {
    const name = cleanText(char.name, 200), key = name.toLowerCase();
    if (!name || seen.has(key)) return false;
    seen.add(key);
    if (povOn && isViewpoint(char)) return false;
    const row = resolveCharacter(name, roster as CharacterRecord[]);
    return !row || !characterHasAppearance(row);
  });
}

// One request per person, however many blocks of a reply show them at once.
const making = new Map<string, Promise<Made>>();
// Someone the model could not make (no character LLM set, a refusal, another name): not asked again for a while, so
// every block that shows them does not pay for the same failure.
const failed = new Map<string, number>();
const RETRY_AFTER_MS = 10 * 60_000;

/** For tests. */
export function forgetMissingLooks(): void { making.clear(); failed.clear(); }

/**
 * The records the character LLM made for these people, to be saved by the caller. Nobody it could not make is in it:
 * their block is drawn as it would have been without this.
 */
export async function makeMissingLooks(args: { characterId: unknown; sessionId?: unknown; people: readonly ShotCharacter[]; story?: unknown }): Promise<Made> {
  const characterId = cleanText(args.characterId, 200);
  if (!characterId) return [];
  const made = await Promise.all(args.people.map(person => {
    const name = cleanText(person.name, 200), key = `${characterId}|${name.toLowerCase()}`;
    if (!name || Date.now() - (failed.get(key) ?? -Infinity) < RETRY_AFTER_MS) return [] as Made;
    let request = making.get(key);
    if (!request) {
      const shown = joinTags(person.appearance, person.action, person.expression, person.emotion);
      const instruction = shotLooksInstruction({ name, gender: person.gender, shown, story: linesNaming(args.story, name) });
      request = describeCharacters({ character_id: characterId, scope: unifiedSessionIdForCharacter(characterId), session_id: cleanText(args.sessionId, 200), instruction })
        .then(({ chars }) => {
          // Made under another name, or with no looks after all: nobody the picture can find.
          const own = chars.filter(char => characterHasAppearance(char) && !!resolveCharacter(name, [char as CharacterRecord]));
          if (!own.length) throw new Error(`no looks came back for ${name}`);
          dbg('job.fill_looks.made', { message: name });
          return own;
        })
        .catch(error => {
          failed.set(key, Date.now());
          dbg('job.fill_looks.failed', { message: `${name}: ${String((error as Error)?.message || error).slice(0, 200)}` }, 'warn');
          return [] as Made;
        })
        .finally(() => { making.delete(key); });
      making.set(key, request);
    }
    return request;
  }));
  return made.flat();
}
