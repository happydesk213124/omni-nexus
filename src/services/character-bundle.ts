import { GLOBAL_SCOPE } from '../core/constants';
import { risuHost } from '../core/host';
import type { CharacterRecord } from '../core/types';
import type { TtsCharacter } from '../core/tts-types';
import { base64ToBytes, bytesToBase64 } from '../core/util/bytes';
import { uuid } from '../core/util/text';
import {
  BUNDLE_FORMAT, BUNDLE_VERSION, fileRow, pictureHashes, voiceCardOf, withHashes,
  type Bundle, type BundleFace, type BundleParts, type BundleVoice,
} from '../domain/character/bundle';
import { rosterFaceCard, rosterOwner } from '../domain/emotion/face-owner';
import { ttsNameKey } from '../domain/tts/identity';
import { loadEmotionData } from '../storage/emotion-store';
import { loadTtsData, saveTtsData } from '../storage/tts-store';
import { charRefHashesHere, getCharRefAssetBytes, putCharRefAssets } from './char-ref-module';
import { listCharacters, upsertCharacters } from './characters';
import { replaceSprites, type EmotionBot } from './emotion-assets';

/**
 * 캐릭터 ⋯ › 파일로 (domain/character/bundle.ts): the people picked written to one file with their voice cards, the
 * expression pictures Omni made for this bot, and their reference pictures; read back into this chat or 전역.
 */

/** What a file of these people would carry, counted before it is written (and roughly how big). */
export interface BundleCount { voices: number; faces: number; pictures: number }
async function facesOf(records: readonly CharacterRecord[], botId: string, cards: readonly TtsCharacter[]): Promise<Array<{ record: CharacterRecord; card: TtsCharacter | null; made: Array<{ face: string; costume: number; name: string; path: string }> }>> {
  const made = (await loadEmotionData()).made;
  return records.map(record => {
    const card = voiceCardOf(record, botId, cards, ttsNameKey), owners = new Set([rosterOwner(String(record.id)), ...(card ? [card.id] : [])]);
    // One picture a face and costume: the newest, as the viewer shows it.
    const seen = new Set<string>(), theirs: Array<{ face: string; costume: number; name: string; path: string }> = [];
    for (let i = made.length - 1; i >= 0; i--) {
      const m = made[i]!, key = `${m.face}|${m.costume ?? 0}`;
      if (m.bot !== botId || !owners.has(m.person) || seen.has(key)) continue;
      seen.add(key); theirs.push({ face: m.face, costume: m.costume ?? 0, name: m.name, path: m.path });
    }
    return { record, card, made: theirs };
  });
}
export async function countBundle(records: readonly CharacterRecord[], botId: string): Promise<BundleCount> {
  const cards = (await loadTtsData()).characters, rows = await facesOf(records, botId, cards);
  return { voices: rows.filter(row => row.card).length, faces: rows.reduce((sum, row) => sum + row.made.length, 0), pictures: new Set(records.flatMap(pictureHashes)).size };
}

const readBytes = async (path: string): Promise<Uint8Array | null> => {
  const raw = await Promise.resolve(risuHost()?.readImage?.(path)).catch(() => null);
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  return bytes?.byteLength ? bytes : null;
};

/** The file's text, and what it carries. A picture that cannot be read is left out and counted. */
export async function writeBundle(records: readonly CharacterRecord[], scope: 'session' | 'global', bot: { id: string; name: string }, parts: BundleParts): Promise<{ json: string; count: BundleCount; missing: number }> {
  const cards = (await loadTtsData()).characters, rows = await facesOf(records, bot.id, cards);
  const voices: BundleVoice[] = [], faces: BundleFace[] = [], pictures: Record<string, string> = {};
  let missing = 0;
  for (const { record, card, made } of rows) {
    const id = String(record.id);
    if (parts.voices && card) voices.push({ character: id, card });
    if (parts.faces) for (const face of made) {
      const bytes = await readBytes(face.path);
      if (!bytes) { missing++; continue; }
      faces.push({ character: id, ...(card ? { voice: card.id } : {}), face: face.face, ...(face.costume ? { costume: face.costume } : {}), name: face.name, data: bytesToBase64(bytes) });
    }
  }
  if (parts.pictures) for (const hash of new Set(records.flatMap(pictureHashes))) {
    const bytes = await getCharRefAssetBytes(hash).catch(() => null);
    if (bytes?.byteLength) pictures[hash] = bytesToBase64(new Uint8Array(bytes)); else missing++;
  }
  const characters = records.map(fileRow);
  const doc: Bundle & Record<string, unknown> = {
    format: BUNDLE_FORMAT, version: BUNDLE_VERSION, scope, exported_at: new Date().toISOString(), ...(bot.name ? { from: bot.name } : {}),
    // Under the roster's own key too, as version 1 wrote it: an older Omni reads the people.
    characters, [scope]: characters,
    ...(voices.length ? { voices } : {}), ...(faces.length ? { faces } : {}), ...(Object.keys(pictures).length ? { pictures } : {}),
  };
  return { json: JSON.stringify(doc), count: { voices: voices.length, faces: faces.length, pictures: Object.keys(pictures).length }, missing };
}

/** `say`: told what is being done as it goes (a long file takes a while), for whoever shows it. */
export interface BundleTarget { scope: 'session' | 'global'; sessionId: string; bot: EmotionBot | null; say?: (text: string) => void }
export interface BundleResult { people: number; voices: number; faces: number; pictures: number; failed: string[] }
/**
 * The people picked from a file, into this chat or 전역, each with what was asked of theirs. A person whose id is
 * here already is written over (as a list file always did); one without an id gets one. Their pictures first, so
 * each row names the hash its picture has here; then the rows, their voice cards, and their faces (only with a bot
 * open: they are its assets). One part failing stops none of the others: what failed is named.
 * Each part is written once for everyone: the pictures in one write of their module, the people in one write of the
 * roster, the faces in one write of what was made. A file of many people took a write of each for every one of them.
 */
export async function readIntoRoster(bundle: Bundle, picked: ReadonlySet<string>, parts: BundleParts, target: BundleTarget): Promise<BundleResult> {
  const result: BundleResult = { people: 0, voices: 0, faces: 0, pictures: 0, failed: [] };
  const fail = (what: string, error: unknown): void => { result.failed.push(`${what}: ${String((error as Error)?.message || error).slice(0, 80)}`); };
  const people = bundle.characters.filter(row => picked.has(String(row.id || row.name)));
  const say = target.say ?? ((): void => {});
  const hashes = new Map<string, string>();
  if (parts.pictures) {
    const wanted = [...new Set(people.flatMap(pictureHashes))].filter(hash => bundle.pictures?.[hash]);
    // Which are here already is asked once (asked of each, a picture not here read the module's list again every time).
    const known = wanted.length ? await charRefHashesHere().catch(() => new Set<string>()) : new Set<string>();
    const fresh: string[] = [];
    for (const hash of wanted) {
      // Already here (this device, or brought in before): the same hash, nothing stored twice.
      if (known.has(hash) && (await getCharRefAssetBytes(hash).catch(() => null))?.byteLength) result.pictures++;
      else fresh.push(hash);
    }
    if (fresh.length) {
      say(`그림 저장 중 · 0/${fresh.length}`);
      try {
        const stored = await putCharRefAssets(fresh.map(hash => ({ bytes: base64ToBytes(bundle.pictures![hash]!), hash })), done => say(`그림 저장 중 · ${done}/${fresh.length}`));
        stored.forEach((one, at) => {
          if (one instanceof Error) { fail('그림', one); return; }
          if (one.hash !== fresh[at]) hashes.set(fresh[at]!, one.hash);
          result.pictures++;
        });
      } catch (error) { fail('그림', error); }
    }
  }
  const scopeId = target.scope === 'global' ? GLOBAL_SCOPE : target.sessionId;
  if (!scopeId) throw new Error('봇과의 채팅을 연 뒤에 불러올 수 있어요');
  const ids = new Map<string, string>();
  // The same person here (by id, else by name) is written over, not doubled: a bot loaded again gives its people new ids.
  const there = await listCharacters(scopeId).catch(() => [] as CharacterRecord[]);
  say(`캐릭터 ${people.length}명 저장 중…`);
  // A picture stored again here under another hash is named by that one; one not brought keeps its hash (this
  // device may have it: a file read back where it was written).
  const rows = people.map(row => {
    const same = there.find(person => row.id && person.id === row.id) ?? there.find(person => person.name === row.name);
    return { ...withHashes(row, hashes), id: String(same?.id || row.id || '') || `new_${uuid()}` };
  });
  try {
    const saved = await upsertCharacters(scopeId, rows);
    people.forEach((row, at) => {
      if (saved[at]) { ids.set(String(row.id || row.name), rows[at]!.id); result.people++; }
      else fail(row.name, '저장하지 못했어요');
    });
  } catch (error) { fail('캐릭터', error); }
  const cards = new Map<string, TtsCharacter>();
  if (parts.voices && bundle.voices?.length) {
    say('목소리 카드 저장 중…');
    try {
      const data = await loadTtsData();
      for (const { character, card } of bundle.voices) {
        if (!ids.has(character)) continue;
        // A bot's own card becomes this bot's; a shared one stays shared. Brought into 전역, every card is shared.
        const scope = target.scope === 'global' || card.scope === 'global' || !target.bot ? 'global' : `bot:${target.bot.id}`;
        const next: TtsCharacter = { ...card, scope };
        const at = data.characters.findIndex(row => row.id === card.id);
        if (at >= 0) data.characters[at] = next; else data.characters.push(next);
        cards.set(character, next); result.voices++;
      }
      await saveTtsData();
    } catch (error) { fail('목소리 카드', error); }
  }
  if (parts.faces && bundle.faces?.length && target.bot) {
    const bot = target.bot, theirs = bundle.faces.flatMap(face => {
      const id = ids.get(face.character);
      if (!id) return [];
      const row = people.find(person => String(person.id || person.name) === face.character)!;
      // Whose they are here: their voice card when it came along, else their own (face-owner.ts).
      const card = cards.get(face.character) ?? rosterFaceCard({ ...row, id }, target.scope === 'global' ? 'global' : `bot:${bot.id}`);
      return [{ row, face, card }];
    });
    if (theirs.length) {
      say(`감정 그림 저장 중 · 0/${theirs.length}`);
      try {
        const put = await replaceSprites(theirs.map(({ face, card }) => ({ card, face: face.face, bytes: base64ToBytes(face.data), costume: face.costume ?? 0 })), bot, done => say(`감정 그림 저장 중 · ${done}/${theirs.length}`));
        put.forEach((one, at) => { if (one instanceof Error) fail(`${theirs[at]!.row.name} · ${theirs[at]!.face.face}`, one); else result.faces++; });
      } catch (error) { fail('감정 그림', error); }
    }
  }
  return result;
}
