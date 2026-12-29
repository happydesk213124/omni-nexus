import { describeUnderwear, readUnderwear } from '../domain/character/underwear';
import type { CharacterNames } from '../domain/character/name-search';
import type { CharacterRecord } from '../core/types';
import { costumeCatalog, costumeFieldInfo, costumeKey } from '../domain/character/costume';
import { nudeForbidden } from '../domain/character/tags';
import { isDressed, parseWearState, wearFrom, wearOf, type Wear, type WearState } from '../domain/character/wear-state';
import { parseSessionCostumes, parseSessionWear } from '../domain/tagging/session-note';

/**
 * What the people of the open chat wear: each one's costume and state of dress for this chat, kept in the chat's note
 * (`/v1/session-author-note`: `costumes` and `wear`, as 1.x's 세션 작가의 노트 kept them). The floating viewer's 인물 card
 * and the 2.0 window's 이 채팅 노트 both read and write it here. A person with no costume set for the chat wears the one
 * their card has on.
 *
 * Someone the guard keeps clothed (nudeForbidden: unknown, or under 18 in any costume) is offered no state that shows
 * more: `wearChoices` says which halves can be chosen.
 */
type Ask = (path: string, body?: unknown, timeout?: number) => Promise<unknown>;
interface Note { states?: Record<string, {text:string}>; ok?: boolean; error?: { message?: string }; wear?: unknown; costumes?: unknown }
interface Roster { characters?: CharacterRecord[]; global?: CharacterRecord[] }

export interface OutfitCostume {
  name: string; note: string; picture: string;
  underwear_top?: string; underwear_bottom?: string;
}
export interface OutfitPerson extends CharacterNames {
  // Keep these separate for person tiles. The wardrobe and legacy viewer still use picture.
  tileImages: Pick<CharacterRecord, 'ref_hash' | 'ref_preview_url' | 'example_hash' | 'example_preview_url'> & { base: string };
  stateText?: string;
  id: string; scope: string; global: boolean;
  inner?: { registered: Record<keyof Wear, boolean>; worn: Wear };
  costumes: OutfitCostume[]; costume: string; wear: WearState; clothedOnly: boolean; picture: string;
}

const ask = (): Ask => {
  const request = (Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as { request?: Ask } | undefined)?.request;
  if (!request) throw new Error('Omni가 아직 준비되지 않았어요');
  return request;
};
/** The chat that is open, as the frozen UI last read it. */
export function openChat(): { session_id: string; character_id: string } {
  const target = (Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as { characterTarget?: () => { session_id?: string; character_id?: string } } | undefined)?.characterTarget?.();
  return { session_id: String(target?.session_id || ''), character_id: String(target?.character_id || '') };
}

let held = { sid: '', wear: {} as Record<string, { name: string; wear: string; underwear?: string }>, costumes: {} as Record<string, { name: string; scope: string; costume: string }> };

/** Registration follows the selected costume, but wear is remembered per person in this chat. */
export function outfitInner(person: Pick<OutfitPerson, 'id' | 'clothedOnly' | 'costumes'>, index: number): OutfitPerson['inner'] {
  if (person.clothedOnly || !person.costumes[index]) return;
  const registered = {
    top: !!costumeFieldInfo(person.costumes, index, 'underwear_top').text,
    bottom: !!costumeFieldInfo(person.costumes, index, 'underwear_bottom').text,
  };
  if (!registered.top && !registered.bottom) return;
  const saved = readUnderwear(held.wear[person.id]?.underwear);
  return { registered, worn: {
    top: registered.top ? saved?.top ?? 'on' : 'off',
    bottom: registered.bottom ? saved?.bottom ?? 'on' : 'off',
  } };
}

/** The people of the open chat (this bot's, then the shared ones), each with what they wear here. */
export async function readOutfits(): Promise<{ sid: string; people: OutfitPerson[] }> {
  const { session_id: sid } = openChat();
  if (!sid) return { sid: '', people: [] };
  const t = encodeURIComponent;
  const [note, roster] = await Promise.all([
    ask()(`/v1/session-author-note?session_id=${t(sid)}`).then(reply => (reply || {}) as Note, () => ({} as Note)),
    ask()(`/v1/characters?session_id=${t(sid)}`).then(reply => (reply || {}) as Roster, () => ({} as Roster)),
  ]);
  held = {
    sid,
    wear: Object.fromEntries(parseSessionWear(note.wear).map(entry => [entry.id, { name: entry.name, wear: entry.wear, ...(entry.underwear ? { underwear: entry.underwear } : {}) }])),
    costumes: Object.fromEntries(parseSessionCostumes(note.costumes).map(entry => [entry.id, { name: entry.name, scope: entry.scope, costume: entry.costume }])),
  };
  const seen = new Set<string>(), people: OutfitPerson[] = [];
  for (const [list, global] of [[roster.characters || [], false], [roster.global || [], true]] as const) {
    for (const row of list) {
      const id = String(row?.id || row?.name || '');
      if (!id || seen.has(id) || !row?.name) continue;
      seen.add(id);
      const { costumes: looks, active_costume: worn } = costumeCatalog(row);
      const { ref_hash, ref_preview_url, example_hash, example_preview_url } = row;
      const costumes = looks.map((look, index): OutfitCostume => ({
        name: String(look.name || (index ? `costume${index}` : 'default')), note: String(look.note || ''),
        picture: String(look.image_hash || (index === 0 ? example_hash || ref_hash : '') || ''),
        underwear_top: look.underwear_top, underwear_bottom: look.underwear_bottom,
      }));
      const set = held.costumes[id]?.costume;
      const costume = set && costumes.some(look => costumeKey(look.name) === costumeKey(set)) ? costumes.find(look => costumeKey(look.name) === costumeKey(set))!.name : costumes[worn]!.name;
      const clothedOnly = nudeForbidden(row);
      const wear = parseWearState(held.wear[id]?.wear) || 'clothed';
      const index = Math.max(0, costumes.findIndex(look => look.name === costume));
      const inner = outfitInner({ id, clothedOnly, costumes }, index);
      people.push({ inner, id, name: String(row.name), aliases: row.aliases,
        tileImages: { base: looks[0]?.image_hash || '', ref_hash, ref_preview_url, example_hash, example_preview_url },
        surname: row.surname, surname_variants: row.surname_variants,
        given_name: row.given_name, given_name_variants: row.given_name_variants,
        ...(note.states?.[id]?.text ? {stateText: note.states[id]!.text} : {}),
        scope: String((row as { scope?: unknown }).scope || ''), global, costumes, costume, clothedOnly,
        wear: clothedOnly && !isDressed(wear) ? 'clothed' : wear, picture: costumes[index]?.picture || costumes[0]?.picture || '' });
    }
  }
  return { sid, people };
}

/** The halves a person can be given: someone kept clothed has their clothes on, whole or torn. */
export const wearChoices = (person: OutfitPerson): { half: boolean; off: boolean } => (person.clothedOnly ? { half: false, off: false } : { half: true, off: true });

/** A person's costume or state of dress for the open chat. The whole of each map goes, as the note keeps them. */
export async function setOutfit(person: OutfitPerson, change: { stateText?: string; costume?: string; wear?: Partial<Wear>; underwear?: Wear }): Promise<void> {
  const { session_id: sid } = openChat();
  if (!sid || sid !== held.sid) throw new Error('채팅이 바뀌었어요 · 다시 열어 주세요');
  const body: Record<string, unknown> = { session_id: sid };
  if (change.stateText !== undefined) body.character_state = { id: person.id, name: person.name, text: change.stateText };
  if (change.costume !== undefined) {
    // The scope is the roster row's own, as the 1.x note wrote it (the backend tells a shared person from this bot's by it).
    held.costumes = { ...held.costumes, [person.id]: { name: person.name, scope: person.scope, costume: change.costume } };
    body.costumes = held.costumes;
  }
  if (change.underwear) {
    if (!person.inner || person.clothedOnly) return;
    const { registered } = person.inner;
    const underwear = describeUnderwear({
      top: registered.top ? change.underwear.top : 'off',
      bottom: registered.bottom ? change.underwear.bottom : 'off',
    });
    held.wear = { ...held.wear, [person.id]: { name: person.name, wear: person.wear, underwear } };
    body.wear = held.wear;
  } else if (change.wear) {
    const next = wearFrom({ ...wearOf(person.wear), ...change.wear });
    // Kept clothed: nothing but clothed or torn is ever written for them.
    const state: WearState = person.clothedOnly && !isDressed(next) ? 'clothed' : next;
    held.wear = { ...held.wear, [person.id]: { ...held.wear[person.id], name: person.name, wear: state } };
    body.wear = held.wear;
  }
  const reply = (await ask()('/v1/session-author-note', body)) as Note | undefined;
  if (reply?.ok === false) throw new Error(reply.error?.message || '저장하지 못했어요');
}

/** Korean for a state, short: what the chips and the line under a name say. */
export function wearLabel(state: WearState): string {
  const { top, bottom } = wearOf(state);
  if (state === 'torn') return '위아래 찢어짐';
  if (top === 'on' && bottom === 'on') return '입음';
  if (top === 'off' && bottom === 'off') return '다 벗음';
  const half = (side: string, part: string): string => (part === 'torn' ? `${side} 찢어짐` : part === 'half' ? `${side} 풀어짐` : part === 'off' ? `${side} 벗음` : '');
  return [half('위', top), half('아래', bottom)].filter(Boolean).join(' · ');
}
