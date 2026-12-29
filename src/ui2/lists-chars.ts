import { characterNameSearch } from '../domain/character/name-search';
import type { CharacterRecord } from '../core/types';
import { showBotAvatars } from './bot-avatars';
import { unifiedSessionIdForCharacter, uuid } from '../core/util/text';
import { characterRefUse, costumeFieldInfo, normalizeCostume, remapCostumeLinks, WARDROBE_FIELDS, COSTUME_FIELDS, UNDERWEAR_FIELDS, costumeKey, costumeRefUse } from '../domain/character/costume';
import { normalizeGender } from '../domain/character/identity';
import { FOLDER_LOOK_FIELDS, type LookFolder } from '../domain/character/folders';
import { parseSessionCostumes } from '../domain/tagging/session-note';
import { getCharRefAssetBytes } from '../services/char-ref-module';
import { deleteCharacter, upsertCharacter } from '../services/characters';
import { characterFolders, saveCharacterFolders } from '../services/folders';
import { peekFolderData } from '../storage/folder-data';
import { rosterStoreMode, setRosterStoreMode, type ConvertResult, type ConvertStep, type RosterStoreMode } from '../services/roster-store';
import { characterDirectory } from '../storage/character-directory';
import type { AssetJob } from './assets';
import { dropWith, giveVoices, goesWith, pickVoices } from './chars-voice';
import { deleteVoiceOnly, editVoiceOnly, isVoiceOnly, personOf, voiceOnlyCard, voiceOnlyRows } from './chars-voiceonly';
import { spriteKept, spritePicture } from './sprite-pictures';
import { personTile } from './person-tile';
import { deleteAsk, type Item, type ListTools, type Provider, type Query } from './lists';
import { actions, addStore } from './store';
import { drawExamples, exampleStatus } from './character-examples';

/**
 * 캐릭터: the two rosters (this bot's chat, and the shared one) as a shell list, and the 이름 and 외형 tabs of the
 * character sheet. A character is saved one at a time with the service the 1.x tab itself uses for single rows
 * (`upsertCharacter`): the route's list form deletes every saved row it is not sent, and it is the frozen UI's
 * form that knew the whole list. A field left out of a save keeps what is stored.
 *
 * A costume is a whole look, not only clothes: every 생김새 and 입는 것 row shows and edits the costume on the card
 * at the top of 외형 (picked in its 옷장). The default costume (the first) is also what the character's own top-level
 * fields hold, so a change to it is written to both; a change to another costume touches only that costume ('[base]'
 * there means "as the default", and an empty field means nothing).
 *
 * The sheet opens on the costume the open chat has the person in (the chat note's `costumes`, what 이 채팅 노트 › 인물
 * and the floating viewer set), not the one last picked in 옷장: a character changes clothes chat by chat.
 */
/** 이 채팅 (the open bot's), 전역 캐릭터, and 다른 채팅 (another bot's, picked from its tiles without opening it). */
type Scope = 'session' | 'global' | 'other';
type Costume = Record<string, unknown> & { name?: string; note?: string; image_hash?: string; ref_use?: string };
const GLOBAL = '__global__';
const FOLDER = 'folder:';
const bridge = globalThis as typeof globalThis & { __OMNI_FLUSH_CHARACTERS__?: () => Promise<void>; __OMNI_REFRESH_CHARACTER_SCOPE__?: (target: string) => Promise<void> };

let target = { session_id: '', character_id: '' };
const rows: Record<Scope, CharacterRecord[]> = { session: [], global: [], other: [] };
const dirs: Record<Scope, LookFolder[]> = { session: [], global: [], other: [] };
const inside: Record<Scope, string> = { session: '', global: '', other: '' };
/** 다른 채팅: the bot picked there (its roster is kept under the one address every chat of a bot's shares). */
interface OtherBot { id: string; name: string; image: string }
let other: OtherBot | null = null;
let bots: OtherBot[] | null = null, botsReading = false;
// Not `more:`: the shell presses the first `more:` tile by itself once a list is scrolled near its end (the
// gallery's 「더」), and a bot under that name was opened by a finger that only meant to scroll.
const BOT = 'other:bot:', BOTS = 'other:bots', NOTHING = 'other:none';
let scopeNow: Scope = 'session';
let editing: { scope: Scope; id: string } = { scope: 'session', id: '' };
/** The costume the sheet is showing (an index into the character's costumes). */
let at = 0;
let changed: () => void = () => {};
let asked = 0;
/** The read of both rosters under way (loadCharacters): a lookup waits on it instead of reading them again. */
let listRead: Promise<void> | null = null;
/**
 * While a character's sheet is open, or one is being opened from the viewer, the tiles of the list behind it read no
 * picture: they were read ahead of the sheet's own (Risu answers one at a time), and the sheet waited on every one.
 * What was read already still shows; the rest are read once the sheet is closed.
 */
let holdTiles = false;
/** Pictures come in together: one redraw for the lot, a moment after the first, not one whole redraw per picture. */
let redrawSoon: ReturnType<typeof setTimeout> | null = null;
const pictureCame = (): void => { if (!redrawSoon) redrawSoon = setTimeout(() => { redrawSoon = null; changed(); }, 50); };

export function onCharacters(redraw: () => void): void { changed = redraw; }
/** The window says whether a character's sheet is up (or on its way): the list's tiles behind it hold their reads. */
export function holdCharacterTiles(on: boolean): void { holdTiles = on; }
/** The character the sheet is editing, and the bot whose chat the list is open on (for the tabs kept in other files). */
export const currentCharacter = (): CharacterRecord | undefined => current();
export const openBot = (): string => botOf(editing.scope);
/** Whether a bot's chat is open (the settings were opened from one): with none, 이 채팅 has no roster. */
export const chatOpen = (): boolean => !!(actions()?.characterTarget?.()?.session_id || target.session_id);
/** Whether 다른 채팅 has a bot picked (its people are on show, not the bots). */
export const otherPicked = (): boolean => !!other;
/** Whether the list is showing the shared roster (전역 캐릭터): what a new character made from the ⋯ menu joins. */
export const listIsGlobal = (): boolean => scopeNow === 'global';
/** The people of the list on show (이 채팅 or 전역), as last read: 파일로 › 내보내기 offers them. */
export const listRecords = (): CharacterRecord[] => [...rows[scopeNow]];
/** A person's tile picture, as the list shows it ('' until it is read): the file sheets show the same faces. */
export const recordPicture = (record: CharacterRecord): string => pictureOf(record);

/**
 * 말로 고치기: the model is told what to change about the character being edited and answers with a plan (what it
 * would change, as a line of text); nothing is written until the plan is applied.
 */
/** A line of the plan, as the log writes it (`머리  + long hair`): what, how (+ added, − taken out, → set) and to what. */
export interface TellLine { what: string; how: '+' | '−' | '→' | ''; to: string; was?: string }
export interface TellPlan { lines: TellLine[]; plan: unknown }
// For a line that sets one value: what it was, from the character as it is now.
const TELL_WAS: Record<string, (record: CharacterRecord) => unknown> = {
  이름: record => record.name, 성: record => record.surname, '성을 뺀 이름': record => record.given_name,
  '성 · 한영 표기': record => (record.surname_variants || []).join(', '), '이름 · 한영 표기': record => (record.given_name_variants || []).join(', '),
  성별: record => record.gender, 나이: record => record.age, 가슴: record => record.breast_size, '활성 코스튬': record => record.active_costume,
};
function tellLine(text: string, record: CharacterRecord): TellLine {
  const cut = /^(.*?)\s{2,}([+−→])\s*(.*)$/.exec(text.trim());
  if (!cut) return { what: '', how: '', to: text.trim() };
  const [, what = '', how = '', to = ''] = cut, was = how === '→' ? String(TELL_WAS[what.trim()]?.(record) ?? '').trim() : '';
  return { what: what.trim(), how: how as TellLine['how'], to, ...(was ? { was } : {}) };
}
export async function planTell(instruction: string, lore: boolean): Promise<TellPlan | null> {
  const record = current();
  if (!record) throw new Error('고칠 캐릭터를 찾지 못했어요');
  if (!instruction.trim()) throw new Error('무엇을 고칠지 적어 주세요');
  const reply = await actions()?.request?.('/v1/characters/command-plan', { scope: scopeId(editing.scope), character_id: botOf(editing.scope), session_id: sessionOf(editing.scope), instruction: instruction.trim(), ids: [editing.id], lore, xnai: lore }, 180000) as { ok?: boolean; error?: { message?: string }; empty?: boolean; plan?: { edits?: Array<{ log?: string }>; deletes?: unknown[]; adds?: unknown[] } } | undefined;
  if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '모델이 답하지 않았어요');
  const edits = reply.plan?.edits || [];
  if (reply.empty || !edits.length) return null;
  // Only this character is changed here: a plan to delete or add someone is the list's business, not this sheet's.
  return { lines: edits.flatMap(row => String(row.log || '').split('\n')).filter(line => line.trim()).map(line => tellLine(line, record)), plan: { edits, deletes: [], adds: [] } };
}
export async function applyTell(plan: unknown): Promise<void> {
  const reply = await actions()?.request?.('/v1/characters/command-apply', { scope: scopeId(editing.scope), character_id: botOf(editing.scope), session_id: sessionOf(editing.scope), plan }, 60000) as { ok?: boolean; error?: { message?: string } } | undefined;
  if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '고치지 못했어요');
  await loadCharacters(true);
}
const scopeId = (scope: Scope): string => (scope === 'global' ? GLOBAL : scope === 'other' ? (other ? unifiedSessionIdForCharacter(other.id) : '') : target.session_id);
/** The chat and bot a character's routes go with: 다른 채팅's bot for its people, else the chat that is open. */
const sessionOf = (scope: Scope): string => (scope === 'other' ? scopeId('other') : target.session_id);
const botOf = (scope: Scope): string => (scope === 'other' ? other?.id || '' : target.character_id);
/**
 * The list on show as the services address it (모델에게 맡기기 works on it): its roster scope, the bot and chat its
 * routes go with, and what it is called. No scope: no chat is open, or 다른 채팅 has no bot picked yet.
 */
export const listPlace = (): { scope: string; characterId: string; sessionId: string; label: string } => ({
  scope: scopeId(scopeNow), characterId: botOf(scopeNow), sessionId: sessionOf(scopeNow),
  label: scopeNow === 'global' ? '전역 캐릭터' : scopeNow === 'other' ? `${other?.name || '다른 봇'}의 캐릭터` : '이 채팅 캐릭터',
});
/** What is typed in an open sheet and not yet saved goes to the roster first: a change made behind it would be written over. */
export async function flushCharacters(): Promise<void> { await bridge.__OMNI_FLUSH_CHARACTERS__?.(); }
/** A roster was changed from outside the list: the 1.x side reads it again, and so does the list. */
export async function rosterChanged(scope: string): Promise<void> { await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(scope).catch(() => {}); await loadCharacters(true); }
/**
 * 목소리만 (chars-voiceonly.ts): the voice cards of a list's place that nobody in the rosters answers to, as rows. They
 * are tiles of the list and open the sheet (이름 · 목소리 alone), and are never in `rows`: nothing here saves them to
 * the roster but 「캐릭터로 만들기」.
 */
const cardScope = (scope: Scope): string => (scope === 'global' ? 'global' : botOf(scope) ? `bot:${botOf(scope)}` : '');
const voiceOnly = (scope: Scope): CharacterRecord[] => (cardScope(scope) ? voiceOnlyRows(cardScope(scope), [...rows[scope], ...(scope === 'global' ? rows.session : rows.global)]) : []);
/** Everyone a tile of the list may be: the roster's people, then the cards with no one. */
const everyone = (scope: Scope): CharacterRecord[] => [...rows[scope], ...voiceOnly(scope)];
const current = (): CharacterRecord | undefined => rows[editing.scope].find(row => String(row.id) === editing.id) ?? (isVoiceOnly(editing.id) ? voiceOnly(editing.scope).find(row => String(row.id) === editing.id) : undefined);
/** Whether the sheet is editing a card with no roster row (its 외형 · 감정 · 참고 tabs are not shown). */
export const voiceOnlyOpen = (): boolean => isVoiceOnly(editing.id) && !!current();
const costumesOf = (record: CharacterRecord): Costume[] => (Array.isArray(record.costumes) && record.costumes.length ? record.costumes as unknown as Costume[] : [{ name: 'default' }]);

/** Each person's costume in the open chat, by id, as its note keeps it. */
let chatWorn: Record<string, string> = {};
async function readChatWorn(): Promise<void> {
  const sid = target.session_id;
  if (!sid) { chatWorn = {}; return; }
  const note = await actions()?.request?.(`/v1/session-author-note?session_id=${encodeURIComponent(sid)}`).catch(() => undefined) as { costumes?: unknown } | undefined;
  if (target.session_id !== sid) return;
  chatWorn = Object.fromEntries(parseSessionCostumes(note?.costumes).map(entry => [entry.id, entry.costume]));
}
/** The costume a person opens in: the one this chat has them in (by name, as the note says it), else the one their card has on. */
function wornAt(row: CharacterRecord, scope: Scope): number {
  const costumes = costumesOf(row), set = scope === 'other' ? '' : chatWorn[String(row.id || row.name)];
  const inChat = set ? costumes.findIndex((look, index) => costumeKey(String(look.name || (index ? `costume${index}` : 'default'))) === costumeKey(set)) : -1;
  return inChat >= 0 ? inChat : Math.max(0, Math.min(costumes.length - 1, Number(row.active_costume) || 0));
}
/**
 * Opens the sheet on that costume, then reads the note again (인물 or the viewer may have changed it since the list was
 * read) and follows it, unless a costume was picked in 옷장 meanwhile.
 */
function openOn(row: CharacterRecord, scope: Scope): void {
  const id = String(row.id), first = at = wornAt(row, scope);
  void readChatWorn().then(() => {
    if (editing.id !== id || at !== first) return;
    const now = wornAt(row, scope);
    if (now !== at) { at = now; changed(); }
  });
}

/** Reads both rosters and their folders: on a visit to the list, and after every change made here. */
export function loadCharacters(force = false): Promise<void> {
  if (!force && Date.now() - asked < 1500) return listRead ?? Promise.resolve();
  asked = Date.now();
  const read: Promise<void> = readLists().finally(() => { if (listRead === read) listRead = null; });
  listRead = read;
  return read;
}
async function readLists(): Promise<void> {
  try {
    target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
    const reply = await actions()?.request?.(`/v1/characters?session_id=${encodeURIComponent(target.session_id)}&character_id=${encodeURIComponent(target.character_id)}`) as { characters?: CharacterRecord[]; global?: CharacterRecord[] } | undefined;
    rows.session = reply?.characters || []; rows.global = reply?.global || [];
    [[dirs.session, dirs.global]] = await Promise.all([Promise.all([target.session_id ? characterFolders(target.session_id, target.character_id) : Promise.resolve([]), characterFolders(GLOBAL)]), readChatWorn()]);
  } catch { /* the list stays as it was */ }
  if (other) await loadOther(other);
  changed();
}
/** 다른 채팅: the picked bot's people and folders, read as 「다른 봇에서 가져오기」 reads them. */
async function loadOther(bot: OtherBot): Promise<void> {
  try {
    const session = unifiedSessionIdForCharacter(bot.id);
    const reply = await actions()?.request?.(`/v1/characters?session_id=${encodeURIComponent(session)}&character_id=${encodeURIComponent(bot.id)}`) as { characters?: CharacterRecord[] } | undefined;
    if (other !== bot) return;
    rows.other = (reply?.characters || []).filter(row => row && row.name);
    dirs.other = await characterFolders(session, bot.id);
  } catch { /* the list stays as it was */ }
}
/** Every bot there is but the one whose chat is open (that one is 이 채팅), each with its picture. */
async function loadBots(): Promise<void> {
  if (botsReading) return;
  botsReading = true;
  try {
    const list = await characterDirectory();
    bots = (list || []).map(row => ({ id: row.chaId || row.id, name: row.name || '이름 없는 봇', image: typeof row.image === 'string' ? row.image : '' })).filter(row => row.id && row.id !== target.character_id);
  } catch { bots = []; }
  botsReading = false;
  changed();
}
/**
 * 저장하는 곳 (the list's ⋯): every bot's people in its own lorebook entry, or in plugin storage (전역 캐릭터 along). A
 * tap only asks (roster-move.ts, through `onRosterMove`): the choice stays as it is until the move is said yes to and done.
 */
let askMove: ((place: RosterStoreMode) => void) | null = null;
export function onRosterMove(ask: (place: RosterStoreMode) => void): void { askMove = ask; }
addStore('rst', {
  get: () => {
    const data = peekFolderData();
    return { place: data ? data.rosterStore ?? 'lorebook' : '' };
  },
  set: async patch => {
    const place: RosterStoreMode = patch.place === 'plugin' ? 'plugin' : 'lorebook';
    if (place !== await rosterStoreMode()) askMove?.(place);
  },
});
/** The move itself, each bot said as it goes (services/roster-store.ts); the list read again after. */
export async function moveRosters(place: RosterStoreMode, step: ConvertStep): Promise<ConvertResult> {
  const result = await setRosterStoreMode(place, step);
  await loadCharacters(true);
  return result;
}

/** A character's picture: the picture of the costume on now, else the reference picture, else the example shot. The listing has those two ready, or a picture is read by its hash. */
const pictures = new Map<string, string>();
const reading = new Set<string>();
function pictureOf(record: CharacterRecord, read = true): string {
  const row = record as CharacterRecord & { ref_preview_url?: string; example_preview_url?: string; ref_hash?: string; example_hash?: string };
  const worn = String(costumesOf(record)[Number(record.active_costume) || 0]?.image_hash || '');
  // No picture of the costume worn: its 기본 expression picture, when 감정 에셋 has one (sprite-pictures.ts).
  if (!worn) { const face = read ? spritePicture(record, Number(record.active_costume) || 0, pictureCame) : spriteKept(record, Number(record.active_costume) || 0); if (face) return face; }
  const hash = worn || String(row.ref_hash || row.example_hash || ''), ready = worn ? '' : row.ref_preview_url || row.example_preview_url || '';
  const key = hash || ready.slice(0, 96);
  if (!key) return '';
  const kept = pictures.get(key);
  if (kept !== undefined) return kept;
  if (ready.startsWith('data:')) {
    try {
      const [head, body] = ready.split(',');
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(body || ''), char => char.charCodeAt(0))], { type: /data:([^;]+)/.exec(head || '')?.[1] || 'image/webp' }));
      pictures.set(key, url);
      return url;
    } catch { /* read by its hash below */ }
  }
  if (!read) return '';
  if (hash && !reading.has(hash)) {
    reading.add(hash);
    void getCharRefAssetBytes(hash).then(bytes => { pictures.set(key, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes])) : ''); }, () => { pictures.set(key, ''); }).finally(() => { reading.delete(hash); pictureCame(); });
  }
  return '';
}

/** A picture kept by its hash (a reference picture, an example shot), as an object URL once it has been read. */
function byHash(hash: string): string {
  if (!hash) return '';
  const kept = pictures.get(hash);
  if (kept !== undefined) return kept;
  if (!reading.has(hash)) {
    reading.add(hash);
    void getCharRefAssetBytes(hash).then(bytes => { pictures.set(hash, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes])) : ''); }, () => { pictures.set(hash, ''); }).finally(() => { reading.delete(hash); pictureCame(); });
  }
  return '';
}
/** The picture a row of the sheet holds: the example shot, the character's 대표 그림 (sent as Vibe or as 정밀 참고), or the picture of the costume being edited. */
export function charPicture(row: string): string {
  const record = current() as (CharacterRecord & { ref_hash?: string; example_hash?: string }) | undefined;
  if (row === '코스튬 그림') { const costumes = record ? costumesOf(record) : []; return byHash(String(costumes[Math.min(at, costumes.length - 1)]?.image_hash || '')); }
  // The card's stand-in when the costume has no picture: its 기본 expression picture, shown only (sprite-pictures.ts).
  // With none for the default costume, the 대표 그림: it is that look (another costume is not, so it shows nothing).
  if (row === '코스튬 기본 표정') {
    const costumes = record ? costumesOf(record) : []; const index = Math.max(0, Math.min(at, costumes.length - 1));
    if (!record || costumes[index]?.image_hash) return '';
    return spritePicture(record, index, pictureCame) || (index === 0 ? byHash(String(record.ref_hash || '')) : '');
  }
  return byHash(String((row === '예시 그림' ? record?.example_hash : row === '대표 그림' ? record?.ref_hash : '') || ''));
}
const base64 = async (file: Blob): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let from = 0; from < bytes.length; from += 0x8000) text += String.fromCharCode(...bytes.subarray(from, from + 0x8000));
  return btoa(text);
};
/** A picture route of one character: who it is and which roster it is in go with every call. */
async function shot(path: string, more: Record<string, unknown> = {}, timeout = 60000): Promise<Record<string, unknown>> {
  const reply = await actions()?.request?.(path, { character_id: editing.id, scope: scopeId(editing.scope), session_id: sessionOf(editing.scope), ...more }, timeout) as (Record<string, unknown> & { ok?: boolean; error?: { message?: string } }) | undefined;
  if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '요청에 실패했어요');
  await loadCharacters(true);
  return reply;
}

export const editingExampleStatus = (): string => exampleStatus(scopeId(editing.scope), editing.id);
function makeExamples(scope: Scope, people: CharacterRecord[], tools: ListTools, ask = false): void {
  const where = { scope: scopeId(scope), session_id: sessionOf(scope) };
  // A batch can outlive the settings window. Use the same redraw as a newly loaded thumbnail.
  drawExamples(where, people, { ...tools, redraw: pictureCame }, ask, (id, hash) => {
    // The route already saved the shot. Update only this tile instead of fetching both rosters after every image.
    if (scopeId(scope) !== where.scope) return;
    const row = rows[scope].find(one => String(one.id) === id);
    if (row) Object.assign(row, { example_hash: hash, example_configured: true, example_preview_url: '' });
  });
}
const GENDER: Record<string, string> = { girl: '여', boy: '남', other: '기타' };
function items(query: Query): Item[] {
  void loadCharacters();
  scopeNow = query.scope === 1 ? 'global' : query.scope === 2 ? 'other' : 'session';
  const words = query.find.trim().toLowerCase();
  // 다른 채팅 before a bot is picked: the bots, as tiles with their pictures; a tap opens that bot's people.
  if (scopeNow === 'other' && !other) {
    if (!bots) { void loadBots(); return [['봇을 찾는 중…', '', '', NOTHING]]; }
    const shown = bots.filter(bot => !words || bot.name.toLowerCase().includes(words));
    showBotAvatars(new Map(shown.map(bot => [BOT + bot.id, bot.image])));
    return shown.length ? shown.map((bot): Item => [bot.name, '채팅', '', BOT + bot.id]) : [[bots.length ? '맞는 봇이 없어요' : '다른 봇이 없어요', '', '', NOTHING]];
  }
  const list = rows[scopeNow], folders = dirs[scopeNow];
  // The way back to the bots is an arrow alone, as every list's ‹ tile: with the bot's picture on it, it read as the bot.
  const back: Item[] = scopeNow === 'other' && other ? [['‹ 채팅 목록', other.name, '', BOTS]] : [];
  const tile = (row: CharacterRecord): Item => {
    const looks = costumesOf(row), count = looks.length, index = wornAt(row, scopeNow);
    const shot = personTile(row, index, row, {
      current: looks[index]?.image_hash || '', base: looks[0]?.image_hash || '',
      pictures, byHash, changed: pictureCame, read: !holdTiles || String(row.id) === editing.id,
    });
    return [row.name, [GENDER[String(row.gender || '')] || '', count > 1 ? `코스튬 ${count}벌` : ''].filter(Boolean).join(' · '), (row as { disabled?: boolean }).disabled ? '!꺼짐' : '', String(row.id), shot, exampleStatus(scopeId(scopeNow), String(row.id))];
  };
  // 목소리만: after the roster's own, outside every folder (a folder is the roster's).
  const cardTile = (row: CharacterRecord): Item => [row.name, ['목소리만', GENDER[String(row.gender || '')] || ''].filter(Boolean).join(' · '), '', String(row.id), ''];
  const cards = voiceOnly(scopeNow);
  if (words) {
    const byName = characterNameSearch(words);
    const matches = (row: CharacterRecord): boolean => byName(row)
      || [row.original, row.appearance, row.attire].join(' ').toLowerCase().includes(words);
    return [...back, ...list.filter(matches).map(tile), ...cards.filter(matches).map(cardTile)];
  }
  const here = inside[scopeNow];
  if (here) { const folder = folders.find(row => row.id === here), members = new Set(folder?.members || []); return [['‹ 전체', folder?.name || '', '', FOLDER], ...list.filter(row => members.has(String(row.id))).map(tile)]; }
  const filed = new Set(folders.flatMap(folder => folder.members));
  return [...back, ...folders.map((folder): Item => [`📁 ${folder.name}`, `${folder.members.filter(id => list.some(row => String(row.id) === id)).length}명${folder.memo ? ' · 메모' : ''}`, '', FOLDER + folder.id]), ...list.filter(row => !filed.has(String(row.id))).map(tile), ...cards.map(cardTile)];
}

/** One character saved: whatever the frozen UI had typed goes first, and its copy of the roster is read again after. */
async function save(scope: Scope, raw: Record<string, unknown>, options?: { replaceAliases?: boolean; duplicate?: boolean }): Promise<void> {
  await bridge.__OMNI_FLUSH_CHARACTERS__?.();
  await upsertCharacter(scopeId(scope), raw, options);
  await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(scopeId(scope)).catch(() => { /* the 1.x tab reads the roster when it is next opened */ });
  await loadCharacters(true);
}
const VOICE_HOW: Record<string, 'set' | 'clear'> = { 자동: 'set', 비우기: 'clear' };
/** The voice cards and faces that go with these people (chars-voice goesWith): the rest of their roster and the shared one are who is left. */
function theirs(scope: Scope, ids: readonly string[]): ReturnType<typeof goesWith> {
  const gone = rows[scope].filter(row => ids.includes(String(row.id)));
  const left = [...rows[scope], ...(scope === 'global' ? rows.session : rows.global)].filter(row => !gone.includes(row));
  return goesWith(gone, left, botOf(scope));
}
/** What a delete says it takes along, for the question asked first: '' when it is the people alone. */
function alongWith(scope: Scope, ids: readonly string[]): string {
  const { cards, faces } = theirs(scope, ids);
  const said = [cards.length ? '목소리 카드' : '', faces ? `옴니가 그린 표정 ${faces}장` : ''].filter(Boolean).join(' · ');
  return said ? ` (${said}도 같이 지워요)` : '';
}
async function remove(scope: Scope, all: string[]): Promise<void> {
  // 목소리만: the card is all there is of them.
  const ids = all.filter(id => !isVoiceOnly(id));
  await deleteVoiceOnly(all.filter(isVoiceOnly));
  if (!ids.length) { await loadCharacters(true); return; }
  const along = theirs(scope, ids);
  await bridge.__OMNI_FLUSH_CHARACTERS__?.();
  for (const id of ids) await deleteCharacter(scopeId(scope), id);
  // Their voice card and the faces Omni drew of them go too: 목소리 and 표정 are tabs of the character now, not lists of their own.
  await dropWith(along, scope === 'other' ? '' : botOf(scope)).catch(() => { /* the people are gone; a card left is found again by name */ });
  await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(scopeId(scope)).catch(() => {});
  await loadCharacters(true);
}
/**
 * 캐릭터로 만들기: the card's person joins the roster of the list the card is shown in, with its names and no looks yet.
 * The card stays and is theirs from then on (found by name). Resolves with the new person's id.
 */
async function makePerson(scope: Scope, id: string): Promise<string> {
  const card = voiceOnlyCard(id);
  if (!card) throw new Error('목소리 카드를 찾지 못했어요');
  if (!scopeId(scope)) throw new Error('봇과의 채팅을 연 뒤에 만들 수 있어요');
  const made = `new_${uuid()}`;
  await save(scope, { id: made, ...personOf(card) });
  return made;
}
/**
 * A person of the open chat picked somewhere else (이 채팅 노트 › 인물): the 캐릭터 sheet opened next edits them, in the
 * roster they are in (this chat's, or the shared one). False when they are not in it any more.
 */
export async function editPerson(id: string, global: boolean): Promise<boolean> {
  const scope: Scope = global ? 'global' : 'session';
  if (!rows[scope].some(row => String(row.id) === id)) await loadCharacters(true);
  const row = rows[scope].find(one => String(one.id) === id);
  if (!row) return false;
  scopeNow = scope; editing = { scope, id };
  openOn(row, scope);
  return true;
}
/** That person taken out of their roster (a shared one leaves every chat). */
export async function removePerson(id: string, global: boolean): Promise<void> { await remove(global ? 'global' : 'session', [id]); }
/** A move, never a copy: the whole saved row goes over (its pictures and its place in shots with it), then leaves where it was. */
async function move(id: string, from: Scope, to: Scope): Promise<void> { await moveAll([id], from, to); }
/** Several at once (tiles dragged onto a tab): the lists are read again once, after the last of them. Resolves with how many went. */
async function moveAll(ids: readonly string[], from: Scope, to: Scope): Promise<number> {
  const going = rows[from].filter(one => ids.includes(String(one.id)));
  if (!going.length || from === to) return 0;
  if (!scopeId(to)) throw new Error('봇과의 채팅을 연 뒤에 옮길 수 있어요');
  await bridge.__OMNI_FLUSH_CHARACTERS__?.();
  for (const row of going) { await upsertCharacter(scopeId(to), row); await deleteCharacter(scopeId(from), String(row.id)); }
  for (const scope of [from, to]) await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(scopeId(scope)).catch(() => {});
  await loadCharacters(true);
  return going.length;
}

/**
 * 캐릭터 › 폴더 › 수정: the folder's name, its memo (what the character model files a new person by; a folder with
 * none is never shown to it), where its people are kept, and the looks every member is drawn with (폴더 공통 태그,
 * joined to a member only as a shot is built). Each change is saved at once.
 */
let folderAt: { scope: Scope; id: string } = { scope: 'session', id: '' };
const folderNow = (): LookFolder | undefined => dirs[folderAt.scope].find(row => row.id === folderAt.id);
/** The folder sheet is opened for a folder tile of the list on show (its id after `folder:`). */
export function openFolder(arg: string): void { folderAt = { scope: scopeNow, id: arg.startsWith(FOLDER) ? arg.slice(FOLDER.length) : arg }; }
export const folderTitle = (): string => `📁 ${folderNow()?.name || '폴더'}`;
async function saveFolders(scope: Scope, list: LookFolder[]): Promise<void> {
  dirs[scope] = await saveCharacterFolders(scopeId(scope), botOf(scope), list);
  changed();
}
addStore('cfd', {
  get: () => {
    const folder = folderNow();
    if (!folder) return undefined;
    return { name: folder.name, memo: folder.memo || '', store: folder.store || '', ...Object.fromEntries(FOLDER_LOOK_FIELDS.map(key => [key, String(folder[key] || '')])) };
  },
  set: async patch => {
    const folder = folderNow(), scope = folderAt.scope;
    if (!folder) return;
    const next: LookFolder = { ...folder };
    if (typeof patch.name === 'string') { if (!patch.name.trim()) throw new Error('폴더 이름은 비울 수 없어요'); next.name = patch.name.trim().slice(0, 80); }
    if (typeof patch.memo === 'string') next.memo = patch.memo.trim();
    if (typeof patch.store === 'string') { if (patch.store === 'plugin') next.store = 'plugin'; else delete next.store; }
    for (const key of FOLDER_LOOK_FIELDS) if (typeof patch[key] === 'string') next[key] = String(patch[key]).trim();
    await saveFolders(scope, dirs[scope].map(row => (row.id === folder.id ? next : row)));
  },
});
/** The folders go; who was in them comes out (nobody is removed). */
async function dropFolders(scope: Scope, gone: readonly string[]): Promise<void> {
  if (gone.includes(inside[scope])) inside[scope] = '';
  await saveFolders(scope, dirs[scope].filter(row => !gone.includes(row.id)));
}
/** A folder's buttons under the list (it is picked with one tap and opened with a second). */
function folderAct(id: string, what: string, tools: ListTools): boolean {
  const scope = scopeNow, folder = dirs[scope].find(row => row.id === id);
  if (!folder) return false;
  const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 160));
  if (what === '들어가기') { inside[scope] = id; tools.redraw(); return true; }
  // A copy keeps the memo and the shared looks, and no one: a character sits in one folder at most.
  if (what === '복제') {
    const copy: LookFolder = { ...structuredClone(folder), id: `folder_${Date.now().toString(36)}`, name: `${folder.name} 복사`.slice(0, 80), members: [] };
    void saveFolders(scope, [...dirs[scope], copy]).then(() => { tools.toast('폴더를 복제했어요 · 사람은 옮기지 않았어요'); tools.redraw(); }, fail);
    return true;
  }
  if (what === '삭제') {
    tools.confirm(`「${folder.name}」 폴더 지우기 (안의 캐릭터는 지우지 않고 밖으로 나와요)`, async () => { await saveFolders(scope, dirs[scope].filter(row => row.id !== id)); tools.toast('폴더를 지웠어요'); tools.redraw(); });
    return true;
  }
  return false;
}

const LOCKS = ['attire_locked', 'bottoms_locked', 'accessories_locked'] as const;
const split = (text: string): string[] => text.split(/[,/\n]/).map(word => word.trim()).filter(Boolean);

addStore('chr', {
  get: () => {
    const record = current();
    if (!record) return undefined;
    const costumes = costumesOf(record), index = Math.min(at, costumes.length - 1), look = costumes[index]!;
    const ref = costumeRefUse(look.ref_use);
    return {
      name: record.name || '', gender: String(record.gender || ''), scope: editing.scope, aliases: (record.aliases || []).join(', '), original: String(look.work_tag||'').replaceAll('_',' ') || record.original || '',
      // 성 · 이름 and their 한·영 표기 (1.x's 기본 · 한·영 표기 table): what a reply may call them by, and what an asset search starts with.
      surname: record.surname || '', given_name: record.given_name || '',
      // The store keeps 성 itself among its spellings (Han, 한): the box shows only the other spellings.
      surname_variants: (record.surname_variants || []).filter(word => word !== record.surname).join(', '),
      given_name_variants: (record.given_name_variants || []).filter(word => word !== record.given_name).join(', '),
      // The default costume's name is shown as its placeholder (기본) rather than the id 'default'.
      costume: String(index), costumeName: index === 0 && look.name === 'default' ? '' : String(look.name || ''), note: String(look.note || ''),
      // `own` is what '' means now (this costume's picture first).
      costumeRef: ref === 'own' ? '' : ref,
      // 성별 of the costume being edited: the default costume's is the character's own.
      costumeGender: String(look.gender || (index === 0 ? record.gender || '' : '')),
      refUse: characterRefUse(record.ref_use), refStrength: record.ref_strength ? String(record.ref_strength) : '',
      refFidelity: (record as { ref_fidelity?: number }).ref_fidelity ? String((record as { ref_fidelity?: number }).ref_fidelity) : '',
      ...Object.fromEntries(UNDERWEAR_FIELDS.map(key => [key, String(look[key] ?? record[key] ?? '')])),
      ...Object.fromEntries(LOCKS.map(key => [key, record[key] !== false])),
      // The default costume's looks are the character's own fields; a costume made before a field existed has no key for it.
      // Shown as stored: past the default '[base]' is 「기본과 같게」 and an empty field is nothing (the reader's rule;
      // hiding '[base]' as an empty field left no way to say nothing).
      ...Object.fromEntries(COSTUME_FIELDS.map(key => [key, String(look[key] ?? (index === 0 ? (record as unknown as Record<string, unknown>)[key] ?? '' : ''))])),
    };
  },
  set: async patch => {
    const record = current();
    if (!record) return;
    // 목소리만: its name and other names are the card's; nothing else of this sheet is theirs to set.
    if (isVoiceOnly(editing.id)) {
      const scope = editing.scope, people = [...rows[scope], ...(scope === 'global' ? rows.session : rows.global)];
      if (typeof patch.name === 'string') await editVoiceOnly(editing.id, { name: patch.name }, people);
      else if (typeof patch.aliases === 'string') await editVoiceOnly(editing.id, { aliases: split(patch.aliases) }, people);
      changed();
      return;
    }
    const base = { id: record.id, name: record.name };
    if (typeof patch.scope === 'string') { const to: Scope = patch.scope === 'global' ? 'global' : 'session'; await move(editing.id, editing.scope, to); editing = { scope: to, id: editing.id }; return; }
    if (typeof patch.name === 'string') { if (!patch.name.trim()) throw new Error('이름은 비울 수 없어요'); await save(editing.scope, { ...base, name: patch.name.trim() }); return; }
    if (typeof patch.gender === 'string') { await save(editing.scope, { ...base, gender: ['girl', 'boy', 'other'].includes(patch.gender) ? patch.gender : '' }); return; }
    if (typeof patch.aliases === 'string') {
      await save(editing.scope, { ...base, aliases: split(patch.aliases) }, { replaceAliases: true });
      return;
    }
    for (const key of ['surname', 'given_name'] as const) if (typeof patch[key] === 'string') { await save(editing.scope, { ...base, [key]: patch[key].trim() }); return; }
    for (const key of ['surname_variants', 'given_name_variants'] as const) if (typeof patch[key] === 'string') { await save(editing.scope, { ...base, [key]: split(patch[key]) }); return; }
    if (typeof patch.original === 'string') {
      const outfits=costumesOf(record).map(c=>({...c}));
      if(outfits[at]?.work_tag){
        outfits[at]!.work_tag=patch.original.trim().replace(/\s+/g,'_');
        await save(editing.scope,{...base,costumes:outfits});
      }else await save(editing.scope, { ...base, original: patch.original });
      return;
    }
    for (const key of LOCKS) if (typeof patch[key] === 'boolean') { await save(editing.scope, { ...base, [key]: patch[key] }); return; }
    // 이 캐릭터만: drawn after their picture as 정밀 참고, Vibe, never, or as the settings say, and a Strength and a
    // Fidelity of their own (blank: the settings').
    if (typeof patch.refUse === 'string') { await save(editing.scope, { ...base, ref_use: characterRefUse(patch.refUse) }); return; }
    if (typeof patch.refFidelity === 'string') {
      const text = patch.refFidelity.trim(), fidelity = Number(text);
      if (text && !(fidelity >= 0.01 && fidelity <= 1)) throw new Error('0.01에서 1 사이 숫자를 적어 주세요');
      await save(editing.scope, { ...base, ref_fidelity: text ? fidelity : '' });
      return;
    }
    if (typeof patch.refStrength === 'string') {
      const text = patch.refStrength.trim(), strength = Number(text);
      if (text && !(strength >= 0.01 && strength <= 5)) throw new Error('0.01에서 5 사이 숫자를 적어 주세요');
      await save(editing.scope, { ...base, ref_strength: text ? strength : '' });
      return;
    }
    const costumes = costumesOf(record).map(costume => ({ ...costume })), index = Math.min(at, costumes.length - 1);
    // Picking a costume is remembered with the character, as 1.x remembers it.
    if (typeof patch.costume === 'string') { at = Math.max(0, Math.min(costumes.length - 1, Number(patch.costume) || 0)); await save(editing.scope, { ...base, active_costume: at }); return; }
    const more: Record<string, unknown> = {};
    if (typeof patch.costumeName === 'string') {
      const updated = normalizeCostume({ name: patch.costumeName.trim() }, index)!;
      if (costumes.some((c, i) => i !== index && costumeKey(c.name) === costumeKey(updated.name))) throw new Error('이미 있는 코스튬 이름이에요');
      const renamed = costumes.map((c, i) => i === index ? { ...c, name: updated.name } : c);
      await save(editing.scope, { ...base, costumes: remapCostumeLinks(costumes, renamed, costumes.map((_, i) => i)), active_costume: index });
      return;
    }
    if (typeof patch.note === 'string') costumes[index]!.note = patch.note.trim().slice(0, 200);
    if (typeof patch.costumeRef === 'string') costumes[index]!.ref_use = costumeRefUse(patch.costumeRef);
    if (typeof patch.costumeGender === 'string') {
      const gender = ['girl', 'boy', 'other'].includes(patch.costumeGender) ? patch.costumeGender : '';
      // The default costume's gender is the character's: kept there, never on the costume.
      // (An empty one is sent, not left out: a save that leaves it out keeps what the costume had.)
      if (index === 0) { costumes[0]!.gender = ''; await save(editing.scope, { ...base, gender, costumes, active_costume: index }); return; }
      costumes[index]!.gender = gender;
    }
    for (const key of [...COSTUME_FIELDS, ...UNDERWEAR_FIELDS]) {
      if (!(key in patch)) continue;
      // Saved as typed: an emptied field is nothing, in any costume ('[base]' is written by the reader to follow the default).
      const text = String(patch[key] ?? '').trim();
      // Age is a number when it is one; a costume past the default may say '[base]'.
      const value = key === 'age' ? (text === '' ? '' : Number.isFinite(Number(text)) ? Number(text) : text) : text;
      costumes[index]![key] = value;
      if (index === 0) more[key] = value;
    }
    await save(editing.scope, { ...base, ...more, costumes, active_costume: index });
  },
});

export function costumeSource(key: string, value: unknown) {
  if (!key?.startsWith('chr:') || typeof value !== 'string' || !value.includes('[')) return;
  const field = WARDROBE_FIELDS.find(k => k === key.slice(4)), record = current();
  if (!record || !field) return;
  const rows = costumesOf(record);
  const info = costumeFieldInfo(rows, Math.min(at, rows.length - 1), field, value);
  if (!info.sources.length) return;
  const label = info.sources.map(i => i === 0 ? '[base]' : '[' + i + ']').join(' ');
  const names = info.sources.map(i => i === 0 ? '기본' : rows[i]?.name || '[' + i + ']').join(' · ');
  return { ...info, label, names };
}

/** The costumes of the character being edited for the 옷장: index, name (the default's id shown as 기본), when it is worn. */
export function costumeOptions(): [string, string, string][] {
  const record = current();
  const name = (costume: Costume, index: number): string => (index === 0 && (!costume.name || costume.name === 'default') ? '기본' : String(costume.name || `코스튬 ${index}`));
  return record ? costumesOf(record).map((costume, index): [string, string, string] => [String(index), name(costume, index), String(costume.note || '')]) : [['0', '기본', '']];
}
/** A costume's own picture (the 옷장's tiles), by its place in the list. */
export function costumePicture(index: number, others: readonly string[] = []): string {
  const record = current();
  if (!record) return '';
  const hash = String(costumesOf(record)[index]?.image_hash || '');
  return hash ? byHash(hash) : spritePicture(record, index, pictureCame, others);
}
/** Whether the costume on the sheet is the default one, and whether they are a boy in it (가슴 or 성기 in the row). */
export function costumeState(): { index: number; male: boolean } {
  const record = current();
  if (!record) return { index: 0, male: false };
  const costumes = costumesOf(record), index = Math.min(at, costumes.length - 1);
  return { index, male: String(costumes[index]?.gender || record.gender || '') === 'boy' };
}

/**
 * 생김새 › 그림에서 읽기 · 에셋에서 읽기: what a picture shows is written into the costume being edited of the
 * character whose sheet is open. Only what the picture said: a field it left empty keeps what is written.
 */
async function readLooks(record: CharacterRecord, file: File, note: string): Promise<{ looks: Record<string, string>; gender: string }> {
  const read = await actions()?.request?.('/v1/characters/analyze-asset', { image_b64: await base64(file), name: record.name, aliases: record.aliases || [], asset_name: file.name, session_id: sessionOf(editing.scope), character_id: botOf(editing.scope), ...(note ? { instruction: note } : {}) }, 180000) as (Record<string, unknown> & { ok?: boolean; error?: { message?: string } }) | undefined;
  if (!read || read.ok === false) throw new Error(read?.error?.message || '그림을 읽지 못했어요');
  const looks = Object.fromEntries(COSTUME_FIELDS.map(key => [key, String(read[key] ?? '').trim()]).filter(([, value]) => value));
  if (!Object.keys(looks).length) throw new Error(`「${file.name}」에서 읽은 외형이 없어요`);
  return { looks, gender: String(read.gender || '') };
}
/**
 * 그림에서 읽기 · 에셋에서 읽기 · a picture pasted on the costume card: its looks go into the costume being edited, and
 * a costume with no picture of its own takes this one (it is what 닮게 그리기 sends while the costume is worn). A
 * costume that has a picture keeps it: one drawn or picked on purpose is not replaced by a picture read for its words.
 */
export function workEditor(){
  const record=current(),scope=editing.scope,index=at;
  if(!record)return;
  return {
    name:record.name,scope:scopeId(scope),
    async apply(original:string,fields:Record<string,string>){
      const latest=current();
      if(!latest||latest.id!==record.id||editing.scope!==scope||at!==index)throw Error('편집 중인 캐릭터나 코스튬이 바뀌었어요.');
      const costumes=costumesOf(latest).map(c=>({...c}));
      if(!costumes[index])throw Error('코스튬을 다시 열어 주세요.');
      const looks=Object.fromEntries([...COSTUME_FIELDS,...UNDERWEAR_FIELDS].filter(k=>fields[k]).map(k=>[k,fields[k]]));
      Object.assign(costumes[index],looks);
      if(fields.example_hash)costumes[index].image_hash=fields.example_hash;
      if(index||costumes[index].work_tag)costumes[index].work_tag=original.replaceAll(' ','_');
      await save(scope,{id:latest.id,name:latest.name,...(!costumes[index].work_tag?{original}:{}),costumes,active_costume:index,
        ...(index===0?looks:{}),...(!latest.gender&&fields.gender?{gender:fields.gender}:{})});
    },
  };
}
export async function looksFromPicture(file: File, note = ''): Promise<string> {
  const record = current();
  if (!record) throw new Error('캐릭터 시트를 연 뒤에 쓸 수 있어요');
  const scope = editing.scope;
  const { looks, gender } = await readLooks(record, file, note);
  const costumes = costumesOf(record).map(costume => ({ ...costume })), index = Math.min(at, costumes.length - 1);
  const hadPicture = !!String(costumes[index]?.image_hash || '');
  Object.assign(costumes[index]!, looks);
  await save(scope, { id: record.id, name: record.name, ...(index === 0 ? looks : {}), ...(!record.gender && gender ? { gender } : {}), costumes, active_costume: index });
  const read = `그림에서 ${Object.keys(looks).length}칸을 읽어 넣었어요`;
  if (hadPicture) return `${read} · 코스튬 그림은 있던 것 그대로예요`;
  await shot('/v1/characters/costume-image', { costume: index, image_b64: await base64(file) });
  return `${read} · 이 그림을 코스튬 그림으로도 넣었어요`;
}
/** The costume card's ✎ › 내 파일 · 에셋 · a picture pasted with nothing to read: the picture only, as this costume's own. */
export async function costumePictureFrom(file: Blob): Promise<string> {
  if (!current()) throw new Error('캐릭터 시트를 연 뒤에 쓸 수 있어요');
  const index = Math.min(at, costumesOf(current()!).length - 1);
  await shot('/v1/characters/costume-image', { costume: index, image_b64: await base64(file) });
  return '코스튬 그림으로 넣었어요';
}
/** The costume card's ✎ › 에셋: the asset tapped becomes the picture of the costume being edited (nothing is read). */
export const COSTUME_PICTURE_ASSETS: AssetJob = {
  hint: '적용하면 닮게 그리기에 쓸 코스튬 그림으로 저장해요',
  pick: (_asset, blob) => costumePictureFrom(blob),
  search: () => CHAR_ASSETS.search?.() || '',
  // Back to the character's sheet: it was open to be edited, and closing it too made the reader open it again.
  back: true,
};
/**
 * 에셋에서 고르기 › 코스튬으로 추가: each picture becomes a costume of its own, named after the picture, its looks read
 * from it and the picture kept as that costume's (what 닮게 그리기 sends while it is worn). A field the picture says
 * nothing of stays as the default ('[base]'), as with 코스튬 추가.
 */
export async function costumesFromPictures(files: File[], note: string, progress: (text: string) => void): Promise<string> {
  const scope = editing.scope, id = editing.id;
  for (const [n, file] of files.entries()) {
    progress(`${n + 1} / ${files.length} · 「${file.name}」에서 외형을 읽는 중…`);
    const before = rows[scope].find(row => String(row.id) === id);
    if (!before) throw new Error('캐릭터 시트를 연 뒤에 쓸 수 있어요');
    const { looks, gender } = await readLooks(before, file, note);
    // Read again after the wait: a costume added meanwhile (the one before this) is kept.
    const record = rows[scope].find(row => String(row.id) === id) || before;
    const costumes = costumesOf(record).map(costume => ({ ...costume }));
    const name = file.name.replace(/\.(png|jpe?g|webp|gif|avif)$/i, '').trim() || `costume${costumes.length}`;
    const sex = normalizeGender(gender);
    costumes.push({ name, ...Object.fromEntries(COSTUME_FIELDS.map(key => [key, '[base]'])), ...looks, ...(sex && sex !== normalizeGender(record.gender) ? { gender: sex } : {}) });
    const index = costumes.length - 1;
    await save(scope, { id: record.id, name: record.name, costumes, active_costume: index });
    editing = { scope, id };
    at = index;
    progress(`${n + 1} / ${files.length} · 「${name}」 그림을 코스튬 그림으로 넣는 중…`);
    await shot('/v1/characters/costume-image', { costume: index, image_b64: await base64(file) });
  }
  return `코스튬 ${files.length}벌을 더했어요`;
}
/** Each word once, whatever its case (the asset search reads them all lower case): Jinwoo and JINWOO are one. */
export function onceEach(words: readonly unknown[]): string[] {
  const seen = new Set<string>();
  return words.map(word => String(word || '').trim()).filter(word => word && !seen.has(word.toLowerCase()) && !!seen.add(word.toLowerCase()));
}
/** Every name the open character goes by, comma-separated: an asset search starts with it. 이름, 성을 뺀 이름, the
 *  English ones (이름's 한·영 표기, and 성 + 이름 in letters: Han Jinwoo), then 별칭. */
export function characterSearch(): string {
  const record = current();
  if (!record) return '';
  const letters = (word: string): boolean => /^[A-Za-z][A-Za-z' -]*$/.test(word.trim());
  const given = record.given_name_variants || [];
  const english = (record.surname_variants || []).filter(letters).flatMap(surname => given.filter(letters).map(name => `${surname.trim()} ${name.trim()}`));
  return onceEach([record.name, record.given_name, ...given, ...english, ...(record.aliases || [])]).join(', ');
}
/** 캐릭터 시트 › 에셋에서 읽기: the asset tapped is read as the picture above, or several become costumes. */
export const CHAR_ASSETS: AssetJob = {
  hint: '만들기를 누르면 글 모델이 한 번 외형을 읽어요',
  pick: (asset, blob, note) => looksFromPicture(new File([blob], asset.name, { type: blob.type || 'image/png' }), note),
  // As 1.x's dialog: the search starts with every name the character goes by, so their pictures come first.
  search: () => characterSearch(),
  many: (picked, note, progress) => costumesFromPictures(picked.map(({ asset, blob }) => new File([blob], asset.name, { type: blob.type || 'image/png' })), note, progress),
  // Read, or made costumes of: the sheet it was opened from shows what came of it (the last costume added is the one on show).
  back: true,
};

/** A person of the roster by a name they go by (this chat's before the shared ones): a button outside the window opens their sheet. */
export async function findCharacter(name: string, personId = ''): Promise<{ global: boolean; id: string } | null> {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  const matches = characterNameSearch(wanted, true);
  const look = (): { global: boolean; id: string } | null => {
    for (const scope of ['session', 'global'] as Scope[]) {
      const candidates = !personId && scope === 'global' ? rows[scope].filter(one => !one.disabled) : rows[scope];
      const row = personId ? candidates.find(one => String(one.id) === personId)
        : candidates.find(one => one.name.trim().toLowerCase() === wanted)
          ?? candidates.find(one => [one.given_name, ...(one.aliases || [])].some(alias => alias?.trim().toLowerCase() === wanted))
          ?? candidates.find(matches);
      if (row) return { global: scope === 'global', id: String(row.id) };
    }
    return null;
  };
  // The read the visit to the list began, or one just done: looked through, not read again (the viewer's 수정 read both
  // rosters twice over). Read afresh when it is older, or does not have them (added since that read began).
  if (listRead) await listRead;
  else if (Date.now() - asked >= 1500) { await loadCharacters(true); return look(); }
  const hit = look();
  if (hit) return hit;
  await loadCharacters(true);
  return look();
}

export const CHAR_LIST: Provider = {
  items,
  pick(id) {
    // 다른 채팅: a bot's tile opens its people; 「‹ 채팅 목록」 goes back to the bots.
    if (id === NOTHING) return true;
    if (id === BOTS) { other = null; rows.other = []; dirs.other = []; inside.other = ''; return true; }
    if (id.startsWith(BOT)) {
      const bot = bots?.find(row => row.id === id.slice(BOT.length));
      if (!bot) return false;
      other = bot; rows.other = []; dirs.other = []; inside.other = '';
      void loadOther(bot).then(changed);
      return true;
    }
    if (!id.startsWith(FOLDER)) return false;
    inside[scopeNow] = id.slice(FOLDER.length);
    return true;
  },
  open(id) {
    const row = rows[scopeNow].find(one => String(one.id) === id);
    if (row) { editing = { scope: scopeNow, id }; openOn(row, scopeNow); return; }
    // 목소리만: the sheet opens on the card (never the new character made below for an id nobody has).
    if (isVoiceOnly(id)) { editing = { scope: scopeNow, id }; at = 0; return; }
    // 새 캐릭터: saved at once under a name nobody has, as the 1.x button does, and edited in place.
    const taken = new Set(rows[scopeNow].map(one => one.name));
    let name = 'New Character';
    for (let n = 2; taken.has(name); n++) name = `New Character ${n}`;
    editing = { scope: scopeNow, id: `new_${uuid()}` };
    at = 0;
    void save(scopeNow, { id: editing.id, name, aliases: [], appearance: '', attire: '', bottoms: '', accessories: '' }).catch(() => { /* the sheet stays empty; the list shows what is saved */ });
  },
  act(name, tools: ListTools) {
    if (name === '고른 것 · 참고컷 생성') {
      const byId = new Map(rows[scopeNow].map(row => [String(row.id), row]));
      const selected = [...new Set(tools.chosen())].map(id => byId.get(id)).filter((row): row is CharacterRecord => !!row);
      makeExamples(scopeNow, selected, tools, true);
      return true;
    }
    const box = /^folder:(.+) · (들어가기|복제|삭제)$/.exec(name);
    if (box) return folderAct(box[1]!, box[2]!, tools);
    // The bar under the list: what the sheet's foot does, for the character picked (it is the one edited from here on).
    const one = /^(.+) · (참고컷 생성|복제|삭제|캐릭터로 만들기)$/.exec(name);
    // 목소리만: a card can be made a character or deleted; the rest is a roster person's.
    if (one && isVoiceOnly(one[1]!)) {
      const scope = scopeNow, id = one[1]!, card = voiceOnlyCard(id);
      if (!card) return true;
      if (one[2] === '삭제') tools.confirm(`「${card.name}」 목소리 카드 지우기`, async () => { await remove(scope, [id]); tools.toast('지웠어요'); tools.redraw(); });
      else if (one[2] === '캐릭터로 만들기') void makePerson(scope, id).then(() => { tools.toast(`「${card.name}」를 캐릭터로 만들었어요 · 수정 › 외형에서 외형을 적어 주세요`); tools.redraw(); }, error => tools.toast(String((error as Error)?.message || error).slice(0, 160)));
      else tools.toast('목소리만 있는 카드예요 · 「캐릭터로 만들기」 뒤에 쓸 수 있어요');
      return true;
    }
    const row = one && rows[scopeNow].find(record => String(record.id) === one[1]);
    if (one && row) {
      editing = { scope: scopeNow, id: one[1]! };
      openOn(row, scopeNow);
      return CHAR_LIST.sheetAct!(one[2]!, tools);
    }
    const ids = tools.chosen();
    // The bar's 목소리 line (while TTS is on): for the one picked, or for everyone ticked in 선택 모드.
    const voice = /^(.+) · (자동|비우기)$/.exec(name);
    if (voice) {
      const who = everyone(scopeNow).filter(row => (voice[1] === '고른 것' ? ids.includes(String(row.id)) : String(row.id) === voice[1]));
      if (!who.length) { tools.toast('캐릭터를 먼저 골라 주세요'); return true; }
      const how = VOICE_HOW[voice[2]!]!;
      if (how !== 'clear') tools.toast(who.length > 1 ? `${who.length}명에게 어울리는 목소리를 고르는 중…` : `「${who[0]!.name}」에게 어울리는 목소리를 고르는 중…`);
      void pickVoices(who, botOf(scopeNow), how).then(said => { tools.toast(said.slice(0, 200)); tools.redraw(); }, error => tools.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    // 고른 캐릭터에 목소리 붙이기 (the list's ⋯): the ones picked with 「선택 모드」 each get a voice card and a fitting voice.
    if (name === '고른 캐릭터에 목소리 붙이기') {
      const picked = everyone(scopeNow).filter(row => ids.includes(String(row.id)));
      if (!picked.length) { tools.toast('「선택 모드」로 캐릭터를 먼저 골라 주세요'); return true; }
      tools.close(); tools.toast(`${picked.length}명에게 어울리는 목소리를 고르는 중…`);
      void giveVoices(picked, botOf(scopeNow)).then(said => { tools.toast(said.slice(0, 200)); tools.redraw(); }, error => tools.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    if (name === '고른 것 삭제') {
      // The people ticked go; a folder ticked goes and its people come out (as the folder's own 삭제).
      const gone = tools.ticked(), boxes = tools.tickedFolders();
      if (!gone.length && !boxes.length) { tools.toast('고른 캐릭터가 없어요'); return true; }
      const scope = scopeNow;
      tools.confirm(`${deleteAsk('캐릭터', gone.length, boxes.length, '명')}${gone.length ? alongWith(scope, gone) : ''}`, async () => {
        if (gone.length) await remove(scope, gone);
        if (boxes.length) await dropFolders(scope, boxes);
        tools.clear(); tools.toast('지웠어요'); tools.redraw();
      });
      return true;
    }
    return false;
  },
  sheetAct(name, tools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 160));
    const record = current();
    if (!record) return false;
    const done = (said: string) => (): void => { tools.toast(said); tools.redraw(); };
    // 목소리만: the sheet's two buttons. Made a character, the same sheet goes on with them (every tab now).
    if (isVoiceOnly(editing.id)) {
      const scope = editing.scope, id = editing.id;
      if (name === '캐릭터로 만들기') { void makePerson(scope, id).then(made => { editing = { scope, id: made }; at = 0; done('캐릭터로 만들었어요 · 외형 탭에서 외형을 적어 주세요')(); }, fail); return true; }
      if (name === '삭제') { tools.confirm(`「${record.name}」 목소리 카드 지우기`, async () => { await remove(scope, [id]); tools.close(); tools.toast('지웠어요'); tools.redraw(); }); return true; }
      return false;
    }
    if (name === '복제') {
      // A copy has its own id and none of the pictures: those are kept by the original's id.
      const { ref_hash: _ref, example_hash: _example, cast_id: _cast, ...rest } = structuredClone(record) as CharacterRecord & Record<string, unknown>;
      void _ref; void _example; void _cast;
      void save(editing.scope, { ...rest, id: `new_${uuid()}` }, { duplicate: true }).then(() => { tools.close(); done('복제했어요')(); }, fail);
      return true;
    }
    if (name === '참고컷 생성' || name === '새로 그리기') {
      makeExamples(editing.scope, [record], tools);
      return true;
    }
    if (name === '전역으로 보내기') {
      if (editing.scope === 'global') { tools.toast('이미 전역 캐릭터예요 · 쓰는 곳에서 이 채팅으로 바꿀 수 있어요'); return true; }
      void move(editing.id, editing.scope, 'global').then(() => { editing = { scope: 'global', id: editing.id }; done('전역 캐릭터로 보냈어요')(); }, fail);
      return true;
    }
    if (name === '삭제') {
      const scope = editing.scope, id = editing.id;
      tools.confirm(`「${record.name}」 지우기${alongWith(scope, [id])}`, async () => { await remove(scope, [id]); tools.close(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    // 참고: the example shot (the list's tile) and the character's 대표 그림 (sent as Vibe or as 정밀 참고).
    // 생김새's three buttons: what a picture shows, and what the model writes for this character.
    if (name === '그림에서 읽기') {
      void tools.file('image/*').then(async file => {
        if (!file) return;
        tools.toast('그림에서 외형을 읽는 중…');
        done(await looksFromPicture(file))();
      }).catch(fail);
      return true;
    }
    if (name === '모델에게 맡기기') {
      // The model writes the looks of this name from the bot's lorebook; what is already written stays (1.x's 「LLM한테 시키기」).
      tools.confirm(`「${record.name}」의 빈 외형을 로어북에서 채우기 (글 모델을 한 번 써요)`, async () => {
        tools.toast('외형을 쓰는 중…');
        const reply = await actions()?.request?.('/v1/characters/create-from-description', { instruction: [record.name, ...(record.aliases || [])].join(', '), character_id: botOf(editing.scope), session_id: sessionOf(editing.scope), scope: scopeId(editing.scope) }, 180000) as { ok?: boolean; error?: { message?: string }; message?: string } | undefined;
        if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '모델이 답하지 않았어요');
        await loadCharacters(true);
        tools.toast(reply.message || '외형을 채웠어요'); tools.redraw();
      });
      return true;
    }
    // 외형 › the costume card's ✎: the picture of the costume being edited, uploaded or drawn (a full-body shot in it).
    const worn = Math.min(at, costumesOf(record).length - 1);
    // Asked first: the ✕ sits right by the name, and a drawn picture is not got back.
    if (name === '코스튬 그림 빼기') { tools.confirm('이 코스튬 그림 빼기 (닮게 그리기에서 대표 그림을 대신 보내요)', async () => { await shot('/v1/characters/costume-image', { costume: worn, clear: true }); done('그림을 뺐어요')(); }); return true; }
    if (name === '코스튬 그림 고르기') {
      void tools.file('image/*').then(async file => { if (!file) return; tools.toast('그림을 넣는 중…'); await shot('/v1/characters/costume-image', { costume: worn, image_b64: await base64(file) }); done('그림을 넣었어요')(); }).catch(fail);
      return true;
    }
    // The two full-body shots are drawn at once: the button says what it does, and a picture can be drawn again.
    if (name === '코스튬 그림 그리기') {
      tools.toast('이 코스튬 전신샷을 그리는 중…');
      void shot('/v1/characters/costume-image', { costume: worn, generate: true }, 180000).then(done('이 코스튬 그림으로 넣었어요'), fail);
      return true;
    }
    if (name === '대표 그림 그리기') {
      // Drawn in the costume on now with the style in use, and kept as the character's 대표 그림.
      tools.toast('전신샷을 그리는 중…');
      void shot('/v1/characters/ref', { generate: true }, 180000).then(done('대표 그림으로 넣었어요'), fail);
      return true;
    }
    const picked = /^(예시 그림|대표 그림) (고르기|지우기)$/.exec(name);
    if (picked) {
      const route = picked[1] === '예시 그림' ? '/v1/characters/example-shot' : '/v1/characters/ref';
      if (picked[2] === '지우기') { void shot(`${route}/clear`).then(done('그림을 뺐어요'), fail); return true; }
      void tools.file('image/*').then(async file => { if (!file) return; tools.toast('그림을 넣는 중…'); await shot(route, { image_b64: await base64(file) }); done('그림을 넣었어요')(); }).catch(fail);
      return true;
    }
    if (name === '예시 그림을 대표 그림으로') {
      void (async () => {
        const t = encodeURIComponent;
        const got = await actions()?.request?.(`/v1/characters/example-shot?character_id=${t(editing.id)}&scope=${t(scopeId(editing.scope))}&session_id=${t(sessionOf(editing.scope))}`) as { image_b64?: string } | undefined;
        if (!got?.image_b64) throw new Error('예시 그림이 아직 없어요');
        await shot('/v1/characters/ref', { image_b64: got.image_b64 });
        done('예시 그림을 대표 그림으로 넣었어요')();
      })().catch(fail);
      return true;
    }
    const costumes = costumesOf(record).map(costume => ({ ...costume })), index = Math.min(at, costumes.length - 1);
    const base = { id: record.id, name: record.name };
    const tile = /^코스튬 (복제|삭제) · (\d+)$/.exec(name);
    const target = tile ? Number(tile[2]) : index;
    const source = costumes[target];
    if (tile && !source) return true;
    if (tile?.[1] === '복제' && source) {
      // The save path merges identical descriptions. Give copies their own name and note.
      const stem = (target ? source.name || 'costume' : '기본').slice(0, 64);
      const note = String(source.note || stem).slice(0, 155);
      let i = 1;
      while (costumes.some(c => costumeKey(c.name) === costumeKey(stem + '_복제' + i) || String(c.note || '').endsWith(note + ' · 복제 ' + i))) i++;
      costumes.push({ ...source, name: stem + '_복제' + i, note: note + ' · 복제 ' + i });
      const next = costumes.length - 1;
      void save(editing.scope, { ...base, costumes, active_costume: next }).then(() => {
        at = next;
        done('복제한 코스튬을 열었어요')();
      }, fail);
      return true;
    }
    if (name === '코스튬 추가') {
      // A new costume starts as the default in everything: '[base]' in every field.
      costumes.push({ name: `costume${costumes.length}`, ...Object.fromEntries(COSTUME_FIELDS.map(key => [key, '[base]'])) });
      at = costumes.length - 1;
      void save(editing.scope, { ...base, costumes, active_costume: at }).then(done('코스튬을 더했어요 · [base] 기본 · [1] 또는 [이름]으로 다른 옷을 따라가요'), fail);
      return true;
    }
    if (name === '코스튬 삭제' || tile?.[1] === '삭제') {
      if (target === 0) { tools.toast('기본 코스튬은 지울 수 없어요 · 다른 코스튬을 기본으로 하면 지울 수 있어요'); return true; }
      tools.confirm('「' + String(source?.name || '') + '」 코스튬 지우기', async () => {
        const moved = costumes.map((_, i) => i === target ? undefined : i > target ? i - 1 : i);
        const next = remapCostumeLinks(costumes, costumes.filter((_, i) => i !== target), moved);
        const selected = moved[index] ?? 0;
        await save(editing.scope, { ...base, costumes: next, active_costume: selected });
        at = selected;
        tools.toast('지웠어요'); tools.redraw();
      });
      return true;
    }
    // ○ 기본: lit on the default; turning it off is not offered, some costume is always the default.
    if (name === '이 코스튬을 기본으로') {
      if (index === 0) { tools.toast('이미 기본 코스튬이에요'); return true; }
      // The backend makes the picked costume the default (its '[base]' values filled from the old default, which is kept as 'previous').
      // A costume with a gender of its own brings it to the character, and the old default keeps the gender it had.
      const own = String(costumes[index]!.gender || ''), was = String(record.gender || '');
      const gender = own && own !== was ? (costumes[index]!.gender = '', costumes[0]!.gender = was, { gender: own }) : {};
      void save(editing.scope, { ...base, ...gender, costumes, active_costume: index, promote_costume_default: true }).then(() => { at = 0; done('이 코스튬을 기본으로 했어요')(); }, fail);
      return true;
    }
    return false;
  },
  title: () => current()?.name || '캐릭터',
  // 목소리만: the sheet's foot on both its tabs (a roster person's sheet keeps each tab's own).
  foot: () => (voiceOnlyOpen() ? [['캐릭터로 만들기', 'pri'], ['삭제', 'bad']] : undefined),
  folders: () => dirs[scopeNow].map((folder): [string, string] => [folder.id, folder.name]),
  // A character sits in one folder at most: moving takes it out of the others first.
  move: async (ids, folder) => {
    const moved = new Set(ids.filter(id => !isVoiceOnly(id))), scope = scopeNow;
    ids = ids.filter(id => !isVoiceOnly(id));
    dirs[scope] = await saveCharacterFolders(scopeId(scope), botOf(scope), dirs[scope].map(row => ({ ...row, members: [...row.members.filter(id => !moved.has(id)), ...(row.id === folder ? ids : [])] })));
  },
  within: folder => { const here = new Set(rows[scopeNow].map(row => String(row.id))); return (dirs[scopeNow].find(row => row.id === folder)?.members || []).map(String).filter(id => here.has(id)); },
  dropFolders: gone => dropFolders(scopeNow, gone),
  // 활성화: the character's own switch (one turned off is left out of every picture and prompt, as 1.x's 꺼짐).
  // A tile set down on a tab: 전역 캐릭터 takes one from a chat's list, 이 채팅 takes one back from the shared ones (a move, never a copy).
  sendTo: () => (scopeNow !== 'global' ? [[1, '전역 캐릭터로']] : chatOpen() ? [[0, '이 채팅으로']] : []),
  tabTakes: scope => CHAR_LIST.sendTo!().some(([tab]) => tab === scope),
  toTab: async (ids, scope) => {
    const to: Scope = scope === 1 ? 'global' : 'session', count = await moveAll(ids, scopeNow, to);
    if (!count) return ids.some(isVoiceOnly) ? '목소리만 있는 카드는 옮길 수 없어요 · 캐릭터로 만든 뒤에 옮겨 주세요' : '옮길 캐릭터가 없어요';
    return `${count > 1 ? `${count}명을 ` : ''}${to === 'global' ? '전역 캐릭터로 보냈어요' : '이 채팅 캐릭터로 옮겼어요'}`;
  },
  isOn: id => { const row = rows[scopeNow].find(one => String(one.id) === id); return row ? (row as { disabled?: boolean }).disabled !== true : undefined; },
  setOn: async (ids, on) => {
    const scope = scopeNow, picked = rows[scope].filter(row => ids.includes(String(row.id)));
    await bridge.__OMNI_FLUSH_CHARACTERS__?.();
    for (const row of picked) await upsertCharacter(scopeId(scope), { ...row, disabled: !on });
    await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(scopeId(scope)).catch(() => { /* the 1.x tab reads the roster when it is next opened */ });
    await loadCharacters(true);
  },
  addFolder: async name => {
    const title = name.trim().slice(0, 80), scope = scopeNow;
    if (!title) throw new Error('폴더 이름을 적어 주세요');
    dirs[scope] = await saveCharacterFolders(scopeId(scope), botOf(scope), [...dirs[scope], { id: `folder_${Date.now().toString(36)}`, name: title, members: [] }]);
    return dirs[scope].find(row => row.name === title)?.id || '';
  },
};
