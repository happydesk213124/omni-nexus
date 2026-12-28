import { API_URL, GLOBAL_SCOPE } from '../core/constants';
import type { CharacterRecord } from '../core/types';
import type { TtsCharacter } from '../core/tts-types';
import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import { isWebpBytes, sniffImageMime } from '../core/util/bytes';
import { encodeWebpQuality } from '../core/util/image';
import { cleanText, joinTags, unifiedSessionIdForCharacter } from '../core/util/text';
import { rosterIdOf, rosterOwner } from '../domain/emotion/face-owner';
import { rosterOwnerOf } from './costume-names';
import { assetMatchesExpression, emotionAssetName, emotionInlayName, emotionPrompt, excludeTags, expressionOfTone, NUDE_COSTUME } from '../domain/emotion/emotions';
import { nudeAnatomyTagsFromAccessories, nudeForbidden } from '../domain/character/tags';
import { underageRules } from '../domain/character/underage';
import { normalizeAssetPath } from '../domain/gallery/shot-assets';
import { tokensForFamily } from '../domain/nai/keys';
import { findPresetById, modelForFamily } from '../domain/nai/routing';
import { naiSamplerForFamily, naiStepsForFamily } from '../domain/nai/samplers';
import { parseRisuAssetRows, type RisuNamedAsset } from '../domain/nai-meta/risu-asset-list';
import { resolveGenerationCfgParams } from '../domain/style-preset-overrides';
import { matchIllustrationSpeaker, resolveTtsSpeaker } from '../domain/tts/identity';
import { parseTtsMessage } from '../domain/tts/segment';
import { imageBackendKind } from '../providers/comfy/client';
import { cutoutBytes } from './sprite-cutout';
import type { CutoutColor } from '../domain/emotion/cutout';
import { generateT2i, getNaiQuotaDetail } from '../providers/nai/client';
import { getNaiInflight } from '../providers/nai/http';
import { sleep } from '../core/util/async';
import { stepping } from '../core/util/quiet';
import { compactHash } from '../domain/tts/segment';
import { backgroundName, backgroundPlace, hashedPlace, placeKey, samePlace } from '../domain/viewer/place';
import { modelForRequest, type T2iRequest } from '../providers/nai/payload';
import { emotionData, loadEmotionData, noteSeenFaces, saveEmotionData, type EmotionMade } from '../storage/emotion-store';
import { readOpenBot } from '../storage/current-bot';
import { putCharacterAssetRows, removeCharacterAssetRows, shotsHeld } from '../storage/shot-character';
import { inlayStoreAvailable, isInlayPath, putInlayPicture, readPicture, spriteStoreIsInlay } from '../storage/shot-inlay';
import { loadFolderData, saveFolderData } from '../storage/folder-data';
import { drawingPresetId } from './preset-bindings';
import { PLACE_SAMPLES } from '../config/place-samples';
import { putSharedBackgrounds, removeSharedBackgrounds, sharedBackgroundRows } from './char-ref-module';
import { loadTtsData, ttsData } from '../storage/tts-store';
import { collectAssetNaiTags, listSearchableAssets } from './asset-tags';
import { characterPreviewTags } from './character-preview';
import { ensureCostumes, resolveCostumeFields } from '../domain/character/costume';
import { penisTags } from '../domain/character/looks-fields';
import { wearBody, wearTagsForWearState } from '../domain/character/wear-state';
import { listCharacters } from './characters';
import { rosterWithFolderLooks } from './folders';
import { getConfig } from './context';

/**
 * TTS · 감정 에셋: a standing image per TTS character and face, shown by the viewer.
 * Found first among the bot's own images, else made from the character's looks
 * with fixed tags (no LLM) and saved as the bot's asset `이름_감정.png`.
 */
export interface EmotionBot { id: string; index: number; character: Record<string, unknown> }
/** shared: a background every bot uses (drawn for a sample place, kept in the 참고이미지 module). costume: not the default one's. */
export interface EmotionSprite { face: string; name: string; path: string; source: 'bot' | 'omni'; shared?: boolean; costume?: number; from?: string }

/** Every name a TTS character goes by: card name, triggers, given names, family+given both ways. */
export function emotionNames(c: Pick<TtsCharacter, 'name' | 'triggers' | 'surname' | 'givenName' | 'surnameAliases' | 'givenAliases'>): string[] {
  const families = [c.surname, ...(c.surnameAliases || [])].filter(Boolean), givens = [c.givenName, ...(c.givenAliases || [])].filter(Boolean);
  const all = [c.name, ...(c.triggers || []), ...givens, ...families.flatMap(f => givens.flatMap(g => [f + g, `${f} ${g}`, g + f, `${g} ${f}`]))];
  return [...new Set(all.map(n => String(n || '').trim()).filter(n => n.length >= 2))];
}

export async function currentEmotionBot(): Promise<EmotionBot | null> {
  // The open bot's read is shared with whoever reads it meanwhile (the roster, another tile): it is every chat of it.
  const bot = await readOpenBot();
  const id = cleanText(bot?.id, 200);
  return bot && id ? { id, index: bot.index, character: bot.char } : null;
}

// The bot's images: its assets, its emotion images and enabled modules. Read once, then
// again behind when five minutes old, never waited on: a full read of its assets (every
// module) is not cheap on a phone, and a line in the viewer must not wait for it. A
// sprite Omni saves joins at once, registered or not.
const POOL_MS = 300_000;
let pool: { bot: string; at: number; assets: RisuNamedAsset[] } | undefined;
let reading: { bot: string; job: Promise<RisuNamedAsset[]> } | undefined;
function readPool(bot: EmotionBot): Promise<RisuNamedAsset[]> {
  if (reading?.bot === bot.id) return reading.job;
  const job: Promise<RisuNamedAsset[]> = (async () => {
    const listed = await listSearchableAssets(bot.character).catch(() => ({ assets: [] as RisuNamedAsset[] }));
    const assets = [...parseRisuAssetRows(bot.character.emotionImages), ...listed.assets];
    pool = { bot: bot.id, at: Date.now(), assets };
    return assets;
  })().finally(() => { if (reading?.job === job) reading = undefined; });
  reading = { bot: bot.id, job };
  return job;
}
/** The bot's images as known now (an old list is read again behind); undefined before the first read. */
function poolNow(bot: EmotionBot): RisuNamedAsset[] | undefined {
  if (pool?.bot !== bot.id) return undefined;
  if (Date.now() - pool.at > POOL_MS) void readPool(bot).catch(() => {});
  return pool.assets;
}
const botImages = (bot: EmotionBot): Promise<RisuNamedAsset[]> => { const now = poolNow(bot); return now ? Promise.resolve(now) : readPool(bot); };
export function forgetEmotionPool(): void { pool = undefined; }

// Insertions and removals replace the array. Path/registration edits keep the same row.
const faceIndexes = new WeakMap<EmotionMade[], { count: number; positions: Map<string, number> }>();
function indexedFace(rows: EmotionMade[], bot: string, id: string, linked: string, face: string, costume: number) {
  let index = faceIndexes.get(rows);
  if (!index || index.count !== rows.length) {
    const positions = new Map<string, number>();
    rows.forEach((m, i) => positions.set(JSON.stringify([m.bot, m.person, m.face, m.costume ?? 0]), i));
    faceIndexes.set(rows, index = { count: rows.length, positions });
  }
  const pos = (person: string) => index.positions.get(JSON.stringify([bot, person, face, costume])) ?? -1;
  return rows[Math.max(pos(id), linked ? pos(linked) : -1)];
}

/**
 * This person's image for this face (in this costume, 0 the default one), as known now, with
 * no wait: Omni's own (newest) first, then the bot's when allowed. undefined while the bot's
 * images have never been read (findSprite reads them).
 */
export function spriteNow(c: TtsCharacter, face: string, bot: EmotionBot, costume = 0, known = false): EmotionSprite | null | undefined {
  const data = emotionData(), worn = costume ? { costume } : {};
  // Whose faces these are is worked out once, not for every face ever made (thousands, on a bot played long): the
  // stage asks this for everyone on it, four ways each, at every line.
  const linked = linkedOwner(bot.id, c.id);
  const m = indexedFace(data.made, bot.id, c.id, linked || '', face, costume);
  if (m) return { face, name: m.name, path: m.path, source: 'omni', ...worn, ...(m.from ? { from: m.from } : {}) };
  // A nude face is only ever Omni's own: a bot's picture so named is not looked for (nobody checked who it shows).
  if (!data.settings.useExisting || costume === NUDE_COSTUME) return null;
  // `known`: the list as read, while fresh, and never read again from here (that bot may carry no character).
  const assets = known ? (pool?.bot === bot.id && Date.now() - pool.at <= POOL_MS ? pool.assets : undefined) : poolNow(bot);
  if (!assets) return undefined;
  // A costume's are Omni's own (`omni_이름_c2_happy`, in the bot once registered): its number reads as part of the name.
  const names = costume ? emotionNames(c).map(name => `${name}_c${costume}`) : emotionNames(c);
  const hit = assets.find(asset => assetMatchesExpression(asset.name, names, face));
  if (hit && !known) cutBotPicture(c, face, bot, costume, hit.key);
  return hit ? { face, name: hit.name, path: hit.key, source: 'bot', ...worn } : null;
}
/**
 * 자동 누끼 on the bot's own picture, the first time it is the face: read once (behind, one at a time, never while a reply
 * streams in), and if its background is one plain colour its copy without it becomes Omni's face of it. The bot's
 * picture stays as it was; one see-through already or with a room behind is left, and none is looked at twice.
 */
let cutting: Promise<void> = Promise.resolve();
const cutQueued = new Set<string>();
function cutBotPicture(c: TtsCharacter, face: string, bot: EmotionBot, costume: number, path: string): void {
  const data = emotionData();
  if (!data.settings.autoCutout || data.checked.includes(path) || cutQueued.has(path)) return;
  cutQueued.add(path);
  cutting = cutting.catch(() => {}).then(async () => {
    // A picture read whole and cut pixel by pixel on the reader's thread: not while they step through 옴니 뷰어 either.
    while (replyStreaming() || stepping(5000)) await sleep(1500);
    const now = await loadEmotionData();
    if (now.checked.includes(path) || !now.settings.autoCutout) return;
    const raw = await readPicture(path).catch(() => null);
    const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
    const out = bytes?.byteLength ? await cutoutBytes(bytes, { tolerance: now.settings.cutoutTolerance }) : null;
    now.checked = [...now.checked.filter(p => p !== path), path].slice(-1000);
    if (out?.result === 'cut' && !now.made.some(m => m.bot === bot.id && owns(c, bot, m.person) && m.face === face && (m.costume ?? 0) === costume)) {
      await replaceSprite(c, face, bot, out.bytes, costume, path);
      dbg('emotion.cutout', { message: `${c.name} · ${face}: 봇 그림의 배경을 지운 복사본`, path });
    } else await saveEmotionData();
  }).catch(error => { dbg('emotion.cutout', { message: String((error as Error)?.message || error) }, 'warn'); }).finally(() => cutQueued.delete(path));
}
/**
 * findSprite with no read of the bot: Omni's own faces, then the bot's pictures as last read while that list is fresh.
 * Undefined when they must be read (findSprite does that, with the bot read whole). `bot.character` is not looked at.
 */
export async function findSpriteKnown(c: TtsCharacter, face: string, bot: Pick<EmotionBot, 'id' | 'index'>, costume = 0): Promise<EmotionSprite | null | undefined> {
  const light: EmotionBot = { ...bot, character: {} };
  await Promise.all([loadEmotionData(), linkOwner(c, light)]);
  return spriteNow(c, face, light, costume, true);
}

export async function findSprite(c: TtsCharacter, face: string, bot: EmotionBot, costume = 0): Promise<EmotionSprite | null> {
  await Promise.all([loadEmotionData(), linkOwner(c, bot)]);
  const now = spriteNow(c, face, bot, costume);
  if (now !== undefined) return now;
  await botImages(bot);
  return spriteNow(c, face, bot, costume) ?? null;
}

/**
 * The other owner a voice card's faces may sit under: its roster person's `char:` one (face-owner.ts), where faces
 * drawn before the card was made are. The first lookup waits for it; after that it is read again behind once a minute
 * (the roster is not read for every line), and a lookup never waits on that re-read: the link known answers.
 */
const LINK_MS = 60_000;
interface Link { at: number; job: Promise<string>; owner?: string }
const links = new Map<string, Link>();
const linkKey = (bot: string, card: string): string => `${bot}\u0000${card}`;
function linkOwner(c: TtsCharacter, bot: EmotionBot): Promise<string> {
  if (rosterIdOf(c.id)) return Promise.resolve('');
  const key = linkKey(bot.id, c.id);
  // Read already with the costume names (the viewer reads those per bot ahead of the stage): no roster read here.
  const named = rosterOwnerOf(bot.id, c.id);
  if (named !== undefined) { links.set(key, { at: Date.now(), job: Promise.resolve(named), owner: named }); return Promise.resolve(named); }
  const kept = links.get(key);
  if (kept && (kept.owner === undefined || Date.now() - kept.at < LINK_MS)) return kept.owner === undefined ? kept.job : Promise.resolve(kept.owner);
  const row: Link = { at: Date.now(), job: Promise.resolve(''), owner: kept?.owner };
  row.job = rosterPerson(c, bot).then(person => (row.owner = person?.id ? rosterOwner(String(person.id)) : ''), () => (row.owner ??= ''));
  links.set(key, row);
  return kept ? Promise.resolve(kept.owner!) : row.job;
}
/** The `char:` owner linked to this card for this bot, once read; '' none (or not read yet). */
const linkedOwner = (bot: string, card: string): string => links.get(linkKey(bot, card))?.owner || '';
/** Whether a record's owner is this card's: its own id, or its roster person's `char:` one. */
export function owns(c: TtsCharacter, bot: EmotionBot, owner: string): boolean {
  if (owner === c.id) return true;
  const linked = linkedOwner(bot.id, c.id);
  return !!linked && owner === linked;
}

/**
 * The bot's people (its chat roster, then the shared one, with their folders' looks), one read for every lookup that
 * asks while it is under way: a list of tiles asks for everyone at once, and each read both rosters. Let go when it
 * is done, so a later lookup reads afresh and nothing is kept.
 */
const peopleReads = new Map<string, Promise<CharacterRecord[]>>();
function botPeople(bot: string): Promise<CharacterRecord[]> {
  const reading = peopleReads.get(bot);
  if (reading) return reading;
  const job = (async () => rosterWithFolderLooks([...await listCharacters(unifiedSessionIdForCharacter(bot)).catch(() => []), ...await listCharacters(GLOBAL_SCOPE).catch(() => [])], bot))()
    .finally(() => { if (peopleReads.get(bot) === job) peopleReads.delete(bot); });
  peopleReads.set(bot, job);
  return job;
}
/** The illustration roster's person for a TTS character (a stand-in card's by its own id), if any. */
async function rosterPerson(c: TtsCharacter, bot: EmotionBot): Promise<CharacterRecord | null> {
  // 폴더 공통 태그 go with the person here too: a sprite is drawn, and its age and looks judged, by what a shot would use.
  // This bot's chat roster first, then the shared one (as a voice card is found): a shared namesake (an older copy with
  // fewer costumes) must not stand in for the one the chat draws, or 표정 offers and draws that one's costumes.
  const people = await botPeople(bot.id);
  const own = rosterIdOf(c.id);
  if (own) return people.find(p => String(p.id) === own) ?? null;
  return people.find(p => !(p.scope === GLOBAL_SCOPE && p.disabled) && matchIllustrationSpeaker(p, [c], c.scope) === c) ?? null;
}
/**
 * The illustration character's costumes, by their numbers (0 the default one): what a cue's `이름_2` names. [] with none.
 * With 기본 nude or 천박모드 on, their nude one comes last (NUDE_COSTUME), for whoever may be drawn so.
 */
export async function spriteCostumes(c: TtsCharacter, bot: EmotionBot): Promise<Array<{ index: number; name: string; note: string }>> {
  const person = await rosterPerson(c, bot);
  const list = person ? ensureCostumes(person).costumes.map((costume, index) => ({ index, name: costume.name, note: cleanText(costume.note, 120) })) : [];
  const { nude, nudeAll } = (await loadEmotionData()).settings;
  if (list.length && (nude || nudeAll) && !nudeForbidden(person, underageRules(getConfig().card))) list.push({ index: NUDE_COSTUME, name: 'nude', note: '' });
  return list;
}
/**
 * What a sprite is drawn from: the looks (the roster's, else the bot's asset metadata; '' when neither has any) and
 * the wear, which 감정 에셋 › 이 태그가 들어가면 빼기 never sweeps (a nude face's own nude tags).
 * A costume other than the default is the illustration character's only: none there, nothing to draw it from.
 */
/** 기본 nude's wear for this person (see spriteParts). */
export function nudeWear(person: Partial<CharacterRecord>): string {
  const { costumes } = ensureCostumes(person), look = resolveCostumeFields(costumes[0]!, costumes);
  const gender = person.gender === 'girl' ? 'f' : person.gender === 'boy' ? 'm' : null;
  const body = wearBody(gender, !!penisTags(look.penis_size), false);
  const wear = wearTagsForWearState('', 'completely', gender, look.penis_size, true, undefined, body);
  return joinTags(wear, body.penis ? 'penis' : '', nudeAnatomyTagsFromAccessories(look.accessories), 'nsfw');
}
async function spriteParts(c: TtsCharacter, bot: EmotionBot, costume = 0): Promise<{ looks: string; wear: string; minor: boolean; costumeName?: string }> {
  const person = await rosterPerson(c, bot);
  // 최종 관문에 넘길 값 (underage.ts guardPicture): this person is drawn as under 18 in some costume they have. Someone with
  // no illustration character says nothing here: the gate still goes by what the lines say.
  const minor = !!person && nudeForbidden(person, underageRules(getConfig().card));
  const opts = { accessories: !(await loadEmotionData()).settings.dropAccessories };
  if (costume === NUDE_COSTUME) {
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 나이 제한에 걸리는 캐릭터(삽화 캐릭터가 없으면 모름)는 nude 그림을 만들지 않는다 (underage.ts).
    // ╚══════════════════════════════════════════════════════════════════════════╝
    if (!person || nudeForbidden(person, underageRules(getConfig().card))) throw new Error(`${c.name}은(는) 나이 제한에 걸리거나 삽화 캐릭터가 없어 nude 그림을 만들지 않습니다.`);
    // ╔══════════════════════════════════════════════════════════════════════════╗
    // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
    // ╚══════════════════════════════════════════════════════════════════════════╝
    // The default one's looks, undressed, and the wear a shot's `completely` is captioned with (wear-state.ts): a
    // girl's nipples and pussy, a man's penis by his 자지 크기, the anatomy kept in 무기/기타, and nsfw. It goes on after
    // 감정 에셋 › 이 태그가 들어가면 빼기, which is for the clothed faces. Breast size is the looks' own (large breasts,
    // flat chest): nothing is added for it.
    return { looks: characterPreviewTags(person, 'default', { ...opts, undressed: true }), wear: nudeWear(person), minor };
  }
  if (costume) {
    if (!person || !ensureCostumes(person).costumes[costume]) throw new Error(`${c.name}에게 ${costume}번 코스튬이 없습니다. 삽화 캐릭터 탭에서 코스튬을 확인해 주세요.`);
    return { looks: characterPreviewTags(person, costume, opts), wear: '', minor, costumeName: ensureCostumes(person).costumes[costume]!.name };
  }
  // The default costume, whichever the roster has on now: a face is the same person on every line.
  const roster = person ? characterPreviewTags(person, 'default', opts) : '';
  if (cleanText(roster)) return { looks: roster, wear: '', minor };
  const collected = await collectAssetNaiTags(emotionNames(c), { characterId: bot.id, roster: person ? [person] : [] }).catch(() => null);
  const group = collected?.packed.groups[0];
  return { looks: group ? group.common.join(', ') : '', wear: '', minor };
}
/** The tags a sprite is drawn from, as the character sheet shows them. '' when there are no looks. */
export async function spriteLooks(c: TtsCharacter, bot: EmotionBot, costume = 0): Promise<string> {
  const { looks, wear } = await spriteParts(c, bot, costume);
  return cleanText(looks) ? joinTags(looks, wear) : '';
}

// One sprite at a time, each asked for once; the asset tab and the viewer read `spriteJobs`.
const jobs = new Map<string, Promise<EmotionSprite>>();
let chain: Promise<unknown> = Promise.resolve();
export const spriteJobKey = (bot: string, person: string, face: string, costume = 0): string => `${bot}\u0000${person}\u0000${face}${costume ? `\u0000c${costume}` : ''}`;
export const spriteJobs = (): ReadonlySet<string> => new Set(jobs.keys());
/**
 * Where a draw stands in the one line: 0 while it is drawn, n with n draws before it, -1 when it is not asked for.
 * The jobs are drawn one after another in the order they were asked for, and each leaves the map before the next
 * starts, so the map's own order is the line and its first key the one being drawn.
 */
export function spriteJobPlace(key: string): number {
  let at = 0;
  for (const one of jobs.keys()) { if (one === key) return at; at++; }
  return -1;
}
/**
 * A draw that failed is tried again, never at once and never never: after 30 s, then a
 * minute, then two, up to ten (a viewer redraws often, and each try may cost Anlas).
 * 만들기 in the asset tab asks at once.
 */
const failures = new Map<string, { at: number; count: number; message: string; noLooks: boolean }>();
const backoff = (count: number): number => Math.min(600_000, 30_000 * 2 ** Math.max(0, count - 1));
/** Nothing to draw a face from (no roster looks, no asset tags): 옴니 뷰어 offers to make them (외형 없음 · 눌러서 만들기). */
export class NoLooksError extends Error {}
/** What the viewer says under a face it has no picture for: being drawn, or why it failed (`noLooks`: for want of looks). */
export function spriteStatus(bot: string, person: string, face: string, costume = 0): { state: 'running' | 'failed' | ''; message: string; noLooks?: boolean } {
  const key = spriteJobKey(bot, person, face, costume);
  if (jobs.has(key)) return { state: 'running', message: '' };
  const failed = failures.get(key);
  return failed ? { state: 'failed', message: failed.message, ...(failed.noLooks ? { noLooks: true } : {}) } : { state: '', message: '' };
}
/** Their looks made: every face of theirs that failed is asked for again at once, as if it never had. */
export function forgetSpriteFailures(bot: string, person: string): void {
  const theirs = spriteJobKey(bot, person, '');
  let forgot = false;
  for (const key of [...failures.keys()]) if (key.startsWith(theirs)) { failures.delete(key); forgot = true; }
  if (forgot) notify();
}
function queueJob(key: string, draw: () => Promise<EmotionSprite>, force: boolean): Promise<EmotionSprite> {
  const running = jobs.get(key);
  if (running) return running;
  const failed = failures.get(key);
  if (!force && failed && Date.now() < failed.at + backoff(failed.count)) return Promise.reject(new Error(failed.message));
  const job = chain.catch(() => {}).then(draw).then(sprite => { failures.delete(key); return sprite; }, error => {
    failures.set(key, { at: Date.now(), count: (failures.get(key)?.count || 0) + 1, message: String((error as Error)?.message || error).slice(0, 160), noLooks: error instanceof NoLooksError });
    throw error;
  }).finally(() => { jobs.delete(key); notify(); });
  jobs.set(key, job); chain = job; notify();
  return job;
}

/** Draws and saves one sprite. The bot's asset list gets it once no reply is streaming. `force`: no waiting out a failure. */
export function makeSprite(c: TtsCharacter, face: string, bot: EmotionBot, force = false, costume = 0): Promise<EmotionSprite> {
  return queueJob(spriteJobKey(bot.id, c.id, face, costume), () => drawSprite(c, face, bot, costume), force);
}
/**
 * A picture Omni made that can no longer be read (its file gone, or saved where Risu
 * cannot read it back) is forgotten, so it is drawn again: it no longer counts as made.
 */
export async function forgetMade(bot: string, person: string, face: string, costume = 0): Promise<void> {
  const data = await loadEmotionData(), before = data.made.length;
  const linked = linkedOwner(bot, person);
  data.made = data.made.filter(m => !(m.bot === bot && (m.person === person || (!!linked && m.person === linked)) && m.face === face && (m.costume ?? 0) === costume));
  if (data.made.length !== before) await saveEmotionData();
}
const listeners = new Set<() => void>();
export function subscribeSprites(callback: () => void): () => void { listeners.add(callback); return () => listeners.delete(callback); }
const notify = () => { for (const callback of listeners) callback(); };

/** The chat open in a bot as it was read (its chatPage's), for the session's own preset; '' none. */
function openChatId(bot: EmotionBot): string {
  const chats = Array.isArray(bot.character.chats) ? bot.character.chats as Array<Record<string, unknown> | null> : [];
  const chat = chats[Number(bot.character.chatPage) || 0];
  return cleanText(chat?.id ?? chat?.chatId, 200);
}
/**
 * One NovelAI image with the preset the bot draws with (drawingPresetId: the session's, else the bot's, else Omni's;
 * a picture every bot shares, Omni's). Waits for NovelAI to be free first (one generation at a
 * time per account: an illustration job running alongside would make one of them fail).
 */
async function drawPicture(input: { /** 최종 관문에 넘길 값 (underage.ts guardPicture). */ minor: boolean; prompt: (presetPositive: string, family: 'v5' | 'v4') => string; negative?: string; width: number; height: number; family?: 'v5' | 'v4'; effort?: 'high' | 'medium'; webp?: number; bot: EmotionBot | null; noPreset?: boolean; finish?: (bytes: Uint8Array, family: 'v5' | 'v4') => Promise<Uint8Array> }): Promise<Uint8Array> {
  const settings = (await loadEmotionData()).settings, config = getConfig();
  const nai = input.effort ? { ...config.nai, effort_v5: input.effort } : config.nai;
  if (imageBackendKind(nai) === 'comfy') throw new Error('감정 에셋은 NovelAI로만 만듭니다.');
  const family = input.family ?? settings.family, token = tokensForFamily(nai, family)[0] || '';
  if (!token) throw new Error('NovelAI API 키를 먼저 넣어 주세요.');
  const card = config.card, presets = Array.isArray(card.presets) ? card.presets : [];
  const presetId = input.bot ? await drawingPresetId(input.bot.id, openChatId(input.bot)) : cleanText(card.active_preset_id, 120);
  // 프리셋 없이: neither its tags nor its negative nor its sampler; the illustration settings' own steps and sampler draw.
  const preset = input.noPreset ? null : findPresetById(presets, presetId) ?? findPresetById(presets, cleanText(card.active_preset_id, 120)) ?? presets[0] ?? null;
  const familyNai = { ...nai, steps: naiStepsForFamily(nai, family), sampler: naiSamplerForFamily(nai, family) };
  const params = resolveGenerationCfgParams(familyNai, { cfg_scale: preset?.cfg_scale, cfg_rescale: preset?.cfg_rescale, steps: preset?.steps, sampler: preset?.sampler, scheduler: preset?.scheduler });
  const req: T2iRequest = {
    prompt: input.prompt(cleanText(preset?.positive || ''), family), negative_prompt: joinTags(cleanText(preset?.negative || ''), input.negative), width: input.width, height: input.height,
    seed: Math.floor(Math.random() * 4294967295) || 1, steps: params.steps, cfg_scale: params.cfg_scale, cfg_rescale: params.cfg_rescale,
    sampler: params.sampler, scheduler: params.scheduler, model: modelForRequest(modelForFamily(nai, family)), var_plus: false, characters: [],
  };
  while (getNaiInflight() > 0) await sleep(1500);
  const result = await generateT2i(token, req, cleanText(nai.request_url) || API_URL, { minor: input.minor }, { timeoutMs: 180000 });
  let bytes = new Uint8Array(result.raw_bytes);
  // Kept as WebP at this quality when asked (a background: blurred anyway); where WebP cannot be written, as drawn.
  if (input.webp) {
    const out = await encodeWebpQuality(bytes, input.webp).catch(() => null);
    if (out && isWebpBytes(new Uint8Array(out))) bytes = new Uint8Array(out);
  }
  if (input.finish) bytes = new Uint8Array(await input.finish(bytes, family));
  return bytes;
}
/**
 * Where a picture Omni made is kept (관리 › 저장하는 곳 › 표정 · 배경): Risu's inlay storage, which needs no row on any
 * bot, or a file of Risu's, which a bot's asset list (or the 참고이미지 module) must then name. Kept as a file wherever
 * the inlay storage is not to be had or did not take it.
 */
async function savePicture(bytes: Uint8Array, name: string): Promise<string> {
  const kept = await putInlayPicture(bytes, name);
  if (kept) return kept;
  const host = risuHost();
  if (!host?.saveAsset) throw new Error('Risu 에셋 저장을 쓸 수 없습니다.');
  const path = normalizeAssetPath(cleanText(await host.saveAsset(bytes.slice()), 800));
  if (!path) throw new Error('감정 에셋 파일을 저장하지 못했습니다.');
  return path;
}
async function saveFace(bytes: Uint8Array, c: TtsCharacter, face: string, bot: EmotionBot, costume: number, label?: string) {
  const ext = sniffImageMime(bytes) === 'image/webp' ? 'webp' : 'png';
  const name = emotionAssetName(c.name, face, ext, costume);
  if (costume && costume !== NUDE_COSTUME && !label && await spriteStoreIsInlay()) {
    const owner = await rosterPerson(c, bot).catch(() => null);
    if (owner) label = ensureCostumes(owner).costumes[costume]?.name;
  }
  const outfit = costume === NUDE_COSTUME ? 'nude' : costume ? label || `c${costume}` : 'default';
  return { name, path: await savePicture(bytes, emotionInlayName(c.name, outfit, face, c.id, bot.id, ext)) };
}

/**
 * The names of these records that a bot's asset list may hold: a file's (listed, or about to be), and an inlay's that
 * was a file once (옮기기 leaves its row on the bot). An inlay's own is on no bot, and no bot is read to take it off.
 */
const namesOnBot = (rows: readonly EmotionMade[]): string[] => [...new Set(rows.filter(m => m.registered || !isInlayPath(m.path)).map(m => m.name))];
/**
 * A face put in by hand (편집: a bot asset, a file, or the picture with its background taken): saved as Omni's own under
 * the name a drawn one has (`omni_이름_감정.png`), in its place. The bot's own picture it came from stays as it was.
 */
export async function replaceSprite(c: TtsCharacter, face: string, bot: EmotionBot, bytes: Uint8Array, costume = 0, from = ''): Promise<EmotionSprite> {
  if (!bytes.byteLength) throw new Error('그림이 비어 있습니다.');
  const { name, path } = await saveFace(bytes, c, face, bot, costume);
  await remember(bot.id, c.id, face, name, path, costume, from);
  failures.delete(spriteJobKey(bot.id, c.id, face, costume));
  notify();
  return { face, name, path, source: 'omni', ...(costume ? { costume } : {}), ...(from ? { from } : {}) };
}
/**
 * Several faces put in at once (a character file read in). Each picture is saved as replaceSprite saves it; what was
 * made is written once at the end, not once a face. In the order given: the sprite, or the Error that face met.
 */
export async function replaceSprites(list: ReadonlyArray<{ card: TtsCharacter; face: string; bytes: Uint8Array; costume?: number }>, bot: EmotionBot, each?: (done: number) => void): Promise<Array<EmotionSprite | Error>> {
  const out: Array<EmotionSprite | Error> = [];
  if (!risuHost()?.saveAsset && !inlayStoreAvailable()) throw new Error('Risu 에셋 저장을 쓸 수 없습니다.');
  const data = emotionData();
  let made = false;
  for (const { card, face, bytes, costume = 0 } of list) {
    try {
      if (!bytes.byteLength) throw new Error('그림이 비어 있습니다.');
      const { name, path } = await saveFace(bytes, card, face, bot, costume);
      data.made = [...data.made.filter(m => !(m.bot === bot.id && m.person === card.id && m.face === face && (m.costume ?? 0) === costume)), { bot: bot.id, person: card.id, face, name, path, registered: false, at: Date.now(), ...(costume ? { costume } : {}) }];
      failures.delete(spriteJobKey(bot.id, card.id, face, costume));
      made = true;
      out.push({ face, name, path, source: 'omni', ...(costume ? { costume } : {}) });
    } catch (error) { out.push(error instanceof Error ? error : new Error(String(error))); }
    each?.(out.length);
  }
  if (made) { await saveEmotionData(); registerWhenIdle(); notify(); }
  return out;
}
async function remember(owner: string, person: string, face: string, name: string, path: string, costume = 0, from = ''): Promise<void> {
  const data = emotionData();
  data.made = [...data.made.filter(m => !(m.bot === owner && m.person === person && m.face === face && (m.costume ?? 0) === costume)), { bot: owner, person, face, name, path, registered: false, at: Date.now(), ...(costume ? { costume } : {}), ...(from ? { from } : {}) }];
  await saveEmotionData();
  registerWhenIdle();
}
/**
 * 표정 탭 › 자동 · 흰색 · 검은색 · 원본: every face given, of one costume, at once. A face is cut from the picture it came
 * from (`from`) when Omni keeps one, so cutting again with another colour never cuts a cut picture; 원본 puts that one
 * back. A face drawn with its background taken as it was drawn has no picture before: 원본 leaves it (`lost`).
 */
export interface RecutCount { done: number; same: number; lost: number }
export async function recutSprites(c: TtsCharacter, bot: EmotionBot, costume: number, faces: readonly string[], color: CutoutColor | 'none'): Promise<RecutCount> {
  const count: RecutCount = { done: 0, same: 0, lost: 0 };
  const tolerance = (await loadEmotionData()).settings.cutoutTolerance;
  for (const face of faces) {
    const row = await findSprite(c, face, bot, costume);
    if (!row) continue;
    const source = row.from || row.path;
    if (color === 'none' && !row.from) { if (row.source === 'omni') count.lost++; else count.same++; continue; }
    const raw = await readPicture(source).catch(() => null);
    const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
    if (!bytes?.byteLength) { count.lost++; continue; }
    if (color === 'none') { await replaceSprite(c, face, bot, bytes, costume, source); count.done++; continue; }
    const out = await cutoutBytes(bytes, { color, tolerance });
    if (out.result === 'cut') { await replaceSprite(c, face, bot, out.bytes, costume, source); count.done++; } else count.same++;
  }
  return count;
}
async function drawSprite(c: TtsCharacter, face: string, bot: EmotionBot, costume = 0): Promise<EmotionSprite> {
  const settings = (await loadEmotionData()).settings;
  const parts = await spriteParts(c, bot, costume);
  const looks = excludeTags(parts.looks, settings.excludeTags);
  if (!looks) throw new NoLooksError(`${c.name}의 외형 태그가 없습니다. 삽화 캐릭터 탭에서 외형을 채우면 만들 수 있습니다.`);
  const bytes = await drawPicture({
    minor: parts.minor, bot, width: settings.width, height: settings.height, effort: settings.effort === 'follow' ? undefined : settings.effort,
    // 선행 · 후행 are the user's own words: only what comes from elsewhere is swept. The wear goes on after the sweep.
    prompt: (style, family) => emotionPrompt({ looks: joinTags(excludeTags(style, settings.excludeTags), looks, parts.wear), face, faceTags: settings.faceTags[face],
      pose: settings.pose, prefix: settings.prefix, suffix: settings.suffix, transparent: family === 'v5' && settings.transparent }),
    // 자동 누끼: drawn on white (V4·V4.5, or V5 with 투명 배경 off), the white goes before it is saved. Drawn transparent,
    // it is saved as it comes, never read.
    finish: async (drawn, family) => family === 'v5' && settings.transparent || !settings.autoCutout ? drawn : (await cutoutBytes(drawn, { tolerance: settings.cutoutTolerance })).bytes,
  });
  const { name, path } = await saveFace(bytes, c, face, bot, costume, parts.costumeName);
  await remember(bot.id, c.id, face, name, path, costume);
  dbg('emotion.sprite', { message: `${c.name}${costume ? ` · ${costume}번 코스튬` : ''} · ${face}`, path });
  return { face, name, path, source: 'omni', ...(costume ? { costume } : {}) };
}

// ── place backgrounds ──────────────────────────────────────────────────────
/** Backgrounds live beside sprites in the store, under this person key and the place as their face. */
export const PLACE_PERSON = '__place__';
export { backgroundName, placeKey };
/** A background for a sample place is every bot's: its record's owner, and its home the 참고이미지 module. */
export const SHARED_BOT = '*';
export const isSamplePlace = (place: string): boolean => PLACE_SAMPLES.some(sample => samePlace(sample, place));
const ownerOf = (place: string, bot: EmotionBot | null): string => isSamplePlace(place) ? SHARED_BOT : bot?.id || '';
// Records saved before faces kept their whole length hold only the first 40 characters of the tags.
const recordFor = (m: EmotionMade, k: string) => m.person === PLACE_PERSON && (m.face === k || samePlace(m.face, k) || (m.face.length === 40 && k.startsWith(m.face)));
/**
 * The bot's own asset rows, as its character holds them. Not botImages: that lists every
 * enabled module's too, and the 참고이미지 module's shared backgrounds would pass for the bot's.
 */
const ownAssets = (bot: EmotionBot): RisuNamedAsset[] => parseRisuAssetRows(bot.character.additionalAssets);
/** Every place this bot has its own background for: Omni's records and its assets named by their tags. */
export async function backgroundPlaces(bot: EmotionBot): Promise<string[]> {
  const out: string[] = [];
  const add = (place: string) => { const k = placeKey(place); if (k && !out.some(known => samePlace(known, k))) out.push(k); };
  for (const m of [...(await loadEmotionData()).made].reverse()) if (m.bot === bot.id && m.person === PLACE_PERSON) add(m.face);
  for (const asset of ownAssets(bot)) { const place = backgroundPlace(String(asset.name || '')); if (place && !hashedPlace(place)) add(place); }
  return out;
}
/** Every place there is a background for in every chat: Omni's records and the 참고이미지 module's. */
export async function sharedBackgroundPlaces(): Promise<string[]> {
  const out: string[] = [];
  const add = (place: string) => { const k = placeKey(place); if (k && !out.some(known => samePlace(known, k))) out.push(k); };
  for (const m of [...(await loadEmotionData()).made].reverse()) if (m.bot === SHARED_BOT && m.person === PLACE_PERSON) add(m.face);
  for (const [name] of await sharedBackgroundRows()) { const place = backgroundPlace(name); if (place && !hashedPlace(place)) add(place); }
  return out;
}
/** The shared background for a place: Omni's record, else the 참고이미지 module's (drawn on another device, or the record is gone). */
export async function findSharedBackground(place: string): Promise<EmotionSprite | null> {
  const k = placeKey(place);
  if (!k) return null;
  const made = [...(await loadEmotionData()).made].reverse().find(m => m.bot === SHARED_BOT && recordFor(m, k));
  if (made) return { face: k, name: made.name, path: made.path, source: 'omni', shared: true };
  const row = (await sharedBackgroundRows()).find(([name]) => { const named = backgroundPlace(name); return !!named && samePlace(named, k); });
  return row ? { face: k, name: row[0], path: row[1], source: 'omni', shared: true } : null;
}
/** A place's background for this bot: its own first (what it was drawn for), then the one every bot uses. */
export async function findBackground(place: string, bot: EmotionBot): Promise<EmotionSprite | null> {
  const k = placeKey(place);
  if (!k) return null;
  const made = [...(await loadEmotionData()).made].reverse().find(m => m.bot === bot.id && recordFor(m, k));
  if (made) return { face: k, name: made.name, path: made.path, source: 'omni' };
  // The bot's own assets: one drawn before (`omni_bg_<tags>`, earlier `bg_<tags>` or `bg_<hash>`).
  const hash = compactHash(k).slice(0, 12);
  const hit = (await botImages(bot)).find(asset => { const named = backgroundPlace(String(asset.name || '')); return !!named && (named === hash || samePlace(named, k)); });
  if (hit) return { face: k, name: hit.name, path: hit.key, source: 'bot' };
  return findSharedBackground(k);
}
/** Its drawing's state (being drawn, failed and why), for the place's owner: the bot, or every bot for a sample. */
export const backgroundStatus = (place: string, bot: EmotionBot | null): ReturnType<typeof spriteStatus> => spriteStatus(ownerOf(place, bot), PLACE_PERSON, placeKey(place));
/**
 * A place with nobody in it, drawn once and kept as `omni_bg_<tags>`: V5 at medium effort
 * (a background is blurred behind the cast anyway, so the cheaper pass does), nobody in
 * it by a strong `2::no humans::`, and the place's own tags. A sample place's is every
 * bot's, in the 참고이미지 module (no bot needed); any other the bot's own asset.
 */
export function makeBackground(place: string, bot: EmotionBot | null, force = false): Promise<EmotionSprite> {
  const k = placeKey(place), owner = ownerOf(k, bot), shared = owner === SHARED_BOT;
  if (!owner) return Promise.reject(new Error('이 장소의 배경은 봇과의 채팅을 연 뒤 그릴 수 있습니다.'));
  return queueJob(spriteJobKey(owner, PLACE_PERSON, k), async () => {
    const v5 = !!tokensForFamily(getConfig().nai, 'v5')[0], settings = (await loadEmotionData()).settings;
    // Wide (the stage is), WebP at 50: blurred behind the cast, the detail is never seen.
    // A background every bot shares draws with Omni's preset; a bot's own, with the bot's (its session's); 프리셋 없이, with neither.
    // A place: nobody is in it.
    const bytes = await drawPicture({ minor: false, bot: shared ? null : bot, width: 1216, height: 832, family: v5 ? 'v5' : undefined, effort: 'medium', webp: 0.5, negative: '1girl, 1boy, people, person, character, crowd, text',
      noPreset: settings.bgPreset === 'none', prompt: style => joinTags(style, settings.bgPrefix, k) });
    const name = backgroundName(k, sniffImageMime(bytes) === 'image/webp' ? 'webp' : 'png');
    const path = await savePicture(bytes, name);
    await remember(owner, PLACE_PERSON, k, name, path);
    dbg('emotion.background', { message: `${shared ? '(shared) ' : ''}${k}`, path });
    return { face: k, name, path, source: 'omni' as const, shared };
  }, force);
}
/** The asset names a place's background goes by now (its record's, and any named for its tags). */
async function backgroundNames(k: string, bot: EmotionBot | null, shared: boolean): Promise<string[]> {
  const owner = shared ? SHARED_BOT : bot?.id || '', names = new Set<string>();
  for (const m of (await loadEmotionData()).made) if (m.bot === owner && recordFor(m, k)) names.add(m.name);
  const listed = shared ? (await sharedBackgroundRows()).map(([name]) => name) : bot ? ownAssets(bot).map(asset => String(asset.name || '')) : [];
  for (const name of listed) { const named = backgroundPlace(name); if (named && samePlace(named, k)) names.add(name); }
  return [...names];
}
/** Drawn again: the new picture takes the place's name; one under an older name goes. */
export async function redrawBackground(place: string, bot: EmotionBot | null, shared: boolean): Promise<EmotionSprite> {
  const k = placeKey(place), before = await backgroundNames(k, bot, shared);
  const made = await makeBackground(k, shared ? null : bot, true);
  const stale = before.filter(name => name !== made.name);
  if (stale.length) await takeOff(stale, bot, shared);
  return made;
}
/** Deleted: its record and its asset rows (the bot's, or the 참고이미지 module's). Drawn again only when wanted again. */
export async function deleteBackground(place: string, bot: EmotionBot | null, shared: boolean): Promise<void> {
  const k = placeKey(place), owner = shared ? SHARED_BOT : bot?.id || '';
  await takeOff(await backgroundNames(k, bot, shared), bot, shared);
  const data = await loadEmotionData();
  data.made = data.made.filter(m => !(m.bot === owner && recordFor(m, k)));
  failures.delete(spriteJobKey(owner, PLACE_PERSON, k));
  await saveEmotionData();
  notify();
}
async function takeOff(names: string[], bot: EmotionBot | null, shared: boolean): Promise<void> {
  if (!names.length) return;
  if (shared) { await removeSharedBackgrounds(names); return; }
  if (!bot) return;
  // A character write carries the chats too: never while a reply streams.
  if (replyStreaming()) throw new Error('응답이 오는 중에는 봇을 고치지 않습니다. 끝난 뒤 다시 눌러 주세요.');
  await removeCharacterAssetRows({ id: bot.id, index: bot.index }, names);
  forgetEmotionPool();
}

// ── made ahead, while NovelAI idles ────────────────────────────────────────
/**
 * After a reply: the faces its speakers showed and its place, made before the
 * viewer needs them. Only while no reply streams and NovelAI is free, only what
 * the account generates without Anlas, and a few per reply.
 */
const AHEAD_PER_REPLY = 6;
let freeCheck: { at: number; free: boolean } | undefined;
async function generatesFree(): Promise<boolean> {
  if (freeCheck && Date.now() - freeCheck.at < 10 * 60_000) return freeCheck.free;
  const settings = (await loadEmotionData()).settings, token = tokensForFamily(getConfig().nai, settings.family)[0] || '';
  let free = false;
  try {
    const q = await getNaiQuotaDetail(token) as { opus?: boolean; unlimitedImageGeneration?: boolean; v5_usage?: { remaining: number } };
    free = !!(q.opus || q.unlimitedImageGeneration) && (settings.family !== 'v5' || !q.v5_usage || q.v5_usage.remaining > 0);
  } catch { free = false; }
  freeCheck = { at: Date.now(), free };
  return free;
}
export async function makeAhead(wants: ReadonlyArray<{ person: TtsCharacter; face: string; costume?: number } | { place: string }>, bot: EmotionBot): Promise<number> {
  const settings = (await loadEmotionData()).settings;
  if (getConfig().card.power===false || !settings.enabled || !settings.autoGenerate || !wants.length || !await generatesFree()) return 0;
  let queued = 0;
  for (const want of wants) {
    if (queued >= AHEAD_PER_REPLY) break;
    if ('place' in want) {
      if (!settings.placeBackgrounds || !placeKey(want.place) || await findBackground(want.place, bot)) continue;
      void makeBackground(want.place, bot).catch(() => {}); queued++;
    } else {
      const costume = want.costume ?? 0;
      if (await findSprite(want.person, want.face, bot, costume) || !await spriteLooks(want.person, bot, costume).catch(() => '')) continue;
      void makeSprite(want.person, want.face, bot, false, costume).catch(() => {}); queued++;
    }
  }
  return queued;
}

// A character write carries the chats too: never while a reply streams.
const POLL_MS = 1500;
let registerTimer: ReturnType<typeof setTimeout> | undefined;
const replyStreaming = (): boolean => { const live = Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__'); return typeof live === 'function' && !!live(); };
/**
 * Pictures drawn while 옴니 뷰어 is read (a background for the scene, a face for a line) are held and put on the bot
 * together once the reader's hands rest: the write is the whole bot read three times and written once, and between
 * two steps it was a step that came late. The file and its record are saved already, so the viewer shows it meanwhile;
 * the wait is capped, so a long read still gets them on the bot.
 */
const REGISTER_REST_MS = 8000, REGISTER_CAP_MS = 180_000;
let registerWanted = 0;
export function registerWhenIdle(): void {
  if (registerTimer) return;
  registerWanted ||= Date.now();
  registerTimer = setTimeout(() => {
    registerTimer = undefined;
    // Nor while an illustration is on its way into the reply: its bake writes the bot too, and the two writes back to
    // back were the bot read six times over in the second the reply ended.
    if (replyStreaming() || jobs.size || shotsHeld() || (stepping(REGISTER_REST_MS) && Date.now() - registerWanted < REGISTER_CAP_MS)) { registerWhenIdle(); return; }
    registerWanted = 0;
    void registerMadeSprites().catch(error => dbg('emotion.register', { message: String((error as Error)?.message || error) }, 'warn'));
  }, POLL_MS);
}
/**
 * Writes to the bots' asset lists one at a time (a registration, 감정 에셋 비우기): two registrations at once each took
 * the faces waiting then, and one that had taken a face before 비우기 put it back on the bot after it was taken off.
 */
let assetTurn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = assetTurn.catch(() => {}).then(work);
  assetTurn = run.catch(() => {});
  return run;
}
/** Sprites saved but not yet in their bot's asset list: one write per bot. */
export function registerMadeSprites(): Promise<void> { return inTurn(registerNow); }
async function registerNow(): Promise<void> {
  // An inlay is kept by Risu under its own id: it goes on no bot and into no module.
  const data = await loadEmotionData(), waiting = data.made.filter(m => !m.registered && !isInlayPath(m.path));
  if (!waiting.length) return;
  const host = risuHost();
  const byBot = new Map<string, EmotionMade[]>();
  for (const m of waiting) byBot.set(m.bot, [...(byBot.get(m.bot) || []), m]);
  for (const [botId, rows] of byBot) {
    // Every bot's (a sample place): into the 참고이미지 module, apart from any bot.
    if (botId === SHARED_BOT) {
      try { await putSharedBackgrounds(rows.map(m => ({ name: m.name, path: m.path }))); for (const m of rows) m.registered = true; }
      catch (error) { dbg('emotion.register.shared', { message: String((error as Error)?.message || error) }, 'warn'); }
      continue;
    }
    const index = await botIndex(botId);
    if (index < 0 || !host) continue;
    await putCharacterAssetRows({ id: botId, index }, rows.map(m => ({ name: m.name, path: m.path })));
    for (const m of rows) m.registered = true;
  }
  // The list of the bot's own pictures is not read again for this: what went on the bot is Omni's own, found by its
  // record before that list is looked at (spriteNow, findBackground), and reading it is every module read whole.
  await saveEmotionData();
}
/**
 * 관리 › 저장하는 곳 › 표정 · 배경: where Omni's faces and backgrounds are kept, and the move between the two.
 *
 * To the inlay storage: each picture is read from its file and handed to Risu, and its record points there from then
 * on. The file and its row on the bot are left as they were (nothing is deleted; the bot is not written). Back to
 * files: each is read from the inlay storage and saved as a file, and goes on its bot's asset list with the others
 * waiting (one write a bot). A picture that cannot be read or kept stays where it is and is said so.
 *
 * `move: false`: only the choice changes. What was made stays where it is and is read from there as before (a
 * record says where its picture is); what is made from then on goes to the place chosen.
 * Several pictures go at once (MOVE_AT_ONCE): each is a read and a save that wait on Risu, not on this thread.
 */
const MOVE_AT_ONCE = 6;
export type SpriteStoreMode = 'asset' | 'inlay';
export async function spriteStoreMode(): Promise<SpriteStoreMode> { return (await loadFolderData()).spriteStore === 'inlay' ? 'inlay' : 'asset'; }
const movable = (m: EmotionMade, mode: SpriteStoreMode): boolean => isInlayPath(m.path) !== (mode === 'inlay');
/** How many pictures are not where `mode` keeps them. */
export async function spritesToMove(mode: SpriteStoreMode): Promise<number> { return (await loadEmotionData()).made.filter(m => movable(m, mode)).length; }
export interface SpriteMoveStep { before?: (at: number, total: number, name: string) => void | Promise<void>; after?: (name: string, error: string | null) => void | Promise<void> }
export async function setSpriteStoreMode(mode: SpriteStoreMode, onStep: SpriteMoveStep = {}, opts: { move?: boolean } = {}): Promise<{ moved: number; failed: Array<{ name: string; message: string }> }> {
  if (mode === 'inlay' && !inlayStoreAvailable()) throw new Error('이 Risu에는 플러그인이 쓸 수 있는 인레이 저장소가 없습니다.');
  const folders = await loadFolderData();
  if (mode === 'inlay') folders.spriteStore = 'inlay'; else delete folders.spriteStore;
  await saveFolderData();
  const result = { moved: 0, failed: [] as Array<{ name: string; message: string }> };
  if (opts.move === false) return result;
  const data = await loadEmotionData(), todo = data.made.filter(m => movable(m, mode));
  const host = risuHost();
  let taken = 0, finished = 0;
  const one = async (i: number, m: EmotionMade): Promise<void> => {
    await onStep.before?.(i, todo.length, m.name);
    try {
      const raw = await readPicture(m.path).catch(() => null);
      const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
      if (!bytes?.byteLength) throw new Error('그림을 읽지 못했어요');
      let path = '';
      if (mode === 'inlay') {
        const outfit = m.costume === NUDE_COSTUME ? 'nude' : m.costume ? `c${m.costume}` : 'default';
        const person = m.name.replace(/^omni_(?:c\d+_|nude_)?/, '').split('_' + m.face + '.')[0] || m.person;
        const name = m.person === PLACE_PERSON ? m.name : emotionInlayName(person, outfit, m.face, m.person, m.bot, sniffImageMime(bytes) === 'image/webp' ? 'webp' : 'png');
        path = await putInlayPicture(bytes, name, true);
      }
      else if (host?.saveAsset) path = normalizeAssetPath(cleanText(await host.saveAsset(bytes.slice()), 800));
      if (!path) throw new Error(mode === 'inlay' ? '인레이 저장소가 받지 않았어요' : '파일로 저장하지 못했어요');
      // Replaced or deleted meanwhile (a face drawn again as this ran): the copy just made is nobody's.
      if (!data.made.includes(m)) return;
      m.path = path;
      // A file anew: it waits for its bot's list like one just drawn. An inlay: its old row on the bot is as it was.
      if (mode === 'asset') m.registered = false;
      result.moved++;
      await onStep.after?.(m.name, null);
    } catch (error) {
      const message = String((error as Error)?.message || error);
      dbg('emotion.store.move', { message: `${m.name}: ${message}` }, 'warn');
      result.failed.push({ name: m.name, message });
      await onStep.after?.(m.name, message);
    }
  };
  const worker = async (): Promise<void> => {
    while (taken < todo.length) {
      const i = taken++;
      await one(i, todo[i]!);
      // Saved as it goes: a move stopped half-way has lost nothing, and goes on from there the next time.
      if (++finished % 20 === 0) await saveEmotionData();
    }
  };
  await Promise.all(Array.from({ length: Math.min(MOVE_AT_ONCE, todo.length) }, worker));
  await saveEmotionData();
  forgetEmotionPool();
  if (mode === 'asset' && result.moved) registerWhenIdle();
  notify();
  return result;
}
/**
 * 고아 메모 정리: the records of pictures whose bot is gone from Risu, or whose person is gone: a voice card from TTS
 * 캐릭터, a roster person's own (`char:`) from that bot's roster and the shared one. Nothing else
 * ever drops them (a redraw replaces its own, a background's delete takes its own). Only the records, never the
 * files: those are Risu's assets. A shared background (every bot's) and a place stay. Null when Risu's bot list
 * cannot be read: then nothing counts as gone.
 */
export interface OrphanMade { records: EmotionMade[]; bots: number; people: number; bytes: number }
const madeKey = (m: EmotionMade): string => [m.bot, m.person, m.face, m.costume ?? 0].join('|');
export async function orphanMade(): Promise<OrphanMade | null> {
  const db = await risuHost()?.getDatabase?.(['characters']).catch(() => null);
  const list = Array.isArray(db?.characters) ? db!.characters as Array<{ chaId?: unknown }> : null;
  if (!list) return null;
  const bots = new Set(list.map(c => String(c?.chaId || '')).filter(Boolean));
  const people = new Set((await loadTtsData()).characters.map(c => c.id));
  const made = (await loadEmotionData()).made;
  // A roster person's own faces (`char:<id>`) are theirs while that bot's roster or the shared one has them. A roster
  // that cannot be read keeps its faces: nothing counts as gone on a failed read.
  const rostered = new Map<string, Set<string> | null>();
  const readRoster = async (scope: string): Promise<Set<string> | null> => {
    if (!rostered.has(scope)) rostered.set(scope, await listCharacters(scope).then(rows => new Set(rows.map(row => String(row.id))), () => null));
    return rostered.get(scope)!;
  };
  const personGone = async (m: EmotionMade): Promise<boolean> => {
    if (m.person === PLACE_PERSON) return false;
    const own = rosterIdOf(m.person);
    if (!own) return !people.has(m.person);
    const [mine, shared] = [await readRoster(unifiedSessionIdForCharacter(m.bot)), await readRoster(GLOBAL_SCOPE)];
    return !!mine && !!shared && !mine.has(own) && !shared.has(own);
  };
  const records: EmotionMade[] = [];
  for (const m of made) if (m.bot !== SHARED_BOT && (!bots.has(m.bot) || await personGone(m))) records.push(m);
  return { records, bots: new Set(records.filter(m => !bots.has(m.bot)).map(m => m.bot)).size,
    people: new Set(records.filter(m => bots.has(m.bot)).map(m => m.person)).size, bytes: JSON.stringify(records).length };
}
export async function forgetOrphans(records: readonly EmotionMade[]): Promise<number> {
  const gone = new Set(records.map(madeKey)), data = await loadEmotionData(), before = data.made.length;
  data.made = data.made.filter(m => !gone.has(madeKey(m)));
  if (data.made.length !== before) { forgetEmotionPool(); await saveEmotionData(); notify(); }
  return before - data.made.length;
}
/**
 * 감정 에셋 비우기 (the reader changing the art style): every face Omni made for this bot's people, each costume, out
 * of the bot's assets and out of the records, so each is drawn again when it is needed, with the preset the bot draws
 * with now. The bot's own pictures and the backgrounds stay. Not while a reply streams (a character write carries the
 * chats), nor while one of them is being drawn (it would come back after).
 */
const madeFaces = (data: { made: EmotionMade[] }, botId: string): EmotionMade[] => data.made.filter(m => m.bot === botId && m.person !== PLACE_PERSON);
export async function madeSpriteCount(botId: string): Promise<number> { return madeFaces(await loadEmotionData(), botId).length; }
export async function clearMadeSprites(bot: EmotionBot): Promise<number> {
  if (replyStreaming()) throw new Error('응답이 오는 중에는 봇을 고치지 않습니다. 끝난 뒤 다시 눌러 주세요.');
  const theirs = `${bot.id}\u0000`, place = `${theirs}${PLACE_PERSON}\u0000`;
  if ([...jobs.keys()].some(key => key.startsWith(theirs) && !key.startsWith(place))) throw new Error('만드는 중인 그림이 끝난 뒤 다시 눌러 주세요.');
  // In turn with the registrations: none under way puts a face back after it is taken off.
  return inTurn(() => clearNow(bot, theirs, place));
}
/**
 * 지우기 on one face: Omni's picture of it (drawn, or put in by 편집) goes from the records and from the bot's assets.
 * With 기존 에셋 쓰기 on, the bot's own picture of that face (if it has one) is the face again; else it has none (made
 * anew when 자동 생성 asks for it). The bot's own pictures are never taken. False when Omni had none of it.
 */
export async function deleteSprite(c: TtsCharacter, face: string, bot: EmotionBot, costume = 0): Promise<boolean> {
  if (replyStreaming()) throw new Error('응답이 오는 중에는 봇을 고치지 않습니다. 끝난 뒤 다시 눌러 주세요.');
  const key = spriteJobKey(bot.id, c.id, face, costume);
  if (jobs.has(key)) throw new Error('만드는 중인 그림이 끝난 뒤 다시 눌러 주세요.');
  return inTurn(async () => {
    const data = await loadEmotionData();
    const gone = data.made.filter(m => m.bot === bot.id && owns(c, bot, m.person) && m.face === face && (m.costume ?? 0) === costume);
    if (!gone.length) return false;
    await removeCharacterAssetRows({ id: bot.id, index: bot.index }, namesOnBot(gone));
    data.made = data.made.filter(m => !gone.includes(m));
    failures.delete(key);
    forgetEmotionPool();
    await saveEmotionData();
    notify();
    return true;
  });
}
/**
 * A person taken out of the roster: every face Omni made of them for this bot goes with them, from the records and the
 * bot's assets, as 지우기 takes one. `owners`: their `char:` owner and their voice card's id. The bot's own pictures
 * are never taken. Not while a reply streams in or one of theirs is being drawn: it waits those out, then runs.
 */
export async function deleteFacesOf(owners: readonly string[], bot: Pick<EmotionBot, 'id' | 'index'>): Promise<number> {
  const theirs = owners.map(owner => `${bot.id}\u0000${owner}\u0000`), mine = new Set(owners);
  const drawing = (): boolean => [...jobs.keys()].some(key => theirs.some(head => key.startsWith(head)));
  while (replyStreaming() || drawing()) await sleep(1500);
  return inTurn(async () => {
    const data = await loadEmotionData();
    const gone = data.made.filter(m => m.bot === bot.id && mine.has(m.person));
    for (const owner of owners) delete data.seen[owner];
    for (const key of [...failures.keys()]) if (theirs.some(head => key.startsWith(head))) failures.delete(key);
    if (gone.length) {
      await removeCharacterAssetRows({ id: bot.id, index: bot.index }, namesOnBot(gone));
      data.made = data.made.filter(m => !gone.includes(m));
      forgetEmotionPool();
    }
    await saveEmotionData();
    notify();
    return gone.length;
  });
}
async function clearNow(bot: EmotionBot, theirs: string, place: string): Promise<number> {
  const data = await loadEmotionData(), gone = madeFaces(data, bot.id);
  if (!gone.length) return 0;
  // Every name, listed or not yet (one being put on the bot as this runs): a name not on it is passed over.
  await removeCharacterAssetRows({ id: bot.id, index: bot.index }, namesOnBot(gone));
  data.made = data.made.filter(m => !(m.bot === bot.id && m.person !== PLACE_PERSON));
  for (const key of [...failures.keys()]) if (key.startsWith(theirs) && !key.startsWith(place)) failures.delete(key);
  forgetEmotionPool();
  await saveEmotionData();
  notify();
  return gone.length;
}
async function botIndex(botId: string): Promise<number> {
  const bot = await currentEmotionBot();
  if (bot?.id === botId) return bot.index;
  const db = await risuHost()?.getDatabase?.(['characters']).catch(() => null);
  const list = Array.isArray(db?.characters) ? db!.characters as Array<{ chaId?: unknown }> : [];
  return list.findIndex(c => String(c?.chaId || '') === botId);
}

/**
 * The faces each TTS character showed in these replies (their `(tone)` headers),
 * remembered for the asset tab. Returns the faces found per TTS character id.
 */
export function collectFaces(replies: readonly string[], scope: string): Map<string, Set<string>> {
  const tts = ttsData(), words = emotionData().settings.words, found = new Map<string, Set<string>>();
  for (const reply of replies) for (const segment of parseTtsMessage(String(reply || ''))) {
    if (segment.kind !== 'dialogue' || !segment.speaker) continue;
    const face = expressionOfTone(segment.tone, words);
    const who = face ? resolveTtsSpeaker(segment.speaker, tts.characters, scope) : null;
    if (!who || !face) continue;
    found.set(who.id, (found.get(who.id) ?? new Set()).add(face));
  }
  let changed = false;
  for (const [id, faces] of found) changed = noteSeenFaces(id, [...faces]) || changed;
  if (changed) void saveEmotionData().catch(() => {});
  return found;
}
