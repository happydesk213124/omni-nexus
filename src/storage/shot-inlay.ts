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
import { INLAY_SAVE_SECONDS } from '../domain/jobs/timeouts';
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
import { encodeInlayTags } from '../domain/nai-meta/inlay-tags';
import type { GenerationImageData } from '../domain/nai-meta/generation-data';

type CreateInlay = (data: Uint8Array | string, options?: { name?: string }) => Promise<string | null>;
type ReadInlay = (id: string) => Promise<unknown>;
const LATE = Symbol('late');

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
 * How long a reply's picture waits for Risu to keep it. Risu asks the user for its inlay permission inside this very
 * call (again after every plugin update: the answer is kept by the plugin's code), and the call has no end until
 * they answer: asked in the middle of a reply, behind the chat, the picture never came and neither did the next
 * (a 태그 생성 pressed then waited at the same place). Past this the picture is a file, as it would be had Risu said no.
 */
export const inlaySaveLimit = { ms: INLAY_SAVE_SECONDS * 1000 };
/** A save Risu has still not answered, past its limit: until it does, nothing more is handed over to wait behind it. */
let unanswered: Promise<unknown> | null = null;

/**
 * Hands Risu an image to keep; its id, or '' when Risu refused (the user said no to the inlay permission) or could
 * not read the bytes. A copy goes over: Risu takes the buffer it is given, and the caller still holds the picture.
 * `limitMs`: '' too when Risu has not answered by then, or is still on an earlier save that ran past its own limit
 * (a picture of a reply; a move of many faces waits for each as long as it takes).
 */
export async function createInlay(bytes: BytesLike, name: string, limitMs = 0): Promise<string> {
  const create = risuHost()?.createInlay as CreateInlay | undefined;
  if (typeof create !== 'function') return '';
  if (limitMs > 0 && unanswered) return '';
  try {
    const copy = new Uint8Array(u8ToArrayBuffer(asU8(bytes)));
    const task = Promise.resolve(create.call(risuHost(), copy, { name: cleanText(name, 200) }));
    if (!(limitMs > 0)) return sanitizeInlayId(await task);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<typeof LATE>(resolve => { timer = setTimeout(() => resolve(LATE), limitMs); });
    const got = await Promise.race([task, late]).finally(() => clearTimeout(timer));
    if (got !== LATE) return sanitizeInlayId(got);
    unanswered = task;
    // Whatever it answers in the end (an id nobody names is one more picture in Risu's own inlay list), the way is open again.
    void task.then(() => {}, () => {}).finally(() => { if (unanswered === task) unanswered = null; });
    dbg('shot.inlay.create.slow', { message: `Risu가 ${Math.round(limitMs / 1000)}초 안에 인레이 저장을 끝내지 않아 봇 에셋으로 저장해요 (허락 창이 떠 있는지 확인)`, background: true }, 'warn');
    return '';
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
const reading = new Map<string, Promise<unknown>>();
export async function readPicture(path: unknown): Promise<unknown> {
  const key = String(path ?? '');
  const pending = reading.get(key);
  if (pending) {
    const raw = await pending;
    return raw instanceof Uint8Array || raw instanceof ArrayBuffer ? raw.slice() : raw;
  }
  const task = readOnce(path);
  reading.set(key, task);
  try { return await task; } finally { reading.delete(key); }
}
async function readOnce(path: unknown): Promise<unknown> {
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

export const optimizeShotLists = () => shots.optimize();
/** The bots with pictures listed here. */
export const inlayShotBots = (): Promise<string[]> => shots.bots();
// Old exports can carry the same shot in several bots. Keep every owner, and
// only inspect unindexed lists on the first deletion after startup.
const owners = new Map<string, Set<string>>();
const indexedBots = new Map<string, Set<string>>();
function indexShots(bot: string, rows: ShotRows): void {
  for (const id of indexedBots.get(bot) ?? []) {
    const bots = owners.get(id);
    bots?.delete(bot);
    if (!bots?.size) owners.delete(id);
  }
  const ids = new Set(rows.map(row => idFromShotAssetName(row[0])));
  indexedBots.set(bot, ids);
  for (const id of ids) {
    let bots = owners.get(id);
    if (!bots) owners.set(id, bots = new Set());
    bots.add(bot);
  }
}
/** A bot's pictures as an asset list would give them: `[name, path, ext]`, oldest first. */
export async function inlayShotRows(botId: string): Promise<Array<[string, string, string]>> {
  const rows = await shots.get(botId) || [];
  if (!indexedBots.has(botId)) indexShots(botId, rows);
  return rows.map(([name, inlay]) => [name, inlayAssetPath(inlay), name.split('.').pop() || 'webp']);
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
  data?: GenerationImageData,
): Promise<{ path: string; name: string } | null> {
  if (!botId || !await pictureStoreIsInlay()) return null;
  const session = sanitizeSessionId(sessionId);
  let copy = bytes;
  if (data) {
    try { copy = await encodeInlayTags(bytes,data); }
    catch { dbg('shot.inlay.tags', {id:shotId,message:'태그를 넣지 못해 원본으로 저장해요.'}, 'warn'); }
  }
  const inlay = await createInlay(copy, shotAssetName(shotId, 'webp', session, castIds), inlaySaveLimit.ms);
  if (!inlay) return null;
  // Not read back: Risu answers with an id only once the picture is in its storage (it throws when it could not
  // decode or keep it, and that is the '' above). Reading it back brought the whole picture over again as a data URL,
  // for every picture of every reply. A face or a background moved here is still read back (putInlayPicture).
  const name = shotAssetName(shotId, 'webp', session, castIds, inlay), want = sanitizeShotId(shotId);
  if (!name) return null;
  // A shot saved again takes its old row's place (the inlay it had stays in Risu's storage, named by nothing).
  await shots.update(botId, kept => [...(kept || []).filter(row => idFromShotAssetName(row[0]) !== want), [name, inlay]]);
  indexedBots.get(botId)?.add(want);
  if (!owners.has(want)) owners.set(want, new Set());
  owners.get(want)!.add(botId);
  return { path: inlayAssetPath(inlay), name };
}

/** Takes a shot off every bot's list. The bots it was on. Risu's inlay itself stays: a plugin cannot delete one. */
export async function dropInlayShot(shotId: string): Promise<string[]> {
  return dropInlayShots(new Set([shotId]));
}

export async function dropInlayShots(ids: ReadonlySet<string>): Promise<string[]> {
  const wanted = new Set([...ids].map(id => sanitizeShotId(id)));
  const changed = new Map<string, Set<string>>();
  for (const bot of await shots.bots()) if (!indexedBots.has(bot)) indexShots(bot, await shots.get(bot) || []);
  for (const id of wanted) for (const bot of owners.get(id) ?? []) {
    if (!changed.has(bot)) changed.set(bot, new Set());
    changed.get(bot)!.add(id);
  }
  for (const [bot, removed] of changed) {
    await shots.update(bot, kept => (kept || []).filter(row => !removed.has(idFromShotAssetName(row[0]))));
    for (const id of removed) {
      indexedBots.get(bot)?.delete(id);
      const bots = owners.get(id);
      bots?.delete(bot);
      if (!bots?.size) owners.delete(id);
    }
  }
  return [...changed.keys()];
}
/** A bot's whole list dropped (안 쓰는 기억 정리: a bot that is gone). */
export async function forgetInlayShots(botId: string): Promise<void> { await shots.update(botId, () => null); indexShots(botId, []); indexedBots.delete(botId); }

/** The path of the inlay a name carries; '' for a file's name. A list that was lost still finds its picture by name. */
export function inlayPathOfName(name: unknown): string {
  return inlayAssetPath(inlayIdOfShotAssetName(name));
}

/** For tests: forget what was read, and a save still waited for. */
export function resetShotInlayCache(): void { shots.reset(); indexedBots.clear(); owners.clear(); unanswered = null; }
