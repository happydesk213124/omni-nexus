import type { CharacterRecord, JobRequest } from '../core/types';
import { cleanText } from '../core/util/text';
import { filterTaggerContextMessages } from '../domain/chat-bake';
import { characterHasAppearance } from '../domain/character/tags';
import { castInTexts, orderCast } from '../domain/tagging/recent-cast';
import { openBotFor } from '../storage/current-bot';
import { hasCastHistory, rememberRecentCast, sessionDrawnCast, sessionRecentCast } from './session-author-note';

type History = { user?: string; recent: string[]; story: string[] | (() => string[]) };
const INITIAL_MESSAGES = 10;
type Message = { role?: unknown; data?: unknown };

// Only for ranking saved characters locally. Never append these messages to the tagger request.
export function liteHistory(rows: Message[], end = rows.length): History {
  const recent: string[] = [];
  const stop = Math.min(end, rows.length);
  let user: string | undefined;
  for (let i = stop - 1; i >= Math.max(stop - INITIAL_MESSAGES, 0); i--) {
    const row = rows[i];
    if (!row) continue;
    const text = String(row.data ?? '');
    if (row.role === 'user') user ??= text;
    else if (recent.length < 2 && ['char','assistant','bot'].includes(String(row.role))) recent.push(text);
    if (user !== undefined && recent.length === 2) break;
  }
  // Cached request scopes must not retain the entire conversation.
  const window = rows.slice(Math.max(0, stop - INITIAL_MESSAGES), stop);
  return { user, recent, story: () => window.map(row => String(row?.data ?? '')) };
}

export async function litePostHistory(request: JobRequest, noteId: string, reply: string): Promise<History> {
  // Manual regeneration can target an older reply. Ignore everything after it.
  const end = request.message_index;
  if (noteId && end != null && Number.isInteger(end) && end >= 0) {
    const bot = await openBotFor(noteId).catch(() => null);
    const index = bot?.chats.get(noteId);
    const chats = bot?.char.chats;
    const rows = index != null && Array.isArray(chats) ? chats[index]?.message : null;
    if (Array.isArray(rows)) return liteHistory(rows, end);
  }
  const messages = filterTaggerContextMessages(request.recent_messages, reply);
  return liteHistory(messages.map(({role,body}) => ({role,data:body})));
}

export async function selectLiteCast(roster: CharacterRecord[], noteId: string, note: unknown,
  history: History, reply: string, includeAll: boolean, limit = 10): Promise<CharacterRecord[]> {
  if (!roster.length) return [];
  const remembered = noteId ? await sessionRecentCast(noteId) : [];
  const drawn = sessionDrawnCast(note);
  const initial = hasCastHistory(noteId) || drawn.size ? []
    : (typeof history.story === 'function' ? history.story() : history.story).slice(-INITIAL_MESSAGES).reverse();
  const named = castInTexts([reply, history.user || '', ...history.recent.slice(0, 2), ...initial], roster);
  const ordered = orderCast(roster, named, remembered);
  const here = new Set([...named, ...remembered, ...drawn]);
  const id = (c: CharacterRecord) => cleanText(c.id || c.name, 200);
  const cast = [...ordered.filter(c => c.persona_active), ...ordered.filter(c => !c.persona_active && here.has(id(c)))];
  // Sending extra saved looks must never make an absent person part of the story.
  if (noteId) rememberRecentCast(noteId, cast.map(id));
  if (includeAll && cast.length < limit) {
    for (const person of ordered) {
      if (!person.persona_active && !here.has(id(person)) && characterHasAppearance(person)) cast.push(person);
      if (cast.length >= limit) break;
    }
  }
  return cast.slice(0, limit);
}
