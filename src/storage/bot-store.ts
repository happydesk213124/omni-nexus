import { botParts, type Savings } from './compact-store';
import { readBotIndex, psRemove, psSet } from './device-store';

/**
 * Something kept in plugin storage per bot, the way storage/roster-store keeps a bot's people: one key a bot
 * (`<name>_<bot id>`) and one list of the bots that have one (`<name>`), so a bot with nothing here costs no read of
 * its own. A change is that bot's key alone: never the bot (its chats go along with every write of it), never a
 * module (every module in Risu goes along with that).
 */
export interface BotStore<T> {
  /** The bots with something kept here. */
  optimize(): Promise<Savings>;
  bots(): Promise<string[]>;
  /** What is kept for a bot; null when nothing is. A copy: the caller may change it. */
  get(botId: string): Promise<T | null>;
  /** Changes what is kept for a bot, one change after another; null (or what `normalize` calls nothing) takes its key away. */
  update(botId: string, change: (kept: T | null) => T | null): Promise<void>;
  /** For tests: forget what was read. */
  reset(): void;
}

const object = (v: unknown): Record<string, unknown> | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;

/** `normalize`: a stored value (or one about to be) as it is kept, null when it holds nothing worth a key. */
export function botStore<T>(name: string, normalize: (raw: unknown) => T | null): BotStore<T> {
  let index: string[] | null = null;
  const held = new Map<string, T | null>();
  let writes: Promise<unknown> = Promise.resolve();
  const keyOf = (botId: string): string => `${name}_${botId}`;
  const records = botParts(keyOf);
  const bots = async (): Promise<string[]> => {
    if (index) return index;
    const raw = object(await readBotIndex(name));
    return index = [...new Set((Array.isArray(raw?.bots) ? raw.bots : []).map(String).filter(Boolean))];
  };
  const read = async (botId: string): Promise<T | null> => {
    if (!botId || !(await bots()).includes(botId)) return null;
    if (!held.has(botId)) held.set(botId, normalize(object(await records.get(botId).load())?.value));
    return held.get(botId) ?? null;
  };
  return {
    optimize: async () => records.optimize(await bots()),
    bots: async () => [...await bots()],
    get: async botId => { const kept = await read(botId); return kept === null ? null : structuredClone(kept); },
    update(botId, change) {
      const done = writes.then(async () => {
        if (!botId) return;
        const before = await read(botId), list = await bots();
        const keep = normalize(change(before === null ? null : structuredClone(before)));
        if (keep !== null) {
          if (JSON.stringify(keep) === JSON.stringify(before)) return;
          await records.get(botId).save({ version: 1, value: keep });
          held.set(botId, keep);
          if (!list.includes(botId)) { index = [...list, botId]; await psSet(name, { version: 1, bots: index }); }
        } else {
          held.set(botId, null);
          if (list.includes(botId)) {
            // The list first: a key left behind is only unread, a listed bot with no key reads as nothing kept.
            index = list.filter(id => id !== botId);
            if (index.length) await psSet(name, { version: 1, bots: index }); else await psRemove(name);
            await records.get(botId).remove();
          }
        }
      });
      writes = done.catch(() => undefined);
      return done;
    },
    reset() { records.reset(); index = null; held.clear(); },
  };
}
