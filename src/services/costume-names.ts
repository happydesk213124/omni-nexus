import { GLOBAL_SCOPE } from '../core/constants';
import { unifiedSessionIdForCharacter } from '../core/util/text';
import { ensureCostumes } from '../domain/character/costume';
import { nudeForbidden } from '../domain/character/tags';
import { underageRules } from '../domain/character/underage';
import { getConfig } from './context';
import { characterTriggers } from '../domain/character/roster';
import type { CostumesOf } from '../domain/tts/costume-cue';
import type { TtsCharacter } from '../core/tts-types';
import { rosterFaceCard, rosterOwner } from '../domain/emotion/face-owner';
import { matchIllustrationSpeaker, resolveTtsSpeaker, ttsNameKey } from '../domain/tts/identity';
import { ttsData } from '../storage/tts-store';
import { listCharacters } from './characters';

/**
 * Costume names (their numbers are what `이름_2` names), for cues that name a costume by its name (costume-cue.ts):
 * each TTS character's, from its illustration character, and each illustration character's by its names, for one
 * who speaks before they are a TTS character. Lines are split as they are read, which cannot wait for storage: the
 * names are read per bot ahead of that, at most every 30 s, and kept.
 */
const FRESH_MS = 30_000;
// A name two illustration characters share says neither: null.
// nude: the TTS characters 감정 에셋's 기본 nude and 천박모드 may draw nude, read with the names (nudeForbidden).
// cards: a stand-in card (face-owner.ts) per name of an illustration character, for one who speaks with no TTS card:
// their faces are theirs by their own id. This bot's person before a shared namesake; two of one roster, null.
// owners: each TTS card's roster person as a face owner (`char:<id>`, '' none): read here with the names, so a face
// looked up on stage reads no roster of its own.
interface Names { tts: Map<string, string[]>; people: Map<string, string[] | null>; nude: Set<string>; cards?: Map<string, TtsCharacter | null>; owners?: Map<string, string> }
const known = new Map<string, { at: number; names: Names; reading?: Promise<void> }>();
let reads = 0;
const latest = new Map<string, number>();

async function readNames(botId: string, rosterScope: string): Promise<Names> {
  const shared = (await listCharacters(GLOBAL_SCOPE).catch(() => [])).filter(row => !row.disabled), mine = await listCharacters(unifiedSessionIdForCharacter(botId)).catch(() => []);
  const people = [...shared, ...mine];
  const names: Names = { tts: new Map(), people: new Map(), nude: new Set(), cards: new Map(), owners: new Map() };
  for (const [list, scope] of [[mine, `bot:${botId}`], [shared, 'global']] as const) {
    const here = new Set<string>();
    for (const person of list) {
      if (!person.id) continue;
      for (const name of new Set(characterTriggers(person).map(ttsNameKey).filter(Boolean))) {
        if (here.has(name)) { names.cards!.set(name, null); continue; }
        here.add(name);
        if (!names.cards!.has(name)) names.cards!.set(name, rosterFaceCard(person, scope));
      }
    }
  }
  const rules = underageRules(getConfig().card);
  for (const c of ttsData().characters) {
    if (c.role || (c.scope !== 'global' && c.scope !== rosterScope)) continue;
    const person = people.find(p => matchIllustrationSpeaker(p, [c], c.scope) === c);
    // The roster person whose own faces this card sees too (emotion-assets linkOwner), this bot's before a shared one.
    const own = [...mine, ...shared].find(p => matchIllustrationSpeaker(p, [c], c.scope) === c);
    names.owners!.set(c.id, own?.id ? rosterOwner(String(own.id)) : '');
    if (person) names.tts.set(c.id, ensureCostumes(person).costumes.map(costume => costume.name));
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 나이 제한에 걸리는 캐릭터는 nude 그림으로 보여 주지 않는다 (underage.ts).
    // ╚══════════════════════════════════════════════════════════════════════════╝
    if (person && !nudeForbidden(person, rules)) names.nude.add(c.id);
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
    // ╚══════════════════════════════════════════════════════════════════════════╝
  }
  for (const person of people) {
    const costumes = ensureCostumes(person).costumes.map(costume => costume.name);
    for (const name of new Set(characterTriggers(person).map(ttsNameKey).filter(Boolean))) names.people.set(name, names.people.has(name) ? null : costumes);
  }
  return names;
}

/**
 * Who a line's speaker is for their faces when no TTS card names them: their illustration character's stand-in card,
 * as last read (refreshCostumeNames); null when none is, or two of one roster share the name.
 */
export function rosterSpeaker(botId: string, name: string): TtsCharacter | null {
  return known.get(botId)?.names.cards?.get(ttsNameKey(name)) ?? null;
}
/** A TTS card's roster person as a face owner, as last read: `char:<id>`, '' none, undefined while not read. */
export function rosterOwnerOf(botId: string, cardId: string): string | undefined {
  return known.get(botId)?.names.owners?.get(cardId);
}
/** Goes up with every read kept: what the viewer worked out from the names is worked out again. */
let readsKept = 0;
export const costumeNamesRead = (): number => readsKept;

/** `now`: the roster just changed (a cast block registered a costume): read at once, even mid-read. */
export function refreshCostumeNames(botId: string, rosterScope: string, now = false): Promise<void> {
  const held = known.get(botId);
  if (!botId) return Promise.resolve();
  if (held?.reading && !now) return held.reading;
  if (held && !now && Date.now() - held.at < FRESH_MS) return Promise.resolve();
  const names = held?.names ?? { tts: new Map(), people: new Map(), nude: new Set<string>() }, mine = ++reads;
  latest.set(botId, mine);
  const keep = (read: Names) => { if (latest.get(botId) === mine) { known.set(botId, { at: Date.now(), names: read }); readsKept++; } };
  // A failed read keeps the names it had and is not asked again until they would be stale.
  const reading = readNames(botId, rosterScope).then(keep, () => keep(names));
  known.set(botId, { at: held?.at ?? 0, names, reading });
  return reading;
}

/**
 * Whether this TTS character may be shown nude (기본 nude, 천박모드), as last read: not until their illustration character
 * has been read, and never one written as under 18 (underage.ts). A face is drawn only after its own fresh check (emotion-assets.ts).
 */
export function nudeAllowedFor(botId: string, ttsId: string): boolean {
  return !!known.get(botId)?.names.nude.has(ttsId);
}

/** Who a name is: a TTS character of this bot, else an illustration character not yet one; their costume names as last read. */
export function costumesOf(rosterScope: string, botId: string): CostumesOf {
  const names = known.get(botId)?.names;
  return name => {
    const character = resolveTtsSpeaker(name, ttsData().characters, rosterScope);
    const theirs = character ? names?.tts.get(character.id) : undefined;
    return theirs ?? names?.people.get(ttsNameKey(name)) ?? (character ? [] : undefined);
  };
}
