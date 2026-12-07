import type { CharacterRecord } from '../core/types';
import type { TtsCharacter } from '../core/tts-types';
import { ttsNameKey } from '../domain/tts/identity';
import { deleteTtsCharacters } from '../services/tts-characters';
import { saveTtsData, ttsData } from '../storage/tts-store';

/**
 * 목소리만: a voice card with nobody of its name in the roster. TTS makes one for every new speaker; with no pictures
 * switched on nothing ever puts that person in the roster, and 목소리 is a tab of a roster character, so the card had
 * no place on any screen: its voice could be neither seen nor changed.
 *
 * Such a card is a tile of 캐릭터 (this bot's cards under 이 채팅, the shared ones under 전역 캐릭터) while TTS is on, and
 * opens the character sheet with 이름 and 목소리 alone. It is shown, never saved, as a roster row: the tagger must not
 * meet a person with no looks. 「캐릭터로 만들기」 is what puts them in the roster. A card is found by name, so once
 * someone of that name is in the roster (made here, or by the tagger) the card is theirs and its tile is gone.
 */
export const VOICE_ONLY = 'voice:';
export const isVoiceOnly = (id: string): boolean => id.startsWith(VOICE_ONLY);
const SEX: Record<string, string> = { female: 'girl', male: 'boy', other: 'other' };
const key = (name: unknown): string => ttsNameKey(String(name || '').trim());
const namesOf = (card: TtsCharacter): string[] => [card.name, ...(card.triggers || [])].map(key).filter(Boolean);
/** The names a roster person answers to, as a card is matched to them (domain/character/bundle.ts voiceCardOf). */
const calledBy = (person: CharacterRecord): string[] => [person.name, person.given_name, ...(person.aliases || []), ...(person.given_name_variants || [])].map(key).filter(Boolean);

/** Every card, while TTS is on ([] before the sound settings are read, and while it is off: these are TTS's people). */
function cards(): TtsCharacter[] {
  try { const data = ttsData(); return data.settings.enabled ? data.characters : []; } catch { return []; }
}
/** The card as the row the list and the sheet read: its name, its other names, its gender, and which card it is. */
const rowOf = (card: TtsCharacter): CharacterRecord => ({ id: VOICE_ONLY + card.id, name: card.name, aliases: [...(card.triggers || [])], gender: SEX[card.gender] || '', voice_card: card.id }) as unknown as CharacterRecord;

/** The cards of `scope` ('global', or `bot:<id>`) that nobody among `people` answers to, as rows. */
export function voiceOnlyRows(scope: string, people: readonly CharacterRecord[]): CharacterRecord[] {
  const mine = cards().filter(card => !card.role && card.scope === scope && card.name.trim());
  if (!mine.length) return [];
  const taken = new Set(people.flatMap(calledBy));
  return mine.filter(card => !namesOf(card).some(name => taken.has(name))).map(rowOf);
}
/** The card a row stands for (null once it is gone). */
export function voiceOnlyCard(id: string): TtsCharacter | null {
  try { return ttsData().characters.find(card => !card.role && VOICE_ONLY + card.id === id) ?? null; } catch { return null; }
}
/** The card a row names outright (`voice_card`): its own, whoever else has that name. */
export const pinnedCard = (record: Pick<CharacterRecord, 'name'>): TtsCharacter | null => {
  const id = String((record as { voice_card?: string }).voice_card || '');
  return id ? voiceOnlyCard(VOICE_ONLY + id) : null;
};

/**
 * 이름 and 다르게 부르는 이름 of a card with no roster row. A name someone in the roster answers to is refused: the card
 * would be theirs at once and leave the sheet it is being edited in. So is another card's name in the same place.
 */
export async function editVoiceOnly(id: string, patch: { name?: string; aliases?: string[] }, people: readonly CharacterRecord[]): Promise<void> {
  const card = voiceOnlyCard(id);
  if (!card) throw new Error('목소리 카드를 찾지 못했어요');
  const name = patch.name === undefined ? card.name : patch.name.trim().slice(0, 160);
  if (!name) throw new Error('이름은 비울 수 없어요');
  const triggers = patch.aliases === undefined ? card.triggers || [] : [...new Set(patch.aliases.map(word => word.trim().slice(0, 160)).filter(Boolean))];
  const wanted = [name, ...triggers].map(key).filter(Boolean);
  if (people.some(person => calledBy(person).some(called => wanted.includes(called)))) throw new Error('그 이름의 캐릭터가 이미 있어요');
  if (ttsData().characters.some(other => other !== card && !other.role && other.scope === card.scope && namesOf(other).some(called => wanted.includes(called)))) throw new Error('그 이름의 목소리 카드가 이미 있어요');
  card.name = name; card.triggers = triggers;
  await saveTtsData();
}
/** The cards go (a voice card is all there was of them). */
export async function deleteVoiceOnly(ids: readonly string[]): Promise<number> {
  const gone = ids.flatMap(id => { const card = voiceOnlyCard(id); return card ? [card] : []; });
  if (!gone.length) return 0;
  deleteTtsCharacters(gone);
  await saveTtsData();
  return gone.length;
}
/** What 「캐릭터로 만들기」 saves to the roster for a card: the names the card knows, and no looks yet. */
export function personOf(card: TtsCharacter): Record<string, unknown> {
  return {
    name: card.name, aliases: [...(card.triggers || [])], gender: SEX[card.gender] || '',
    ...(card.surname ? { surname: card.surname } : {}), ...(card.givenName ? { given_name: card.givenName } : {}),
    ...(card.surnameAliases?.length ? { surname_variants: [...card.surnameAliases] } : {}), ...(card.givenAliases?.length ? { given_name_variants: [...card.givenAliases] } : {}),
    appearance: '', attire: '', bottoms: '', accessories: '',
  };
}
