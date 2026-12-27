import { INRAY_DISPLAY_MODULE_ID, INRAY_DISPLAY_MODULE_NS } from '../domain/inray-display';
import { risuHost, writeHostDatabase } from '../core/host';
import type { CharacterRecord } from '../core/types';
import { sessionIdHash, unifiedSessionIdForCharacter } from '../core/util/text';
import { serializeSessionStorage } from './chat-session-store';
import { WARDROBE_FIELDS } from '../domain/character/costume';
import { characterDirectory, directoryWarm } from './character-directory';
import { botFrom, botReadEpoch, forgetBots, heldBot, heldStretch, keepBot, openBotFor, openBotLore, seenBot } from './current-bot';
import { deepcopy } from '../core/util/object';
import { readModulesDb } from './host-database';
import { loadFolderData } from './folder-data';
import { saveStoredRoster, storedRoster, wholeRoster, type StoredRoster } from './roster-store';

export const CHARACTER_ROSTER_LORE = 'omni.nexus.data.global';
type Row = Record<string, unknown>;
const object = (v: unknown): Row | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Row : null;
type Target = {index:number; id:string; scope:string};
const fields = new Set('id name original aliases surname given_name surname_variants given_name_variants appearance attire bottoms underwear_top underwear_bottom accessories costumes active_costume attire_locked bottoms_locked accessories_locked priority gender hair_color hair_style eye_color height age penis_size face breast_size upper_body lower_body hands shoes nude_upper nude_lower schema_version ref_hash example_hash ref_use ref_strength ref_fidelity cast_id disabled pov_reference updated_at'.split(' '));
function clean(row: Row): CharacterRecord {
  const out = Object.fromEntries(Object.entries(row).filter(([key])=>fields.has(key)));
  if (!out.id || typeof out.id !== 'string' || typeof out.name !== 'string') throw new Error('Invalid character roster record');
  if (Array.isArray(out.costumes)) out.costumes = out.costumes.map(value=> {
    const costume=object(value) || {};
    return Object.fromEntries(Object.entries(costume).filter(([key])=>['name','note',...WARDROBE_FIELDS,'attire_locked','bottoms_locked','accessories_locked','image_hash','ref_use','gender','work_tag'].includes(key)));
  });
  if (/data:image\/|data:application\//i.test(JSON.stringify(out))) throw new Error('Image bytes cannot be stored in character lore');
  return out as CharacterRecord;
}
/**
 * A roster as it is compared to decide whether to write: without each row's `updated_at`. A person named again in a
 * reply is saved again as they were, stamped now; that stamp alone rewrote the whole bot (every chat of it) after
 * each image job, and for a shared person every module in Risu. A row that changes in nothing else keeps its stamp.
 */
const unstamped = (rows: readonly CharacterRecord[]): string => JSON.stringify(rows.map(row => ({ ...row, updated_at: undefined })));

/**
 * Where a bot's people are written. In the bot's own lorebook entry, as always; or in plugin storage (roster-store):
 * all of them when 대시보드 › 캐릭터 목록 저장 위치 says so (`all`), else those of the folders that say so (`ids`).
 *
 * Reading never asks this (`rosterRows`). A bot whose whole roster was written to plugin storage (`whole`) is read
 * from there alone: its entry is not opened, and with no other reason to fetch the bot it is not fetched. Any other
 * is read as plugin storage's rows first and the entry's rows for everyone else, so a row is found wherever it was
 * last written: a bot not converted yet, a conversion that stopped, a folder left, none of them loses anyone. Only a
 * write decides where a row goes, and takes it out of plugin storage when it is written into the bot.
 */
async function storeHome(botId: string): Promise<{ all: boolean; ids: Set<string> }> {
  const data = await loadFolderData(), ids = new Set<string>();
  for (const folder of data.characters[botId] || []) if (folder.store === 'plugin') for (const member of folder.members) ids.add(member);
  return { all: data.rosterStore === 'plugin', ids };
}
/**
 * A bot's roster as it is read. `lore` gives the entry's rows and is asked only when they are needed: never for a bot
 * kept whole in plugin storage. Else plugin storage's rows, then the entry's for everyone else (never one deleted there). Copies.
 */
async function rosterRows(t: Pick<Target, 'id' | 'scope'>, lore: () => unknown[] | Promise<unknown[]>): Promise<CharacterRecord[]> {
  const kept = await storedRoster(t.id, false);
  if (kept?.whole) return deepcopy(kept.rows.map(value => ({ ...clean(value), scope: t.scope })));
  const own = (await lore()).map(value => object(value) || {});
  if (!kept) return deepcopy(own.map(value => ({ ...clean(value), scope: t.scope })));
  const held = new Set(kept.rows.map(row => String(row.id))), gone = new Set(kept.gone);
  return deepcopy([...own.filter(row => !held.has(String(row.id)) && !gone.has(String(row.id))), ...kept.rows].map(value => ({ ...clean(value), scope: t.scope })));
}
/** Plugin storage's part of a bot's roster, written when it changed (a stamp alone is no change, as in the bot). */
async function writeStore(botId: string, kept: StoredRoster | null, next: { rows: CharacterRecord[]; gone: string[]; old?: CharacterRecord[]; whole: boolean }): Promise<boolean> {
  const gone = [...new Set(next.gone)], old = next.old?.length ? next.old : kept?.old;
  if (!kept && !next.rows.length && !gone.length && !next.whole) return false;
  if (kept && !next.old?.length && !!kept.whole === next.whole && unstamped(kept.rows.map(row => clean(row))) === unstamped(next.rows) && JSON.stringify(kept.gone) === JSON.stringify(gone)) return false;
  await saveStoredRoster(botId, { rows: next.rows, gone, ...(old?.length ? { old } : {}), ...(next.whole ? { whole: true as const } : {}) });
  return true;
}
const byId = (rows: readonly CharacterRecord[]): string => JSON.stringify([...rows].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
async function targets(fresh = false, roster = false): Promise<Array<Target & {aliases:string[]; name:string; lore:unknown[]|null}>> {
  return (await characterDirectory({ fresh, roster }) || []).flatMap(char=> {
    const id=char.chaId || char.id;
    if(!id) return [];
    const scope=unifiedSessionIdForCharacter(id);
    const aliases=[id,scope,...char.chats.flatMap(chat=> {
      const cid=chat.id || chat.chatId;
      return cid?[`risu_${sessionIdHash(`${id}|${cid}`)}`]:[];
    })];
    return [{index:char.index,id,scope,aliases,name:char.name,lore:char.rosterLore}];
  });
}
/** Reads may use the shared directory; a miss in a reused one reads again. Writes ask for `fresh`. */
async function target(scope:string, fresh = false):Promise<Target|null> {
  if(!scope || scope==='__global__') return null;
  const pick = async (again: boolean) => {
    const matches=(await targets(again)).filter(row=>row.aliases.includes(scope));
    if(matches.length>1) throw new Error('Ambiguous character identity');
    return matches[0] || null;
  };
  const warm = !fresh && directoryWarm();
  return await pick(fresh) || (warm ? pick(true) : null);
}
/** Resolve bot ownership without consulting the currently open chat. */
export async function characterIdForRosterScope(scope: string): Promise<string> {
  return (await target(scope))?.id || '';
}

async function readEntryData(t: Target): Promise<{ char: Row; data: Row }> {
  const epoch = botReadEpoch();
  const char = object(await risuHost()?.getCharacterFromIndex?.(t.index));
  const read = entryData(char, t);
  // A job holding this bot (one that is not the open one, too) reads it from here on.
  keepBot(botFrom(char, t.index), epoch);
  return read;
}
function entryData(char: Row | null, t: Target): { char: Row; data: Row } {
  if (!char || String(char.chaId || char.id) !== t.id) throw new Error('Character moved during roster access');
  if (char.globalLore != null && !Array.isArray(char.globalLore)) throw new Error('Invalid character lorebook');
  const entries = (char.globalLore as unknown[] || []).filter(v => object(v)?.comment === CHARACTER_ROSTER_LORE);
  if (entries.length > 1) throw new Error('Duplicate ' + CHARACTER_ROSTER_LORE);
  if (!entries.length) return { char, data: { version: 1, characterId: t.id, roster: [] } };
  const entry = object(entries[0])!;
  const content = String(entry.content ?? '').trim();
  // An empty disabled placeholder contains no records to recover or overwrite.
  // Nonempty corrupt content must remain untouched rather than becoming an empty roster.
  if (!content && entry.key === '' && entry.alwaysActive === false && entry.mode === 'normal') {
    return { char, data: { version: 1, characterId: t.id, roster: [] } };
  }
  let data: Row | null;
  try { data = object(JSON.parse(content)); }
  catch { throw new Error(`캐릭터 저장 데이터 오류 · ${String(char.name || t.id)} · ${CHARACTER_ROSTER_LORE} 내용이 올바른 JSON이 아닙니다. 원본은 보존했습니다.`); }
  const invalid = [
    entry.key !== '' && '키워드가 비어 있지 않음',
    entry.alwaysActive !== false && '항상 활성화가 꺼져 있지 않음',
    entry.mode !== 'normal' && '모드가 일반이 아님',
    data?.version !== 1 && '저장 버전이 1이 아님',
    !Array.isArray(data?.roster) && '캐릭터 목록 형식 오류',
  ].filter(Boolean);
  if (invalid.length || !data) throw new Error(`캐릭터 저장 데이터 오류 · ${String(char.name || t.id)} · ${CHARACTER_ROSTER_LORE}: ${invalid.join(', ')}. 원본은 보존했습니다.`);
  // The enclosing bot owns this lore, including after a copy/import. A stale
  // embedded ID is informational; both write paths stamp the current owner.
  return { char, data };
}

/** For reading only: a bot a job holds answers without the host (a write lets it go, so a read after one is fresh). */
async function entryFor(t: Target): Promise<{ char: Row; data: Row }> {
  const bot = heldBot(t.id);
  return bot && bot.index === t.index ? entryData(bot.char, t) : readEntryData(t);
}
async function read(t: Target): Promise<{ roster: CharacterRecord[] }> {
  // Copies: a kept bot serves many reads, and none may change it for the next.
  return { roster: withBuffered(t, await rosterRows(t, async () => (await entryFor(t)).data.roster as unknown[])) };
}

/**
 * Roster changes an image job makes (people it registers or completes) wait here,
 * per bot, instead of rewriting the whole character at once. They go out in the
 * same character write as the reply's shot registrations, at its bake
 * (shot-character). Every read sees them already, so within the reply someone
 * block 1 registered is known by name in block 2. Not kept across a restart: a
 * person not yet written is registered again the next time the model names them.
 */
type BufferedRoster = { target: Target; put: Map<string, CharacterRecord>; drop: Set<string> };
const bufferedRosters = new Map<string, BufferedRoster>();
function withBuffered(t: Target, rows: CharacterRecord[]): CharacterRecord[] {
  const ops = bufferedRosters.get(t.id);
  if (!ops) return rows;
  return [...rows.filter(row => !ops.drop.has(row.id) && !ops.put.has(row.id)), ...[...ops.put.values()].map(row => ({ ...row, scope: t.scope }))];
}
/** Bots with roster changes waiting for their character write. */
export function bufferedRosterTargets(): Array<{ index: number; id: string }> {
  return [...bufferedRosters.values()].filter(ops => ops.put.size || ops.drop.size).map(ops => ({ index: ops.target.index, id: ops.target.id }));
}
/** A bot that is gone: its waiting roster changes can never be written (shot-character drops its shots with them). */
export function forgetBufferedRoster(characterId: string): void { bufferedRosters.delete(characterId); }
/**
 * For one character write (shot-character): this bot's globalLore with its waiting
 * roster changes applied, `check` to verify a re-read character, and `done` to
 * call once that write succeeded. Null when nothing waits for it.
 */
export function bufferedRosterLore(char: Row, characterId: string): { globalLore: unknown[]; check: (char: Row) => boolean; done: () => void } | null {
  const ops = bufferedRosters.get(characterId);
  if (!ops || (!ops.put.size && !ops.drop.size)) return null;
  const t = ops.target, { data } = entryData(char, t);
  const stored = (data.roster as unknown[]).map(value => clean(object(value) || {}));
  const next = [...stored.filter(row => !ops.drop.has(row.id) && !ops.put.has(row.id)), ...[...ops.put.values()].map(clean)];
  const put = new Map(ops.put), drop = new Set(ops.drop);
  return {
    globalLore: rosterLore(char, t, data, next),
    check: reread => JSON.stringify((entryData(reread, t).data.roster as unknown[]).map(value => clean(object(value) || {}))) === JSON.stringify(next),
    done: () => {
      const current = bufferedRosters.get(characterId);
      if (!current) return;
      // Only what this write carried; a change buffered meanwhile still waits.
      for (const [id, row] of put) if (current.put.get(id) === row) current.put.delete(id);
      for (const id of drop) current.drop.delete(id);
      if (!current.put.size && !current.drop.size) bufferedRosters.delete(characterId);
    },
  };
}
function rosterLore(char: Row, t: Target, data: Row, next: CharacterRecord[]): unknown[] {
  const content = JSON.stringify({ ...data, version: 1, characterId: t.id, roster: next });
  const entries = [...(char.globalLore as unknown[] || [])];
  const index = entries.findIndex(v => object(v)?.comment === CHARACTER_ROSTER_LORE);
  const entry = { ...(index >= 0 ? object(entries[index]) : {}), comment: CHARACTER_ROSTER_LORE, key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content };
  if (index < 0) entries.push(entry); else entries[index] = entry;
  return entries;
}

/**
 * Extra per-character values live in the same disabled lorebook entry as the
 * roster, so deleting the Risu character deletes them too. `scope` accepts a
 * character id — identity aliases cover it, same as roster access.
 */
export async function readCharacterEntryKey(scope: string, key: string): Promise<unknown> {
  const t = await target(scope);
  if (!t) return undefined;
  return deepcopy((await entryFor(t)).data[key]);
}

export async function writeCharacterEntryKey(scope: string, key: string, value: unknown): Promise<void> {
  const t = await target(scope, true);
  if (!t) throw new Error('Risu character required for lore save');
  await serializeSessionStorage(async () => {
    const host = risuHost();
    if (!host?.setCharacterToIndex) throw new Error('Character lorebook writing unavailable');
    const { char, data } = await readEntryData(t);
    const content = JSON.stringify({ ...data, version: 1, characterId: t.id, [key]: value });
    const entries = [...(char.globalLore as unknown[] || [])];
    const index = entries.findIndex(v => object(v)?.comment === CHARACTER_ROSTER_LORE);
    const entry = { ...(index >= 0 ? object(entries[index]) : {}), comment: CHARACTER_ROSTER_LORE, key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content };
    if (index < 0) entries.push(entry); else entries[index] = entry;
    await host.setCharacterToIndex(t.index, { ...char, globalLore: entries });
    forgetBots();
    if (JSON.stringify((await readEntryData(t)).data[key]) !== JSON.stringify(value)) throw new Error('Character lore save verification failed');
  });
}
/**
 * A lorebook entry of our own on the bot, apart from the roster's: its text. Kept
 * disabled like the roster's (no key, never always active), so Risu never injects it.
 */
export async function readCharacterLoreText(scope: string, comment: string): Promise<string | null> {
  // The open bot (or one a job holds): no directory of every bot, no second copy of it.
  const open = await openBotFor(scope);
  const t = open ? null : await target(scope);
  if (!open && !t) return null;
  const char = open ? open.char : object(await risuHost()?.getCharacterFromIndex?.(t!.index));
  if (!open && (!char || String(char.chaId || char.id) !== t!.id)) throw new Error('Character moved during lore access');
  if (!char) return null;
  const entry = (Array.isArray(char.globalLore) ? char.globalLore : []).find(v => object(v)?.comment === comment);
  return entry ? String(object(entry)?.content ?? '') : '';
}

/** Writes that entry, or takes it out when the text is empty; one character write. */
export async function writeCharacterLoreText(scope: string, comment: string, content: string): Promise<void> {
  const t = await target(scope, true);
  if (!t) throw new Error('Risu character required for lore save');
  await serializeSessionStorage(async () => {
    const host = risuHost();
    if (!host?.setCharacterToIndex) throw new Error('Character lorebook writing unavailable');
    const char = object(await host.getCharacterFromIndex?.(t.index));
    if (!char || String(char.chaId || char.id) !== t.id) throw new Error('Character moved during lore save');
    if (char.globalLore != null && !Array.isArray(char.globalLore)) throw new Error('Invalid character lorebook');
    const entries = [...(char.globalLore as unknown[] || [])];
    const index = entries.findIndex(v => object(v)?.comment === comment);
    if (!content && index < 0) return;
    if (!content) entries.splice(index, 1);
    else {
      const entry = { ...(index >= 0 ? object(entries[index]) : {}), comment, key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content };
      if (index < 0) entries.push(entry); else entries[index] = entry;
    }
    await host.setCharacterToIndex(t.index, { ...char, globalLore: entries });
    forgetBots();
  });
}

/**
 * The roster of the bot read last, from Risu's lorebook of the open bot (no chat, no asset row: the bot whole is every
 * chat of it). Only while that bot is still open (openBotLore) and its one roster entry names it: an entry is stamped
 * with its bot at every write, so one copied from another bot and never written since names that one, and goes the
 * old way. Null whenever it cannot be sure: no such call, another bot open, no entry or two, a broken one (whose
 * error the old way gives as ever).
 */
async function rosterFromOpenLore(known:{index:number; id:string}):Promise<CharacterRecord[]|null> {
  const lore=await openBotLore(known).catch(()=>null);
  const entries=(lore || []).filter(v=>object(v)?.comment===CHARACTER_ROSTER_LORE);
  if(entries.length!==1) return null;
  let owner='';
  try { owner=String(object(JSON.parse(String(object(entries[0])?.content ?? '')))?.characterId ?? ''); } catch { return null; }
  if(owner!==known.id) return null;
  const t={index:known.index,id:known.id,scope:unifiedSessionIdForCharacter(known.id)};
  try { return withBuffered(t,await rosterRows(t,()=>entryData({chaId:known.id,globalLore:entries},t).data.roster as unknown[])); }
  catch { return null; }
}
export async function readCharacterRoster(scope:string):Promise<CharacterRecord[]> {
  if(scope==='__global__') return sharedRoster();
  // A bot read before, whose whole roster is in plugin storage: read from there and the bot not at all. Its read is
  // every chat of it and every asset row, only to learn whose roster this is (opening the note or the 캐릭터 tab read
  // it each time). The rows are the same either way: a whole roster is never read from the bot (rosterRows).
  const known=heldBot(scope) ? null : seenBot(scope);
  if(known && await wholeRoster(known.id)) {
    const t={index:known.index,id:known.id,scope:unifiedSessionIdForCharacter(known.id)};
    return withBuffered(t,await rosterRows(t,()=>[]));
  }
  // The roster in the bot's lorebook (로어북): the bot's lorebook alone is read, not the bot.
  const fromLore=known ? await rosterFromOpenLore(known) : null;
  if(fromLore) return fromLore;
  // The open bot (or one a job holds): no directory of every bot, no second copy of it.
  const bot=await openBotFor(scope);
  if(bot) {
    const t={index:bot.index,id:bot.id,scope:unifiedSessionIdForCharacter(bot.id)};
    return withBuffered(t,await rosterRows(t,()=>entryData(bot.char,t).data.roster as unknown[]));
  }
  const t=await target(scope);return t?(await read(t)).roster:[];
}
/**
 * Bot-level unified scopes that own one chat session id. Session rows carry
 * the owner's unified scope (not the chat id), so entry-time scans that
 * filter by chat id must accept these too — exact chat-id matching goes
 * blind and the tab paints no thumbnails.
 */
export async function rosterOwnerScopesForSession(sessionId:string):Promise<string[]> {
  const sid=String(sessionId||'');
  if(!sid) return [];
  const out:string[]=[];
  for(const t of await targets()) {
    if(t.aliases.includes(sid) && t.scope && !out.includes(t.scope)) out.push(t.scope);
  }
  return out;
}
/**
 * `listed`: each bot's people as the list of bots showed them (its roster entry comes with the list), where it showed
 * a lorebook at all. For a look that only gathers (the cast ids in use): it read every bot there is whole, one after
 * another, thirty bots thirty reads after the list itself, for the first new person after each start. The list is
 * read anew for it: one a moment old would miss an id just written.
 */
export async function allCharacterRosters(onReadError?: (scope: string, error: unknown) => void, listed = false):Promise<CharacterRecord[]> {
  // Partial results are opt-in for cast lookup. Storage/export callers still
  // fail closed rather than mistaking an unreadable roster for an empty one.
  const rows:CharacterRecord[]=[];
  const collect = async (scope: string, load: () => Promise<{roster: CharacterRecord[]}>) => {
    try { rows.push(...(await load()).roster); }
    catch (error) {
      if (!onReadError) throw error;
      onReadError(scope, error);
    }
  };
  await collect('__global__', async () => ({ roster: await sharedRoster() }));
  for(const t of await targets(listed, listed)) {
    const lore = listed ? t.lore : null;
    await collect(t.scope, lore
      ? async () => ({ roster: withBuffered(t, await rosterRows(t, () => entryData({ chaId: t.id, name: t.name, globalLore: lore }, t).data.roster as unknown[])) })
      : () => read(t));
  }
  return rows;
}

/** Viewer reads must not fetch the all-bot directory just to name one image. */
export async function viewerCharacterRosters(onReadError?: (scope: string, error: unknown) => void): Promise<CharacterRecord[]> {
  const rows: CharacterRecord[] = [];
  try { rows.push(...await sharedRoster()); }
  catch (error) { if (!onReadError) throw error; onReadError('__global__', error); }
  const host = risuHost();
  const index = Number(await host?.getCurrentCharacterIndex?.());
  if (!Number.isInteger(index) || index < 0) return rows;
  let scope = '';
  try {
    const char = object(await host?.getCharacterFromIndex?.(index));
    const id = String(char?.chaId || char?.id || '');
    if (!id) return rows;
    scope = unifiedSessionIdForCharacter(id);
    rows.push(...withBuffered({ index, id, scope }, await rosterRows({ id, scope }, () => entryData(char, { index, id, scope }).data.roster as unknown[])));
  } catch (error) { if (!onReadError) throw error; onReadError(scope, error); }
  return rows;
}
export async function mutateCharacterRoster(scope:string,change:(rows:CharacterRecord[])=>CharacterRecord[],opts:{buffer?:boolean}={}):Promise<void> {
  if(scope==='__global__') return mutateShared(change);
  // A change that waits for the bake's write names its bot by the open one (or the one its job holds): the write
  // itself finds the bot again. A write made now looks its bot up in the list, which also refuses two with one id.
  const own=opts.buffer ? await openBotFor(scope) : null;
  const t=own ? {index:own.index,id:own.id,scope:unifiedSessionIdForCharacter(own.id)} : await target(scope, true);
  if(!t) throw new Error('Risu character required for roster save');
  if(opts.buffer) return serializeSessionStorage(async()=> {
    // Waits for the bake's character write; reads see it from now on.
    const {roster}=await read(t);
    const next=change(roster).map(clean);
    if(new Set(next.map(row=>row.id)).size!==next.length) throw new Error('Duplicate roster IDs');
    const before=new Map(roster.map(row=>[row.id,unstamped([clean(row)])]));
    const after=new Set(next.map(row=>row.id));
    const changed=next.filter(row=>before.get(row.id)!==unstamped([row])), removed=[...before.keys()].filter(id=>!after.has(id));
    // People kept in plugin storage are written there at once: that is no write of the bot, so there is nothing to wait for.
    const home=await storeHome(t.id), kept=await storedRoster(t.id), mine=(id:string)=>home.all || home.ids.has(id);
    if(home.all || kept?.whole) {
      // Everyone there, as a whole: the bot is not written, and from here on its entry is not read. (A bot still whole
      // after the choice went back to 로어북 stays so until a write made now puts it into the bot: a row written into
      // the entry at a bake would not be read.) A bot with nobody anywhere keeps no key.
      if(kept || next.length || roster.length) await writeStore(t.id,kept,{rows:next,gone:[],whole:true});
      bufferedRosters.delete(t.id);
      return;
    }
    if(kept || changed.some(row=>mine(row.id))) {
      const put=new Map(changed.filter(row=>mine(row.id)).map(row=>[row.id,row])), out=new Set([...removed,...changed.filter(row=>!mine(row.id)).map(row=>row.id)]);
      const rows=[...(kept?.rows || []).map(row=>clean(row)).filter(row=>!out.has(row.id)).map(row=>put.get(row.id) ?? row), ...[...put.values()].filter(row=>!(kept?.rows || []).some(old=>old.id===row.id))];
      // (Someone written again under an id remembered as deleted is no longer gone, wherever they are written.)
      await writeStore(t.id,kept,{rows,gone:(kept?.gone || []).filter(id=>!changed.some(row=>row.id===id)),whole:false});
    }
    const ops=bufferedRosters.get(t.id) ?? { target: t, put: new Map<string, CharacterRecord>(), drop: new Set<string>() };
    ops.target=t;
    for(const id of removed) { ops.drop.add(id); ops.put.delete(id); }
    for(const row of changed) if(!mine(row.id)) { ops.put.set(row.id,row); ops.drop.delete(row.id); }
    if(ops.put.size || ops.drop.size) bufferedRosters.set(t.id,ops);
  });
  await serializeSessionStorage(async()=> {
    const host=risuHost();
    const home=await storeHome(t.id), kept=await storedRoster(t.id), mine=(id:string)=>home.all || home.ids.has(id);
    // Every person in plugin storage and already whole there: the bot is neither read nor written.
    const entry=home.all && kept?.whole ? null : await readEntryData(t);
    // Built on what reads show, waiting changes included: this write carries them too.
    const roster=withBuffered(t,await rosterRows(t,()=>entry!.data.roster as unknown[]));
    const next=change(roster).map(clean);
    if(new Set(next.map(row=>row.id)).size!==next.length) throw new Error('Duplicate roster IDs');
    const stored=entry ? (entry.data.roster as unknown[]).map(value=>clean(object(value)||{})) : [];
    const nextIds=new Set(next.map(row=>row.id));
    if(home.all) {
      // The bot is never written. Its roster goes to plugin storage as a whole (a bot not converted yet is, by its first
      // write), and from then on the entry is not read: what it still holds is an old copy, and nobody deleted comes
      // back from it. A bot with nobody anywhere keeps no key.
      const wrote=(kept || next.length || stored.length) ? await writeStore(t.id,kept,{rows:next,gone:[],whole:true}) : false;
      bufferedRosters.delete(t.id);
      if(wrote && byId((await read(t)).roster.map(clean))!==byId(next)) throw new Error('Character roster save verification failed');
      return;
    }
    if(!host?.setCharacterToIndex) throw new Error('Character lorebook writing unavailable');
    const {char,data}=entry!;
    // In the bot: its own people as they now are, and its old copies of those kept in plugin storage, left as they were
    // (only someone deleted goes). With nobody kept there this is the whole roster, as before.
    const loreNext=home.ids.size || kept ? [...next.filter(row=>!mine(row.id)),...stored.filter(row=>nextIds.has(row.id) && mine(row.id))] : next;
    const loreSame=data.characterId===t.id && unstamped(stored)===unstamped(loreNext);
    if(!loreSame) {
      await host.setCharacterToIndex(t.index,{...char,globalLore:rosterLore(char,t,data,loreNext)});
      forgetBots();
    }
    // This write already holds every waiting change it was built on (reads include them).
    bufferedRosters.delete(t.id);
    // Then plugin storage: its people, and nobody just written into the bot (it would win over the bot's row). The bot
    // first: a row on its way back is in both for a moment, never in neither. What leaves plugin storage is deleted there.
    // No longer whole: the entry is read again, and it now holds everyone who is not kept there.
    const storeWrote=await writeStore(t.id,kept,{rows:next.filter(row=>mine(row.id)),gone:[],whole:false});
    if(loreSame && !storeWrote) return;
    const reread=(await read(t)).roster.map(clean);
    if(home.ids.size || kept ? byId(reread)!==byId(next) : JSON.stringify(reread)!==JSON.stringify(next)) throw new Error('Character roster save verification failed');
  });
}

/** Every bot there is now (the list read again), for work done on all of them. Empty when the host cannot list bots. */
export async function rosterBots(): Promise<Array<{ id: string; index: number; scope: string }>> {
  return (await targets(true)).map(({ id, index, scope }) => ({ id, index, scope }));
}
/**
 * A person a job registered and then filed (폴더 메모) in a folder kept in plugin storage, while the registration
 * still waits for the bake's write: it goes to plugin storage now and waits no more, so it is never written into the bot.
 */
export async function settleBufferedRoster(scope: string, ids: readonly string[]): Promise<void> {
  const bot = await openBotFor(scope), ops = bot ? bufferedRosters.get(bot.id) : undefined;
  if (!bot || !ops) return;
  const home = await storeHome(bot.id), moving = ids.filter(id => (home.all || home.ids.has(id)) && ops.put.has(id));
  if (!moving.length) return;
  await serializeSessionStorage(async () => {
    const kept = await storedRoster(bot.id), put = new Map(moving.map(id => [id, clean(ops.put.get(id)!)]));
    const rows = [...(kept?.rows || []).map(row => clean(row)).map(row => put.get(row.id) ?? row), ...[...put.values()].filter(row => !(kept?.rows || []).some(old => old.id === row.id))];
    await writeStore(bot.id, kept, { rows, gone: (kept?.gone || []).filter(id => !put.has(id)), whole: !!kept?.whole });
    for (const id of moving) ops.put.delete(id);
    if (!ops.put.size && !ops.drop.size) bufferedRosters.delete(bot.id);
  });
}

export const SHARED_ROSTER_LORE = 'omni.nexus.data.globalcharacter';
/**
 * The shared roster as an image job read it, kept for that job (and the jobs running beside it). It lives in a
 * lorebook entry of the display module, and one module cannot be read alone: `getDatabase(['modules'])` is every
 * module in Risu (on PocketRisu each one's asset list with it, from the server). A job asks for its roster nine
 * times over, the shared one each time. Outside a job every read still asks the host. A write of ours replaces
 * what is kept; a change made elsewhere meanwhile (another device, the module edited by hand) shows with the next job.
 */
let sharedKept: { stretch: number; host: unknown; roster: CharacterRecord[] } | null = null, sharedReading: Promise<CharacterRecord[]> | null = null;
const SHARED = '__global__';
/**
 * 대시보드 › 캐릭터 목록 저장 위치 › 플러그인 저장소 takes the shared roster there too, kept whole under its own key
 * (roster-store, by the shared scope's name): read from there alone, so no read of every module, and no display
 * module needed to save a person. The module's entry is left as it was, an old copy, until 고아 메모리 정리 clears it.
 * Null when it is not kept there.
 */
async function storedShared(): Promise<CharacterRecord[] | null> {
  const kept = await storedRoster(SHARED);
  return kept?.whole ? kept.rows.map(value => ({ ...clean(value), scope: SHARED })) : null;
}
async function sharedRoster(): Promise<CharacterRecord[]> {
  const stored = await storedShared();
  if (stored) return deepcopy(stored);
  const stretch = heldStretch(), host = risuHost();
  if (!stretch) return (await readShared()).roster;
  if (sharedKept && sharedKept.stretch === stretch && sharedKept.host === host) return deepcopy(sharedKept.roster);
  const reading = sharedReading ??= readShared().then(read => {
    // Not over a write that landed while this read was under way.
    if (sharedReading === reading) sharedKept = { stretch, host, roster: read.roster };
    return read.roster;
  }).finally(() => { if (sharedReading === reading) sharedReading = null; });
  return deepcopy(await reading);
}
/** Our own write of the shared roster: readers of a job take it from here on. */
function keepShared(roster: CharacterRecord[] | null): void {
  const stretch = heldStretch();
  sharedReading = null;
  sharedKept = roster && stretch ? { stretch, host: risuHost(), roster } : null;
}
/** `fresh`: for a write (and its read back), straight from Risu; a reader in a job is answered from the job's one read. */
async function readShared(fresh = false) {
  const db=fresh ? await risuHost()?.getDatabase?.(['modules']) : await readModulesDb(['modules']);
  const modules=Array.isArray(db?.modules)?db.modules:[];
  const matches=modules.filter(m=>m.id===INRAY_DISPLAY_MODULE_ID || m.namespace===INRAY_DISPLAY_MODULE_NS);
  if(matches.length>1) throw new Error('Duplicate Omni display modules');
  const module=matches[0];
  const entries=module?.lorebook || [];
  if(!Array.isArray(entries)) throw new Error('Invalid module lorebook');
  const hits=entries.filter(e=>object(e)?.comment===SHARED_ROSTER_LORE);
  if(hits.length>1) throw new Error('Duplicate '+SHARED_ROSTER_LORE);
  let roster:CharacterRecord[]=[];
  if(hits.length) {
    const entry=object(hits[0])!; const data=object(JSON.parse(String(entry.content)));
    if(entry.key!=='' || entry.alwaysActive!==false || data?.version!==1 || !Array.isArray(data.roster)) throw new Error('Invalid '+SHARED_ROSTER_LORE);
    roster=data.roster.map(v=>({...clean(object(v)||{}),scope:'__global__'}));
  }
  return {modules,module,entries,roster};
}
/**
 * A change to the shared roster, written where 저장 위치 puts it. Plugin storage: kept whole there (the module's rows
 * the first time, when nothing is kept yet: a copy, the module's entry is left as it is). The bots' lorebooks: into the
 * module's entry; what plugin storage held is the roster then, and is deleted there once it is written back (the move
 * back takes plugin storage's data with it). `force`: written even unchanged (a conversion).
 */
async function mutateShared(change:(rows:CharacterRecord[])=>CharacterRecord[], force=false):Promise<void> {
  await serializeSessionStorage(async()=> {
    const plugin=(await loadFolderData()).rosterStore==='plugin', stored=await storedShared();
    if(plugin) {
      const base=stored ?? (await readShared(true)).roster;
      const next=change(deepcopy(base)).map(clean);
      if(new Set(next.map(r=>r.id)).size!==next.length)throw new Error('Duplicate roster IDs');
      if(stored && unstamped(base.map(clean))===unstamped(next)) { keepShared(base); return; }
      keepShared(null);
      await saveStoredRoster(SHARED,{rows:next,gone:[],whole:true});
      keepShared(next.map(row=>({...row,scope:SHARED})));
      return;
    }
    const host=risuHost();
    const {modules,module,entries,roster:inLore}=await readShared(true);
    const roster=stored ?? inLore;
    const next=change(deepcopy(roster)).map(clean);
    if(new Set(next.map(r=>r.id)).size!==next.length)throw new Error('Duplicate roster IDs');
    if(!stored && !force && unstamped(roster.map(clean))===unstamped(next)) { keepShared(roster); return; }
    // Nobody to write back and nobody in the module: nothing for the module to hold (none may even be installed).
    if(!next.length && !inLore.length) { if(stored) await saveStoredRoster(SHARED,null); keepShared([]); return; }
    if(!host?.setDatabase)throw new Error('Module writing unavailable');
    if(!module) throw new Error('Omni display module required');
    const entry={comment:SHARED_ROSTER_LORE,key:'',secondkey:'',alwaysActive:false,selective:false,mode:'normal',insertorder:0,content:JSON.stringify({version:1,roster:next})};
    const lore=entries.filter(e=>object(e)?.comment!==SHARED_ROSTER_LORE);lore.push(entry);
    // What readers kept is older than this write from here on, whether or not it lands.
    keepShared(null);
    await writeHostDatabase({modules:modules.map(m=>m===module?{...m,lorebook:lore}:m)});
    const written=(await readShared(true)).roster;
    if(JSON.stringify(written.map(clean))!==JSON.stringify(next))throw new Error('Shared roster verification failed');
    // Back in the module (and read back to be sure): plugin storage's copy is deleted, not kept aside.
    if(stored) await saveStoredRoster(SHARED,null);
    keepShared(written);
  });
}
/** 저장 위치 changed: the shared roster written where it now goes, changed or not. */
export function convertSharedRoster(): Promise<void> { return mutateShared(rows=>rows,true); }
