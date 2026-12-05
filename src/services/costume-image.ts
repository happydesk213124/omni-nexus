/**
 * A costume's own picture: what the costume looks like, shown where the costume is picked, and the picture a shot
 * wearing it is drawn after unless the costume says otherwise (`ref_use: 'char' | 'off'`). Kept where the character
 * reference pictures are (the Risu module, by hash); the costume row holds only `image_hash`.
 */

import type { ApiResult, CharacterRecord } from '../core/types';
import { PRESET_LOOK_WEBP_QUALITY, REFERENCE_SHOT_STORE_WIDTH } from '../core/util/char-ref-size';
import { base64ToBytes, u8ToArrayBuffer } from '../core/util/bytes';
import { cleanText } from '../core/util/text';
import { ensureCostumes, resolveCostumeIndex } from '../domain/character/costume';
import { pngToDataUrl } from '../storage/image-urls';
import { putCharRefAsset } from './char-ref-module';
import { generateCharacterPreview } from './character-preview';
import { listCharacters, upsertCharacter } from './characters';

const MIN_IMAGE_BYTES = 32;
/** Kept large enough to be a Precise Reference as it is: NovelAI pads a reference onto a 1024×1536 canvas. */
export const REFERENCE_STORE = { quality: PRESET_LOOK_WEBP_QUALITY, maxWidth: REFERENCE_SHOT_STORE_WIDTH } as const;

async function costumeOf(scope: string, characterId: string, pick: unknown): Promise<{ row: CharacterRecord; index: number }> {
  const id = cleanText(characterId, 200);
  if (!id) throw new Error('character_id required');
  if (!scope) throw new Error('scope required');
  const row = (await listCharacters(scope)).find(one => one.id === id);
  if (!row) throw new Error('캐릭터가 없습니다');
  const index = resolveCostumeIndex(ensureCostumes(row).costumes, pick ?? 0);
  if (index < 0) throw new Error('옷을 찾지 못했습니다');
  return { row, index };
}

/** Only the picked costume's hash changes: every other costume is sent without one and keeps what is stored. */
async function writeHash(scope: string, row: CharacterRecord, index: number, hash: string): Promise<void> {
  const { costumes, active_costume } = ensureCostumes(row);
  costumes[index] = { ...costumes[index]!, image_hash: hash };
  await upsertCharacter(scope, { id: row.id, name: row.name, costumes, active_costume });
}

export async function setCostumeImage(scope: string, characterId: string, pick: unknown, png: ArrayBuffer): Promise<ApiResult> {
  if (!png || png.byteLength < MIN_IMAGE_BYTES) throw new Error('그림이 비어 있습니다');
  const { row, index } = await costumeOf(scope, characterId, pick);
  const stored = await putCharRefAsset(png, REFERENCE_STORE);
  await writeHash(scope, row, index, stored.hash);
  return { ok: true, character_id: row.id, scope, costume: index, configured: true, image_hash: stored.hash, preview_url: pngToDataUrl(stored.bytes), bytes: stored.bytes.byteLength };
}

export async function clearCostumeImage(scope: string, characterId: string, pick: unknown): Promise<ApiResult> {
  const { row, index } = await costumeOf(scope, characterId, pick);
  await writeHash(scope, row, index, '');
  return { ok: true, character_id: row.id, scope, costume: index, configured: false, image_hash: '', preview_url: '' };
}

/** A full-body shot of the character in this costume, drawn with the style in use, and kept as the costume's picture. */
export async function generateCostumeImage(scope: string, characterId: string, pick: unknown, body: Record<string, unknown> = {}): Promise<ApiResult> {
  const { row, index } = await costumeOf(scope, characterId, pick);
  const shot = await generateCharacterPreview({ ...body, character: row, costume: index, framing: 'reference', wardrobe: true }) as Record<string, unknown>;
  const b64 = String(shot.image_b64 || '');
  if (!b64) throw new Error('전신샷을 그리지 못했습니다');
  return setCostumeImage(scope, characterId, index, u8ToArrayBuffer(base64ToBytes(b64)));
}
