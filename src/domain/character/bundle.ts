import type { CharacterRecord } from '../../core/types';
import type { TtsCharacter } from '../../core/tts-types';

/**
 * A character file (캐릭터 ⋯ › 파일로): the people picked, and with them what of theirs plugin storage and the reference
 * module hold, so a bot moved, loaded again or opened on another device gets them back whole. 1.x's file (and 2.0's
 * first) was the roster rows alone, `inlay-nexus-characters` version 1: still read, and the rows stay where they were
 * in this one, so an older Omni reads the people of a new file and leaves the rest.
 *
 *  - voices: each person's voice card (목소리), with the id of the person it speaks for.
 *  - faces: their expression pictures (감정 그림) Omni made for the bot, each as its bytes.
 *  - pictures: the 대표 그림 · 코스튬 그림 · 예제샷 their rows name by hash, as bytes. Stored again on the other side,
 *    a picture may get another hash (the reference module re-encodes it): the rows are given the new one (`withHashes`).
 */
export const BUNDLE_FORMAT = 'inlay-nexus-characters';
export const BUNDLE_VERSION = 2;

export interface BundleFace { character: string; voice?: string; face: string; costume?: number; name: string; data: string }
export interface BundleVoice { character: string; card: TtsCharacter }
export interface Bundle {
  format: typeof BUNDLE_FORMAT; version: number; scope: 'session' | 'global'; exported_at: string;
  /** The bot they were exported from, by name: said on the other side. */
  from?: string;
  characters: CharacterRecord[];
  voices?: BundleVoice[];
  faces?: BundleFace[];
  pictures?: Record<string, string>;
}
export interface BundleParts { voices: boolean; faces: boolean; pictures: boolean }

const object = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null);
const HASH = /^[a-f0-9]{16,128}$/i;

/** The hashes of the pictures a row names: its 대표 그림, 예제샷 and each costume's picture. */
export function pictureHashes(record: Partial<CharacterRecord>): string[] {
  const costumes = Array.isArray(record.costumes) ? record.costumes : [];
  return [...new Set([record.ref_hash, record.example_hash, ...costumes.map(costume => costume?.image_hash)].map(hash => String(hash || '')).filter(hash => HASH.test(hash)))];
}
/** A row with its picture hashes swapped by `map` (one not in it kept). */
export function withHashes<T extends Partial<CharacterRecord>>(record: T, map: ReadonlyMap<string, string>): T {
  const swap = (hash: unknown): string | undefined => (typeof hash === 'string' && map.has(hash) ? map.get(hash) : hash as string | undefined);
  const out: T = { ...record };
  if (record.ref_hash) out.ref_hash = swap(record.ref_hash);
  if (record.example_hash) out.example_hash = swap(record.example_hash);
  if (Array.isArray(record.costumes)) out.costumes = record.costumes.map(costume => (costume?.image_hash ? { ...costume, image_hash: swap(costume.image_hash) } : costume));
  return out;
}
/** A row as it goes in the file: the window's previews and flags of what is configured stay behind (the pictures go apart). */
export function fileRow(record: CharacterRecord): CharacterRecord {
  const { ref_preview_url: _a, example_preview_url: _b, ref_configured: _c, example_configured: _d, persona_active: _e, ...rest } = record as CharacterRecord & { persona_active?: unknown };
  return rest as CharacterRecord;
}

/**
 * Reads a character file: this one, 1.x's (version 1, or a bare list), or a list of either roster. Throws with what
 * is wrong when it holds nobody. Rows with no name are passed over; a voice, face or picture of nobody in it, too.
 */
export function readBundle(text: string, scope: 'session' | 'global'): Bundle {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error('JSON 파일이 아니에요'); }
  const doc = object(parsed);
  const from = Array.isArray(parsed) ? parsed : Array.isArray(doc?.[scope]) ? doc![scope] : Array.isArray(doc?.characters) ? doc!.characters : Array.isArray(doc?.session) ? doc!.session : doc?.global;
  const characters = (Array.isArray(from) ? from : []).map(object).filter((row): row is Record<string, unknown> => !!row && typeof row.name === 'string' && !!String(row.name).trim()) as unknown as CharacterRecord[];
  if (!characters.length) throw new Error('이 파일에는 캐릭터 목록이 없어요');
  const ids = new Set(characters.map(row => String(row.id || '')).filter(Boolean));
  const voices = (Array.isArray(doc?.voices) ? doc!.voices : []).map(object).filter((row): row is Record<string, unknown> => !!row && ids.has(String(row.character)) && !!object(row.card)?.id && typeof object(row.card)?.name === 'string')
    .map(row => ({ character: String(row.character), card: row.card as TtsCharacter }));
  const faces = (Array.isArray(doc?.faces) ? doc!.faces : []).map(object).filter((row): row is Record<string, unknown> => !!row && ids.has(String(row.character)) && typeof row.face === 'string' && !!row.face && typeof row.data === 'string' && !!row.data)
    .map(row => ({ character: String(row.character), ...(row.voice ? { voice: String(row.voice) } : {}), face: String(row.face), ...(Number(row.costume) > 0 ? { costume: Math.floor(Number(row.costume)) } : {}), name: String(row.name || ''), data: String(row.data) }));
  const named = new Set(characters.flatMap(pictureHashes));
  const pictures: Record<string, string> = {};
  for (const [hash, data] of Object.entries(object(doc?.pictures) || {})) if (named.has(hash) && typeof data === 'string' && data) pictures[hash] = data;
  return { format: BUNDLE_FORMAT, version: Number(doc?.version) || 1, scope: doc?.scope === 'global' ? 'global' : 'session', exported_at: String(doc?.exported_at || ''), ...(doc?.from ? { from: String(doc.from) } : {}), characters, voices, faces, pictures };
}

/**
 * A roster person's voice card: the one whose name or triggers match their names (`key` folds them as TTS compares
 * names), this bot's before a shared one. A role card (narrator, monologue) is nobody's.
 */
export function voiceCardOf(record: Pick<CharacterRecord, 'name'> & Partial<Pick<CharacterRecord, 'given_name' | 'aliases' | 'given_name_variants'>>, bot: string, cards: readonly TtsCharacter[], key: (name: string) => string): TtsCharacter | null {
  const names = new Set([record.name, record.given_name, ...(record.aliases || []), ...(record.given_name_variants || [])].map(name => key(String(name || '').trim())).filter(Boolean));
  const theirs = cards.filter(card => !card.role && [card.name, ...(card.triggers || [])].some(name => names.has(key(String(name || '')))));
  return theirs.find(card => card.scope === `bot:${bot}`) ?? theirs.find(card => card.scope === 'global') ?? theirs[0] ?? null;
}

/** What a file carries for one person: shown on their tile before anything is brought in. */
export function bundleHas(bundle: Bundle, id: string): { voice: boolean; faces: number; pictures: number } {
  const row = bundle.characters.find(person => String(person.id || '') === id);
  return {
    voice: !!bundle.voices?.some(voice => voice.character === id),
    faces: bundle.faces?.filter(face => face.character === id).length || 0,
    pictures: row ? pictureHashes(row).filter(hash => bundle.pictures?.[hash]).length : 0,
  };
}
