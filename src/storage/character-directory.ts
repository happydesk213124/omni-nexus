import { dbg } from '../core/debug';
import { risuHost } from '../core/host';

/**
 * Where each Risu character and chat sits, by index, with no message bodies.
 *
 * `getDatabase(['characters'])` is the only v3 call that lists every bot, and on
 * RisuNest it streams every message of every chat to build that list. Roster,
 * session, bake and asset lookups each need only this directory, often many times
 * in one job. A read in flight is shared, and a finished one is reused briefly.
 *
 * Reuse is safe because every consumer verifies the character id at the index it
 * then reads (a moved bot fails as "moved", as it would mid-call anyway), and a
 * lookup that finds nothing reads again (`fresh`) so a chat opened a moment ago is
 * never missed. Writes that route data by this list pass `fresh` themselves.
 */
type Row = Record<string, unknown>;
export interface DirectoryChat {
  index: number; id: string; chatId: string; name: string; modules: unknown;
  /**
   * The names of our own lorebook entries in this chat (`omni.nexus.…`), read off the list itself when a caller
   * asked for them (`lore`), or null when the list cannot say: PocketRisu hands a chat not opened yet as a
   * placeholder with an empty lorebook, and only a chat with its messages in hand is taken at its word. Lets a
   * reader skip a chat that holds nothing of ours instead of fetching it to find that out. A listing that never
   * asks (the gallery's) looks at no lorebook and no message at all.
   */
  omniLore: string[] | null;
  /** This chat's own data entry (`omni.nexus.data`) as the list showed it, on the same terms as `omniLore`. */
  ownData: unknown[] | null;
}
function omniLoreOf(chat: Row): string[] | null {
  if (chat._placeholder === true || chat._stub === true) return null;
  if (!Array.isArray(chat.localLore)) return null;
  // Empty, it may be a chat not fetched yet (a placeholder's lorebook is empty too); with entries, it is the chat's.
  if (!chat.localLore.length && (!Array.isArray(chat.message) || !chat.message.length)) return null;
  return chat.localLore.map(entry => String(object(entry)?.comment ?? '')).filter(name => name.startsWith('omni.nexus.'));
}
export interface DirectoryCharacter {
  index: number; chaId: string; id: string; name: string; image: unknown; chatPage: unknown; chats: DirectoryChat[];
  /** Asset tuples only (names and paths): the gallery lists shots from these. */
  additionalAssets: unknown;
  /**
   * The bot's own roster entry (`omni.nexus.data.global`, character-roster.ts) as the list showed it: the entries of
   * that name in its lorebook (none: an empty list), or null when the list shows no lorebook for the bot or the
   * caller did not ask (`roster`: a listing that never asks looks at no lorebook). Lets a look through every bot's
   * people (the cast ids in use) read the list alone and not each bot whole after it.
   */
  rosterLore: unknown[] | null;
  /** Whether the bot's lorebook holds its TTS characters (`omni.nexus.tts`, tts-roster.ts), on the same terms as `rosterLore`. */
  ttsLore: boolean | null;
  /** The bot's own note (`omni.nexus.note.character`, services/character-note.ts) as its lorebook entry holds it ('' with none), on the same terms as `rosterLore`. */
  noteLore: string | null;
}
const REUSE_MS = 2000;
const SLOW_MS = 100;
const object = (v: unknown): Row | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Row : null;
let inFlight: { host: unknown; lore: boolean; roster: boolean; rows: Promise<DirectoryCharacter[] | null> } | null = null;
// Tied to the host object: a reloaded plugin (or a swapped test host) starts over.
let done: { host: unknown; at: number; lore: boolean; roster: boolean; rows: DirectoryCharacter[] } | null = null;

function project(list: unknown[], lore: boolean, roster: boolean): DirectoryCharacter[] {
  return list.map((value, index) => {
    const c = object(value) || {};
    const chats = (Array.isArray(c.chats) ? c.chats : []).map((raw, at) => {
      const chat = object(raw) || {};
      return { index: at, id: String(chat.id ?? ''), chatId: String(chat.chatId ?? ''), name: String(chat.name ?? ''), modules: chat.modules, omniLore: lore ? omniLoreOf(chat) : null,
        ownData: lore && omniLoreOf(chat) ? (chat.localLore as unknown[]).filter(entry => object(entry)?.comment === 'omni.nexus.data') : null };
    });
    return { index, chaId: String(c.chaId ?? ''), id: String(c.id ?? ''), name: String(c.name ?? ''), image: c.image, chatPage: c.chatPage, chats, additionalAssets: c.additionalAssets,
      rosterLore: roster && Array.isArray(c.globalLore) ? c.globalLore.filter(entry => object(entry)?.comment === 'omni.nexus.data.global') : null,
      ttsLore: roster && Array.isArray(c.globalLore) ? c.globalLore.some(entry => object(entry)?.comment === 'omni.nexus.tts') : null,
      noteLore: roster && Array.isArray(c.globalLore) ? String(object(c.globalLore.find(entry => object(entry)?.comment === 'omni.nexus.note.character'))?.content ?? '') : null };
  });
}

/** Null when the host cannot list characters (no getDatabase, or permission refused). */
export async function characterDirectory(opts: { fresh?: boolean; lore?: boolean; roster?: boolean } = {}): Promise<DirectoryCharacter[] | null> {
  const host = risuHost(), lore = opts.lore === true, roster = opts.roster === true;
  // A read that did not look at the lorebooks answers one that needs them only with "cannot say" (the reader then
  // reads those chats itself): never a second list of every bot for it.
  // Each bot's roster entry is another matter: its reader has nothing else to read it by but every bot whole, so a
  // list made without it does not answer for it.
  if (!opts.fresh && done && done.host === host && Date.now() - done.at < REUSE_MS && (!roster || done.roster)) return done.rows;
  if (inFlight && inFlight.host === host && (!roster || inFlight.roster)) return inFlight.rows;
  if (typeof host?.getDatabase !== 'function') return null;
  const at = Date.now();
  const read = (async () => {
    const db = await host.getDatabase!(['characters']);
    if (!Array.isArray(db?.characters)) return null;
    const rows = project(db.characters as unknown[], lore, roster);
    // Logged only when slow: a fast host (PocketRisu) would flood the job's short event log.
    const ms = Date.now() - at;
    if (ms >= SLOW_MS) dbg('host.characters', { ms, count: rows.length, chats: rows.reduce((n, r) => n + r.chats.length, 0) }, 'warn');
    done = { host, at: Date.now(), lore, roster, rows };
    return rows;
  })();
  inFlight = { host, lore, roster, rows: read };
  try { return await read; }
  finally { if (inFlight?.rows === read) inFlight = null; }
}

/**
 * True when the next plain read would reuse a finished one. Only then may a lookup that
 * finds nothing read again: a miss in a read just made is final, so no lookup ever costs
 * more host reads than it did before the directory existed.
 */
export function directoryWarm(): boolean {
  return !!done && done.host === risuHost() && Date.now() - done.at < REUSE_MS;
}

/** For tests and for code that just changed the character list itself. */
export function forgetCharacterDirectory(): void { done = null; }
