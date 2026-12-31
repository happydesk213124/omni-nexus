import { risuHost } from '../core/host';
import { sessionIdHash, unifiedSessionIdForCharacter } from '../core/util/text';

/**
 * The bot open in Risu now, for reads that would otherwise look it up in the directory of every bot
 * (`getDatabase(['characters'])`: on upstream Risu every message of every chat) and then read it again.
 *
 * Nothing is kept for its own sake. One read serves whoever asks while it is under way. A job that read the bot (a
 * chat request building its tag state) holds it while the job runs, so the job's later reads of the same bot read
 * nothing; it is let go when the job ends, and at once by any write of a character or a chat (`forgetBots`), so
 * nothing read before a write is used after it. A reply holds it the same way from its request to its end
 * (`holdReplyBot`).
 *
 * Reads only. Writes keep finding their bot in the directory, which also refuses two bots with one id.
 */
type Row = Record<string, unknown>;
export interface Bot {
  char: Row;
  index: number;
  id: string;
  /** Every scope a read may name it by: its id, its unified scope, each chat's session id. */
  aliases: Set<string>;
  /** Each chat's index, by its session id. */
  chats: Map<string, number>;
}

const object = (v: unknown): Row | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Row : null;

/** A bot as read elsewhere (a whole character and its index), to hold for a job. Null when it is no bot. */
export function botFrom(value: unknown, index: number): Bot | null { return botOf(value, index); }

function botOf(value: unknown, index: number): Bot | null {
  const char = object(value), id = String(char?.chaId || char?.id || '');
  if (!char || !id || !Number.isInteger(index) || index < 0) return null;
  const chats = new Map<string, number>();
  (Array.isArray(char.chats) ? char.chats : []).forEach((chat, at) => {
    const chatId = String(object(chat)?.id || object(chat)?.chatId || '');
    if (chatId && chatId !== '__unified__') chats.set(`risu_${sessionIdHash(`${id}|${chatId}`)}`, at);
  });
  return { char, index, id, aliases: new Set([id, unifiedSessionIdForCharacter(id), ...chats.keys()]), chats };
}

let reading: Promise<Bot | null> | null = null;
// Who the open bot was at its last read (its index and names only, never its data): a scope naming someone else,
// with that bot still open, goes to the directory without a read of the open one.
let seen: (Omit<Bot, 'char'> & { host: ReturnType<typeof risuHost>; name: string }) | null = null;
function remember(bot: Bot): void {
  const { index, id, aliases, chats, char } = bot;
  seen = { host: risuHost(), index, id, aliases, chats, name: String(char.name || char.charName || '') };
}
/** A live scope the UI already had to read. Never retain its messages or assets. */
export function rememberLiveBot(character: unknown, index: number): void {
  const bot = botOf(character, index);
  if (bot) remember(bot);
}
const held = new Map<string, { bot: Bot; jobs: number }>();
/**
 * Scopes whose bot is kept while an image job runs. Such a job asks for its bot dozens of times (its roster nine
 * times over, the character note, the shots already made), and each answer was the whole bot again, every chat of
 * it. While a scope is held, the bot read for it is kept until a write (`forgetBots`), and the first read after
 * that write is kept in turn: one read per write, not one per question. A write never uses a kept bot: each reads
 * its bot from the host itself, right before writing.
 */
const holds = new Map<string, number>();
const kept = new Map<string, Bot>();
/** Counts writes of a bot or a chat: a read begun before one is not kept after it. */
let botWrites = 0;
const wanted = (bot: Bot): boolean => { for (const scope of holds.keys()) if (bot.aliases.has(scope)) return true; return false; };
/** When the read of a bot began (`botReadEpoch()`), for `keepBot`. */
export function botReadEpoch(): number { return botWrites; }
/** A bot just read from the host (the open one, or another by its index): kept when a job holds one of its scopes. */
export function keepBot(bot: Bot | null, epoch: number): void { if (bot && epoch === botWrites && wanted(bot)) kept.set(bot.id, bot); }
/**
 * Which stretch of held jobs this is (0 when none runs): what was read once for the jobs of one stretch is kept
 * for them (the shared roster too), and never carried into the next.
 */
let stretch = 0;
export function heldStretch(): number { return holds.size ? stretch : 0; }
/** Holds a scope's bot for a job; the returned call lets it go. */
export function holdBotScope(scope: string): () => void {
  if (!scope) return () => {};
  if (!holds.size) stretch++;
  holds.set(scope, (holds.get(scope) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (holds.get(scope) ?? 1) - 1;
    if (left > 0) holds.set(scope, left); else holds.delete(scope);
    for (const [id, bot] of kept) if (!wanted(bot)) kept.delete(id);
  };
}

/**
 * A reply holds its bot from the request that asks for it to the end of the work its end starts.
 *
 * A job held its bot only while it ran. Around one reply that was the bot read whole again and again: once to tell
 * the chat model who is registered, once more by the reply's first picture, and five times as the reply ended (each
 * step of that work came after a write, or after the last job had let go). On a bot of several long chats each of
 * those is tens of megabytes across the bridge.
 *
 * Held by the bot's id. It lasts until the reply is seen to end (`replyBotEnding`), then for as long as the work
 * that follows keeps saying it is at it (`replyBotBusy`), and a little longer. A reply never seen to end (stopped,
 * a host with no output event) lets go on its own. A write still drops what was read before it (`forgetBots`), and
 * a write never uses a held bot.
 */
const REPLY_CAP_MS = 180_000, REPLY_LINGER_MS = 6_000;
const replies = new Map<string, { release: () => void; timer: ReturnType<typeof setTimeout>; ending: boolean }>();
function armReply(scope: string, ending: boolean): void {
  const row = replies.get(scope);
  if (row) clearTimeout(row.timer);
  const release = row?.release ?? holdBotScope(scope);
  const timer = setTimeout(() => { if (replies.get(scope)?.timer === timer) { replies.delete(scope); release(); } }, ending ? REPLY_LINGER_MS : REPLY_CAP_MS);
  // Never what keeps a page or a test alive.
  (timer as { unref?: () => void }).unref?.();
  replies.set(scope, { release, timer, ending });
}
/** A reply was asked of this bot, or a picture of the reply being written began. */
export function holdReplyBot(botId: string): void { if (botId) armReply(botId, false); }
/** The reply was saved: what its end starts has a little while. Nothing for a bot no reply holds. */
export function replyBotEnding(botId: string): void { if (botId && replies.has(botId)) armReply(botId, true); }
/** Work of a reply is under way (a picture placed, a job over): one that has ended waits a little longer. */
export function replyBotBusy(botId: string): void { const row = botId ? replies.get(botId) : null; if (row) armReply(botId, row.ending); }
/**
 * A picture of a reply is over, the reply's last work with it: the bot is held a little longer for what that end
 * starts, whether or not the reply still held it (its pictures can take longer to draw than the reply to end).
 */
export function lingerReplyBot(botId: string): void { if (botId) armReply(botId, true); }
/** For tests, and a plugin unloading: every reply lets go now. */
export function releaseReplyBots(): void { for (const [scope, row] of replies) { clearTimeout(row.timer); replies.delete(scope); row.release(); } }

/** The open bot: one read for everyone asking while it is under way. Null when the host cannot say. */
export function readOpenBot(): Promise<Bot | null> {
  if (reading) return reading;
  const host = risuHost();
  if (typeof host?.getCurrentCharacterIndex !== 'function' || typeof host.getCharacterFromIndex !== 'function') return Promise.resolve(null);
  const job = async (): Promise<Bot | null> => {
    const index = Number(await host.getCurrentCharacterIndex!());
    if (!Number.isInteger(index) || index < 0) return null;
    const epoch = botWrites;
    const bot = botOf(await host.getCharacterFromIndex!(index), index);
    // Not after a write that came meanwhile: what it names may be older than the write.
    if (bot && reading === read && host === risuHost()) { remember(bot); keepBot(bot, epoch); }
    return bot;
  };
  const read: Promise<Bot | null> = job().finally(() => { if (reading === read) reading = null; });
  reading = read;
  return read;
}

/**
 * The bot read last, if the scope names it: its index and id only, no read. Its names are kept from that read (the id
 * is the bot's own, whatever index it has since), so it answers "whose roster is this" for a roster kept by id.
 */
export function seenBot(scope: string): { index: number; id: string } | null {
  return scope && seen?.aliases.has(scope) && seen.host === risuHost() ? { index: seen.index, id: seen.id } : null;
}

/** Read-only. A removed/reordered chat, busy bridge or changed bot requires normal scope resolution. */
export async function readKnownChat(sid?: string) {
  const host = risuHost(), last = seen, epoch = botWrites;
  if (!last || last.host !== host || !host?.getChatFromIndex || !host.getCurrentCharacterIndex) return null;
  if (sid !== undefined && !last.chats.has(sid)) return null;
  const indices = async () => Promise.all([host.getCurrentCharacterIndex!(),
    sid === undefined ? host.getCurrentChatIndex?.() : last.chats.get(sid)]);
  const [index, at] = await indices();
  if (index !== last.index || typeof at !== 'number' || !Number.isInteger(at) || at < 0) return null;
  const chat = object(await host.getChatFromIndex(index, at));
  const chatId = String(chat?.id || chat?.chatId || '');
  if (!chat || !chatId || chat._placeholder === true || chat._stub === true) return null;
  const sessionId = `risu_${sessionIdHash(`${last.id}|${chatId}`)}`;
  if (last.chats.get(sessionId) !== at || (sid !== undefined && sessionId !== sid)) return null;
  const [now, current] = await indices();
  if (now !== index || current !== at || epoch !== botWrites || seen !== last || host !== risuHost()) return null;
  return { charIndex: index, chatIndex: at, characterId: last.id, characterName: last.name, chatId, sessionId,
    unifiedSessionId: unifiedSessionIdForCharacter(last.id), chat, chatName: String(chat.name || chat.chatName || chat.title || `Chat ${at}`),
    liveChar: true, liveChat: true, unified: false };
}

/**
 * The open bot's lorebook alone (with the open chat's and the modules', as Risu gives them: no chat's messages, no
 * asset row), while the open bot is still at the index `bot` was read at: a small call each side of it says no other
 * bot was opened meanwhile. Null when this Risu cannot, or another bot is open.
 */
export async function openBotLore(bot: { index: number }): Promise<unknown[] | null> {
  const host = risuHost();
  if (typeof host?.getCurrentLorebookEntries !== 'function' || typeof host.getCurrentCharacterIndex !== 'function') return null;
  if (Number(await host.getCurrentCharacterIndex()) !== bot.index) return null;
  const entries = await host.getCurrentLorebookEntries();
  if (!Array.isArray(entries) || Number(await host.getCurrentCharacterIndex()) !== bot.index) return null;
  return entries;
}

/**
 * The open bot's id and index with no read of it: the bot read last, while it is still the one open (one small call,
 * as openBotFor asks it). Null before any read, or when another bot is open now.
 */
export async function openBotSeen(): Promise<{ index: number; id: string } | null> {
  const host = risuHost(), last = seen;
  if (!last || last.host !== host || typeof host?.getCurrentCharacterIndex !== 'function') return null;
  return Number(await host.getCurrentCharacterIndex()) === last.index ? { index: last.index, id: last.id } : null;
}

/** A bot a job holds, by any of its scopes; null when none is held for it. */
export function heldBot(scope: string): Bot | null {
  if (!scope) return null;
  for (const { bot } of held.values()) if (bot.aliases.has(scope)) return bot;
  for (const bot of kept.values()) if (bot.aliases.has(scope)) return bot;
  return null;
}

/**
 * The open bot if the scope names it: a held one at no cost; else the open bot is read (once for all asking).
 * Null for another bot's scope: the caller looks it up in the directory as before.
 */
export async function openBotFor(scope: string): Promise<Bot | null> {
  if (!scope) return null;
  const hit = heldBot(scope);
  if (hit) return hit;
  const host = risuHost();
  if (seen && seen.host === host && !seen.aliases.has(scope) && typeof host?.getCurrentCharacterIndex === 'function') {
    // Still the bot seen last (one small call): this scope is someone else's.
    if (Number(await host.getCurrentCharacterIndex()) === seen.index) return null;
  }
  const bot = await readOpenBot();
  return bot && bot.aliases.has(scope) ? bot : null;
}

/** Runs a job with a bot it read held for its own later reads (and anyone's meanwhile); let go when it ends. */
export async function holdBot<T>(bot: Bot | null, job: () => Promise<T>): Promise<T> {
  if (!bot) return job();
  const slot = held.get(bot.id) ?? { bot, jobs: 0 };
  slot.bot = bot; slot.jobs++; held.set(bot.id, slot);
  try { return await job(); }
  finally { if (--slot.jobs <= 0 && held.get(bot.id) === slot) held.delete(bot.id); }
}

/**
 * A chat was written by its index, by a writer that keeps the bots held (a bake: letting them go would read the
 * whole bot again after every picture). A bot held or kept takes the chat as it was written, so what is read off it
 * afterwards (the chat's note, its messages) is not the chat as it stood before the write. No read is made for it.
 */
export function noteChatWritten(index: number, chatIndex: number, chat: unknown): void {
  const next = object(chat);
  if (!next) return;
  for (const bot of [...kept.values(), ...[...held.values()].map(slot => slot.bot)]) {
    if (bot.index !== index || !Array.isArray(bot.char.chats)) continue;
    const old = object(bot.char.chats[chatIndex]);
    if (old && String(old.id || old.chatId || '') === String(next.id || next.chatId || '')) bot.char.chats[chatIndex] = next;
  }
}
/** A character or chat was written: what was read before it is not used again. */
export function forgetBots(): void {
  held.clear();
  kept.clear();
  botWrites++;
  reading = null;
}
