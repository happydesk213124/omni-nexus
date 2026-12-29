import { botParts } from './compact-store';
import { readBotIndex, psRemove, psSet } from './device-store';

/**
 * A bot's people kept in plugin storage instead of in the bot (대시보드 › 캐릭터 목록 저장 위치, or a folder's own
 * choice). One key a bot (`onx_roster_store_<bot id>`), and one list of the bots that have one (`onx_roster_store`),
 * so a bot with nothing here costs no read of its own.
 *
 * `whole`: `rows` are the bot's whole roster, and its lorebook entry is not opened to read it (what that entry still
 * holds is an old copy). Without it `rows` win over the rows of the same id in the entry, which gives everyone else;
 * `gone` are ids deleted here whose old copy is still in that entry (it must not come back). `old` is what the rows
 * were before they were written back into the bot (kept, never read, until the user clears it).
 */
type Row = Record<string, unknown>;
export interface StoredRoster { rows: Row[]; gone: string[]; old?: Row[]; whole?: true }
export const ROSTER_STORE_INDEX = 'onx_roster_store';
export const rosterStoreKey = (botId: string): string => `onx_roster_store_${botId}`;

const records = botParts(rosterStoreKey);
export const optimizeRosters = async () => records.optimize(await bots());
const object = (v: unknown): Row | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Row : null;
let index: string[] | null = null;
const held = new Map<string, StoredRoster | null>();
let writes: Promise<unknown> = Promise.resolve();

async function bots(): Promise<string[]> {
  if (index) return index;
  const raw = object(await readBotIndex(ROSTER_STORE_INDEX));
  return index = [...new Set((Array.isArray(raw?.bots) ? raw.bots : []).map(String).filter(Boolean))];
}
/** The bots with rows kept here. */
export async function storedRosterBots(): Promise<string[]> { return [...await bots()]; }

function normalize(raw: unknown): StoredRoster | null {
  const data = object(raw);
  if (!data) return null;
  const rows = (Array.isArray(data.rows) ? data.rows : []).map(object).filter((row): row is Row => !!row && typeof row.id === 'string' && !!row.id);
  const gone = [...new Set((Array.isArray(data.gone) ? data.gone : []).map(String).filter(Boolean))];
  const old = (Array.isArray(data.old) ? data.old : []).map(object).filter((row): row is Row => !!row);
  return { rows, gone, ...(old.length ? { old } : {}), ...(data.whole === true ? { whole: true as const } : {}) };
}
/** What is kept for a bot; null when nothing is. A copy: the caller may change it and hand it back. */
async function cachedRoster(botId: string): Promise<StoredRoster | null> {
  if (!botId || !(await bots()).includes(botId)) return null;
  if (!held.has(botId)) held.set(botId, normalize(await records.get(botId).load()));
  return held.get(botId) ?? null;
}
export const wholeRoster = async (botId: string) => (await cachedRoster(botId))?.whole === true;
export async function storedRoster(botId: string, includeOld = true): Promise<StoredRoster | null> {
  const kept = await cachedRoster(botId);
  if (kept && !includeOld) return structuredClone({ ...kept, old: undefined });
  return kept ? structuredClone(kept) : null;
}
/** Replaces what is kept for a bot; null (or nothing left to keep) takes its key away. One write after another. */
export function saveStoredRoster(botId: string, next: StoredRoster | null): Promise<void> {
  const done = writes.then(async () => {
    const list = await bots(), keep = next && (next.rows.length || next.gone.length || next.old?.length || next.whole) ? structuredClone(next) : null;
    if (keep) {
      await records.get(botId).save({ version: 1, ...keep });
      if (!list.includes(botId)) {
        const bots = [...list, botId];
        await psSet(ROSTER_STORE_INDEX, { version: 1, bots });
        index = bots;
      }
      held.set(botId, keep);
    } else {
      held.set(botId, null);
      if (list.includes(botId)) {
        // The list first: a key left behind is only unread, a listed bot with no key reads as nothing kept.
        index = list.filter(id => id !== botId);
        if (index.length) await psSet(ROSTER_STORE_INDEX, { version: 1, bots: index }); else await psRemove(ROSTER_STORE_INDEX);
        await records.get(botId).remove();
      }
    }
  });
  writes = done.catch(() => undefined);
  return done;
}
/** For tests: forget what was read. */
export function resetRosterStoreCache(): void { records.reset(); index = null; held.clear(); }
