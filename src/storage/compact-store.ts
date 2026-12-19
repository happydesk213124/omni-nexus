import { zlibSync, unzlibSync } from 'fflate/browser';
import { base64ToBytes, bytesToBase64 } from '../core/util/bytes';
import { getDeviceStore, psSet } from './device-store';

type Row = Record<string, unknown>;
type Part = { key: string; json: string; size: number };
type Manifest = { omniParts: 1; refs: [string, string][] };
export type Savings = { before: number; after: number; count: number };
export const emptySavings = (): Savings => ({ before: 0, after: 0, count: 0 });
const encoder = new TextEncoder();
const size = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;
const isRow = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x);
const invalid = () => new Error('저장 데이터 검증에 실패했어요. 다시 불러온 뒤 확인해 주세요.');
const encode = (json: string): string => {
  const bytes = encoder.encode(json);
  if (bytes.length > 512) {
    const packed = 'z' + bytesToBase64(zlibSync(bytes, { level: 1 }));
    if (packed.length < bytes.length) return packed;
  }
  return 'j' + json;
};
function decode(raw: unknown): string {
  if (typeof raw !== 'string') throw invalid();
  if (raw.startsWith('j')) return raw.slice(1);
  if (!raw.startsWith('z')) throw invalid();
  return new TextDecoder('utf-8', { fatal: true }).decode(unzlibSync(base64ToBytes(raw.slice(1))));
}

// A legacy row may put costume before or after registered. The loader
// normalizes that order, which should not force a rewrite of every other bot.
function sameFaces(left: string, right: string): boolean {
  const a = JSON.parse(left) as Row[], b = JSON.parse(right) as Row[];
  return a.length === b.length && a.every((item, i) => {
    const other = b[i]!;
    return Object.keys(item).length === Object.keys(other).length && Object.keys(item).every(k => item[k] === other[k]);
  });
}

// Keep the original root key as the commit point. Immutable parts are read back before
// switching it, so a failed copy cannot strand the original record.
export function compactStore(root: string, mode: 'faces' | 'tts' | 'bot' = 'bot') {
  const prefix = root + '.part.';
  let loaded = false;
  let parts: Map<string, Part> | undefined;
  let tail = Promise.resolve();
  function queue<T>(job: () => Promise<T>): Promise<T> {
    const result = tail.then(job);
    tail = result.then(() => {}, () => {});
    return result;
  }
  function split(row: Row): Map<string, string> {
    const entries = new Map<string, string>();
    if (mode === 'bot') {
      entries.set('common', JSON.stringify(row));
      return entries;
    }
    const common: Row = Object.create(null);
    for (const [field, value] of Object.entries(row)) {
      if (mode === 'faces' && field === 'made' && Array.isArray(value)) {
        const groups = new Map<string, unknown[]>();
        for (const item of value) {
          if (!isRow(item) || typeof item.bot !== 'string') throw invalid();
          let list = groups.get(item.bot);
          if (!list) groups.set(item.bot, list = []);
          list.push(item);
        }
        // Interleaving between bots has no effect on selection. Keep the original
        // order as well, including repeated names and the newest linked owner.
        const ids = new Map([...groups.keys()].map((bot, i) => [bot, i]));
        entries.set('order', JSON.stringify(value.map(item => ids.get(item.bot))));
        for (const [bot, list] of groups) entries.set('bot:' + bot, JSON.stringify(list));
      } else if (Array.isArray(value) || field === 'settings' || field === 'seen') {
        entries.set('field:' + field, JSON.stringify(value));
      } else common[field] = value;
    }
    if (Object.keys(common).length) entries.set('common', JSON.stringify(common));
    return entries;
  }
  function combine(map: Map<string, Part>): Row {
    const row: Row = Object.create(null), groups: unknown[][] = [];
    for (const [name, part] of map) {
      const value = JSON.parse(part.json);
      if (name === 'common') Object.assign(row, value);
      else if (name.startsWith('field:')) row[name.slice(6)] = value;
      else if (name.startsWith('bot:') && Array.isArray(value)) groups.push(value);
      else if (name !== 'order') throw invalid();
    }
    const order = map.get('order');
    if (order) {
      const offsets = groups.map(() => 0);
      row.made = JSON.parse(order.json).map((i: number) => {
        const item = groups[i]?.[offsets[i]!];
        if (!item) throw invalid();
        offsets[i] = offsets[i]! + 1;
        return item;
      });
      if (groups.some((items, i) => items.length !== offsets[i])) throw invalid();
    } else if (groups.length) throw invalid();
    return row;
  }
  async function read(raw: unknown): Promise<unknown> {
    if (!isRow(raw) || raw.omniParts !== 1) { parts = undefined; loaded = true; return raw; }
    if (!Array.isArray(raw.refs) || !raw.refs.length) throw invalid();
    const { api } = await getDeviceStore();
    const found = new Map<string, Part>();
    for (let i = 0; i < raw.refs.length; i += 6) {
      const batch = await Promise.all(raw.refs.slice(i, i + 6).map(async (ref: unknown) => {
        if (!Array.isArray(ref) || typeof ref[0] !== 'string' || typeof ref[1] !== 'string' ||
            !ref[1].startsWith(prefix)) throw invalid();
        const stored = await api.getItem(ref[1]);
        return [ref[0], { key: ref[1], json: decode(stored), size: size(stored) }] as const;
      }));
      for (const [name, part] of batch) {
        if (found.has(name)) throw invalid();
        found.set(name, part);
      }
    }
    const row = combine(found);
    loaded = true;
    parts = found;
    return row;
  }
  async function commit(entries: Map<string, string>, migration?: { original: unknown; row: Row }): Promise<Savings> {
    const original = migration?.original;
    const { api } = await getDeviceStore();
    if (!api.removeItem) throw new Error('저장소에서 이전 기록을 정리할 수 없어요.');
    const next = new Map<string, Part>(), added: string[] = [];
    const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2);
    const manifest: Manifest = { omniParts: 1, refs: [] };
    let switched = false;
    try {
      for (const [name, json] of entries) {
        let part = parts?.get(name);
        if (part?.json !== json && !(part && mode === 'faces' && name.startsWith('bot:') && sameFaces(part.json, json))) {
          const key = prefix + stamp + '-' + next.size, packed = encode(json);
          if (migration && mode === 'bot' &&
              size({ omniParts: 1, refs: [[name, key]] }) + size(key) + size(packed) >= size(original)) return emptySavings();
          added.push(key);
          await api.setItem(key, packed);
          if (decode(await api.getItem(key)) !== json) throw invalid();
          part = { key, json, size: size(packed) };
        }
        next.set(name, part);
        manifest.refs.push([name, part.key]);
      }
      if (!added.length && parts?.size === next.size && [...parts.keys()].every((name, i) => manifest.refs[i]?.[0] === name)) return emptySavings();
      if (migration) {
        const { row } = migration;
        const restored = combine(next);
        if (Object.keys(row).length !== Object.keys(restored).length ||
            Object.keys(row).some(k => JSON.stringify(row[k]) !== JSON.stringify(restored[k]))) throw invalid();
        if (JSON.stringify(await api.getItem(root)) !== JSON.stringify(original)) throw invalid();
      }
      const previous = parts;
      // A failed acknowledgement may still mean a committed root. In that case
      // keep both generations until we know which one is active.
      switched = true;
      try {
        await psSet(root, manifest);
        if (JSON.stringify(await api.getItem(root)) !== JSON.stringify(manifest)) throw invalid();
      } catch (error) {
        const prior = original ?? { omniParts: 1, refs: [...previous ?? []].map(([name, p]) => [name, p.key]) };
        await api.setItem(root, prior);
        if (JSON.stringify(await api.getItem(root)) === JSON.stringify(prior)) switched = false;
        throw error;
      }
      parts = next;
      if (previous) for (const [name, old] of previous) {
        if (old.key !== next.get(name)?.key) await api.removeItem(old.key);
      }
      return { count: 1, before: original === undefined ? 0 : size(original),
        after: size(manifest) + [...next.values()].reduce((n, p) => n + p.size + size(p.key), 0) };
    } finally {
      if (!switched) for (const key of added) await Promise.resolve(api.removeItem(key)).catch(() => {});
    }
  }
  return {
    load: () => queue(async () => read(await (await getDeviceStore()).api.getItem(root))),
    // Capture the caller's mutable state now. No full deep copy on the split path.
    snapshot(value: object) {
      if (parts) {
        const entries = split(value as Row);
        return () => queue(async () => {
          if (!parts) throw invalid();
          await commit(entries);
        });
      }
      const copy = JSON.parse(JSON.stringify(value)) as Row;
      return () => queue(async () => {
        if (parts) await commit(split(copy));
        else await psSet(root, copy);
      });
    },
    save: (snapshot: object) => queue(async () => {
      if (!loaded) await read(await (await getDeviceStore()).api.getItem(root));
      if (parts) await commit(split(snapshot as Row));
      else await psSet(root, snapshot);
    }),
    optimize: () => queue(async () => {
      const raw = await (await getDeviceStore()).api.getItem(root);
      if (raw == null || raw === '') return emptySavings();
      const value = await read(raw);
      if (parts) return emptySavings();
      const row = typeof value === 'string' ? JSON.parse(value) : value;
      if (!isRow(row) || !Object.keys(row).length) throw invalid();
      return commit(split(row), { row, original: raw });
    }),
    remove: () => queue(async () => {
      const { api } = await getDeviceStore();
      if (!api.removeItem) throw invalid();
      if (!parts) await read(await api.getItem(root));
      await api.removeItem(root);
      if (await api.getItem(root) != null) throw invalid();
      if (parts) for (const part of parts.values()) await api.removeItem(part.key);
      parts = undefined;
    }),
    reset: () => { loaded = false; parts = undefined; },
  };
}

export function botParts(keyOf: (bot: string) => string) {
  const stores = new Map<string, ReturnType<typeof compactStore>>();
  const get = (bot: string) => {
    let store = stores.get(bot);
    if (!store) stores.set(bot, store = compactStore(keyOf(bot)));
    return store;
  };
  return {
    get, reset: () => stores.clear(),
    async optimize(bots: string[]) {
      const sum = emptySavings();
      for (const id of bots) {
        const item = await get(id).optimize();
        sum.before += item.before;
        sum.after += item.after;
        sum.count += item.count;
      }
      return sum;
    },
  };
}
