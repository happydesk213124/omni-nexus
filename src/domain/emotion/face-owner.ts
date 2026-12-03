import type { CharacterRecord } from '../../core/types';
import type { TtsCharacter } from '../../core/tts-types';

/**
 * Who an expression picture belongs to. A person with a voice card owns theirs by the card's id, as always. A person
 * of the roster with no voice card owns theirs by their own id, written `char:<id>`: faces need no TTS, and a record's
 * id is assigned once and kept through a rename and through 캐릭터 내보내기 · 불러오기. A card made later finds them
 * too (emotion-assets `linkedOwner`), so nothing drawn before it is lost.
 */
export const ROSTER_OWNER = 'char:';
export const rosterOwner = (id: string): string => `${ROSTER_OWNER}${id}`;
/** The roster id a `char:` owner names; '' for a voice card's id. */
export const rosterIdOf = (owner: string): string => (owner.startsWith(ROSTER_OWNER) ? owner.slice(ROSTER_OWNER.length) : '');

type Who = Pick<CharacterRecord, 'id' | 'name'> & Partial<Pick<CharacterRecord, 'surname' | 'given_name' | 'aliases' | 'surname_variants' | 'given_name_variants' | 'gender'>>;
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(item => String(item ?? '').trim()).filter(Boolean) : []);

/**
 * A stand-in card for a roster person with no voice card: the faces' functions take a card, and this one carries the
 * record's names (the bot's own pictures are found by them) under the `char:` owner. Never saved among the voice cards.
 */
export function rosterFaceCard(record: Who, scope: string): TtsCharacter {
  const gender = record.gender === 'girl' ? 'female' : record.gender === 'boy' ? 'male' : 'unknown';
  return {
    id: rosterOwner(String(record.id)), scope, name: String(record.name || '').trim(), surname: String(record.surname || '').trim(), givenName: String(record.given_name || '').trim(),
    surnameAliases: list(record.surname_variants), givenAliases: list(record.given_name_variants), triggers: list(record.aliases), tags: [], gender,
    voiceKey: '', fishId: '', fixed: false, gain: 0,
  };
}
