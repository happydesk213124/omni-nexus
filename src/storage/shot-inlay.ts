/**
 * Pictures kept in Risu's inlay storage instead of as a file a bot's asset list names.
 *
 * A file has to be named by a bot (or a module) or Risu may sweep it away as nobody's, and naming it there is the
 * whole bot written again, its chats with it, for one more row. An inlay needs no such row: Risu keeps it by its own
 * id. What the bot's list said (which pictures there are, whose, of which chat) is kept here instead, in plugin
 * storage, one key a bot (bot-store): a picture saved is that key written, nothing else.
 *
 * The id rides in the picture's name (`inxshot_<id>.s<room>.i<inlay id>.webp`), so a chat's token alone can still
 * draw it and 크게보기 can still read it should this list be lost.
 *
 * Risu redraws what it is given: at most about a megapixel, as WebP (PNG with its 무손실 switch). The picture a
 * plugin reads back is that one, not the bytes it handed over.
 */
import { dbg } from '../core/debug';
import { hostHas, risuHost } from '../core/host';
import { asU8, dataUrlToArrayBuffer, u8ToArrayBuffer, type BytesLike } from '../core/util/bytes';
import { cleanText } from '../core/util/text';
import {
  idFromShotAssetName,
  inlayAssetPath,
  inlayIdOfAssetPath,
  inlayIdOfShotAssetName,
  isShotAssetName,
  sanitizeInlayId,
  sanitizeSessionId,
  sanitizeShotId,
  shotAssetName,
} from '../domain/gallery/shot-assets';
import { botStore } from './bot-store';
import { loadFolderData } from './folder-data';

type CreateInlay = (data: Uint8Array | string, options?: { name?: string }) => Promise<string | null>;
type ReadInlay = (id: string) => Promise<unknown>;

/** Whether this Risu lets a plugin keep pictures in its inlay storage (PocketRisu 1.19 on). */
export function inlayStoreAvailable(): boolean {
  return hostHas('createInlay') && hostHas('readInlay');
}

/** 관리 › 저장하는 곳 › 채팅 그림 says inlay, and this Risu can. */
export async function pictureStoreIsInlay(): Promise<boolean> {
  return inlayStoreAvailable() && (await loadFolderData()).pictureStore === 'inlay';
}
/** The same for 감정 에셋 and 배경. */
export async function spriteStoreIsInlay(): Promise<boolean> {
  return inlayStoreAvailable() && (await loadFolderData()).spriteStore === 'inlay';
}

/**
 * Hands Risu an image to keep; its id, or '' when Risu refused (the user said no to the inlay permission) or could
 * not read the bytes. A copy goes over: Risu takes the buffer it is given, and the caller still holds the picture.
 */
export async function createInlay(bytes: BytesLike, name: string): Promise<string> {
  const create = risuHost()?.createInlay as CreateInlay | undefined;
  if (typeof create !== 'function') return '';
  try {
    const copy = new Uint8Array(u8ToArrayBuffer(asU8(bytes)));
    return sanitizeInlayId(await create.call(risuHost(), copy, { name: cleanText(name, 200) }));
  } catch (error) {
    dbg('shot.inlay.create.fail', { message: cleanText((error as Error)?.message ?? error, 220), background: true }, 'warn');
    return '';
  }
}

/** An inlay as Risu hands it to a plugin (its picture as a data URL); null when it is not there. */
export async function readInlay(id: string): Promise<unknown> {
  const read = risuHost()?.readInlay as ReadInlay | undefined;
  const safe = sanitizeInlayId(id);
  if (typeof read !== 'function' || !safe) return null;
  try { return await read.call(risuHost(), safe) ?? null; }
  catch (error) {
    dbg('shot.inlay.read.fail', { id: safe, message: cleanText((error as Error)?.message ?? error, 220), background: true }, 'warn');
    return null;
  }
}
/** Whether what `readInlay` gave holds a picture: the check a save makes before the caller lets its own bytes go. */
function holdsPicture(inlay: unknown): boolean {
  const data = (inlay as { data?: unknown } | null)?.data;
  if (typeof data === 'string') return data.length > 64;
  return (typeof Blob !== 'undefined' && data instanceof Blob && data.size > 32) || data instanceof ArrayBuffer || ArrayBuffer.isView(data);
}

/** Whether a record's path names an inlay (`inlay:<id>`) and not a file of Risu's. */
export const isInlayPath = (path: unknown): boolean => !!inlayIdOfAssetPath(path);
/**
 * A picture read by the path its record holds. A file's: what Risu's `readImage` answers, as it answers it (every
 * reader narrows that already). An inlay's: its bytes. A face, a background and a chat picture are read by this one
 * call wherever they are kept.
 */
export async function readPicture(path: unknown): Promise<unknown> {
  const inlay = inlayIdOfAssetPath(path);
  if (!inlay) return risuHost()?.readImage?.(String(path ?? ''));
  const data = (await readInlay(inlay) as { data?: unknown } | null)?.data;
  if (typeof data === 'string') { const buf = dataUrlToArrayBuffer(data); return buf ? new Uint8Array(buf) : null; }
  if (typeof Blob !== 'undefined' && data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return data instanceof Uint8Array ? data : null;
}
/**
 * A face or a background handed to Risu's inlay storage: its path (`inlay:<id>`), or '' when it was not kept (the
 * choice is a file, this Risu cannot, or Risu refused). `always`: whatever the choice says (옮기기 asks for it).
 */
export async function putInlayPicture(bytes: BytesLike, name: string, always = false): Promise<string> {
  if (!(always ? inlayStoreAvailable() : await spriteStoreIsInlay())) return '';
  const inlay = await createInlay(bytes, name);
  if (!inlay) return '';
  if (!holdsPicture(await readInlay(inlay))) { dbg('shot.inlay.readback.fail', { name: cleanText(name, 120), inlay }, 'warn'); return ''; }
  return inlayAssetPath(inlay);
}

/** A bot's inlay pictures, oldest first: `[name, inlay id]`. The name says the shot, its chat and its cast. */
type ShotRows = Array<[name: string, inlay: string]>;
function normalizeRows(raw: unknown): ShotRows | null {
  const rows: ShotRows = [];
  const seen = new Set<string>();
  for (const row of Array.isArray(raw) ? raw : []) {
    if (!Array.isArray(row)) continue;
    const name = cleanText(row[0], 400), inlay = sanitizeInlayId(row[1]);
    if (!name || !inlay || !isShotAssetName(name) || seen.has(name)) continue;
    seen.add(name);
    rows.push([name, inlay]);
  }
  return rows.length ? rows : null;
}
const shots = botStore<ShotRows>('onx_inlay_shots', normalizeRows);

/** The bots with pictures listed here. */
export const inlayShotBots = (): Promise<string[]> => shots.bots();
/** A bot's pictures as an asset list would give them: `[name, path, ext]`, oldest first. */
export async function inlayShotRows(botId: string): Promise<Array<[string, string, string]>> {
  return (await shots.get(botId) || []).map(([name, inlay]) => [name, inlayAssetPath(inlay), name.split('.').pop() || 'webp']);
}
/** How many pictures a bot has listed here. */
export async function inlayShotCount(botId: string): Promise<number> { return (await shots.get(botId) || []).length; }

/**
 * Saves a picture as an inlay and lists it for its bot. Null when the choice is not inlay, this Risu cannot, or Risu
 * did not keep it: the caller saves it as a file then, as before.
 */
export async function putInlayShot(
  botId: string,
  shotId: string,
  bytes: BytesLike,
  sessionId: string,
  castIds?: readonly unknown[],
): Promise<{ path: string; name: string } | null> {
  if (!botId || !await pictureStoreIsInlay()) return null;
  const session = sanitizeSessionId(sessionId);
  const inlay = await createInlay(bytes, shotAssetName(shotId, 'webp', session, castIds));
  if (!inlay) return null;
  // Read back once, as a file is: only then may the caller drop its own copy of the bytes.
  if (!holdsPicture(await readInlay(inlay))) { dbg('shot.inlay.readback.fail', { id: shotId, inlay }, 'warn'); return null; }
  const name = shotAssetName(shotId, 'webp', session, castIds, inlay), want = sanitizeShotId(shotId);
  if (!name) return null;
  // A shot saved again takes its old row's place (the inlay it had stays in Risu's storage, named by nothing).
  await shots.update(botId, kept => [...(kept || []).filter(row => idFromShotAssetName(row[0]) !== want), [name, inlay]]);
  return { path: inlayAssetPath(inlay), name };
}

/** Takes a shot off every bot's list. The bots it was on. Risu's inlay itself stays: a plugin cannot delete one. */
export async function dropInlayShot(shotId: string): Promise<string[]> {
  const want = sanitizeShotId(shotId), changed: string[] = [];
  for (const botId of await shots.bots()) {
    if (!(await shots.get(botId) || []).some(row => idFromShotAssetName(row[0]) === want)) continue;
    await shots.update(botId, kept => (kept || []).filter(row => idFromShotAssetName(row[0]) !== want));
    changed.push(botId);
  }
  return changed;
}
/** A bot's whole list dropped (안 쓰는 기억 정리: a bot that is gone). */
export async function forgetInlayShots(botId: string): Promise<void> { await shots.update(botId, () => null); }

/** The path of the inlay a name carries; '' for a file's name. A list that was lost still finds its picture by name. */
export function inlayPathOfName(name: unknown): string {
  return inlayAssetPath(inlayIdOfShotAssetName(name));
}

/** For tests: forget what was read. */
export function resetShotInlayCache(): void { shots.reset(); }
