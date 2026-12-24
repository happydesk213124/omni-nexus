import { allowedPatch } from './module-power';
/**
 * Typed access to the Risu host object.
 *
 * The SDK declares `risuai` as a plain `const`, so touching it directly throws a
 * ReferenceError anywhere the plugin runs outside Risu — unit tests, the parity
 * harness, a stale host build. Every capability is also version-dependent: an
 * older Risu may not expose `getLocalPluginStorage`, `nativeFetch` or
 * `runLLMModel` at all.
 *
 * So all host access goes through here: one cast, in one file, and callers get
 * an optional value they are forced to narrow before use.
 */

/**
 * The host as we may actually find it: every member optional, plus room for
 * methods newer than our type definitions.
 */
export type RisuHost = Partial<RisuaiPluginAPI> & Record<string, unknown>;

export function risuHost(): RisuHost | undefined {
  const g = globalThis as { risuai?: RisuHost; Risuai?: RisuHost };
  return g.risuai ?? g.Risuai;
}

/**
 * Asks Risu for the data permission once, as the plugin starts. PocketRisu asks for it on the first write that needs
 * it, and when that is given it fails the write that was waiting ("다음 요청부터 적용"). That first write was often
 * the one putting a reply's finished pictures into its message, after an update changed the display module: the
 * pictures stayed in the gallery and the message went back to spinners, and a tap drew them again on the quota.
 * Asked here, the question comes before anything is written.
 */
let dataAsked: Promise<boolean> | undefined;
export function askDataPermission(): Promise<boolean> {
  const host = risuHost();
  if (typeof host?.requestPluginPermission !== 'function') return Promise.resolve(true);
  return dataAsked ??= Promise.resolve(host.requestPluginPermission('db')).then(Boolean, () => false);
}

/**
 * The Risu permissions this plugin works by, in the order they are asked: reading Risu's data, writing it, drawing
 * in Risu's own page, the request and reply hooks, the inlay storage. (Risu has three more, `provider`, `fetchLogs`
 * and `sendChat`: nothing here uses them, so they are never asked for.)
 *
 * Risu asks for each the first time a call needs it, and again after every plugin update (an answer is kept by the
 * plugin's code). Asked that way the question came in the middle of a reply: the inlay one behind the chat, with the
 * picture waiting on it for good; the write one failing the very write that was waiting. So all of them are asked
 * once, as the plugin starts, one after another; and 홈 › Risu 권한 asks them again and says which are missing.
 */
export const HOST_PERMISSIONS = ['db', 'dbWrite', 'mainDom', 'replacer', 'inlay'] as const;
export type HostPermission = typeof HOST_PERMISSIONS[number];
/** 'yes' / 'no' as Risu answered; 'none': nothing to ask here (a Risu with no such question, or with no inlay storage). */
export type PermissionState = 'yes' | 'no' | 'none';
const permissions = new Map<HostPermission, PermissionState>();
/** What Risu last answered for each (nothing for one not asked yet). */
export const hostPermissions = (): ReadonlyMap<HostPermission, PermissionState> => permissions;
/** One of them was refused: the plugin works without what it gives (홈's chip says so). */
export const hostPermissionMissing = (): boolean => [...permissions.values()].includes('no');

async function askPermission(name: HostPermission): Promise<PermissionState> {
  const host = risuHost();
  if (typeof host?.requestPluginPermission !== 'function') return 'none';
  if (name === 'inlay' && typeof host.createInlay !== 'function') return 'none';
  // The first of them rides the question asked at the very start, so a start does not ask it twice.
  const ask = name === 'db' && dataAsked ? dataAsked : Promise.resolve(host.requestPluginPermission(name)).then(Boolean, () => false);
  if (name === 'db') dataAsked = undefined;
  return await ask ? 'yes' : 'no';
}
let asking: Promise<ReadonlyMap<HostPermission, PermissionState>> | undefined;
let askingNow: HostPermission | null = null;
const watchers = new Set<() => void>();
const told = (): void => { for (const watcher of [...watchers]) try { watcher(); } catch { /* a screen that is gone */ } };
/** The one Risu is being asked about right now (its question may be on screen); null when nothing is being asked. */
export const hostPermissionAsking = (): HostPermission | null => askingNow;
/**
 * Asks Risu for every permission, one at a time (a Risu that has the answer says it without a question). The
 * answers are read anew: what was known is forgotten first. `onStep` as each is asked and answered. Two calls at
 * once are one asking, and both are told.
 */
export function askHostPermissions(onStep?: () => void): Promise<ReadonlyMap<HostPermission, PermissionState>> {
  if (onStep) watchers.add(onStep);
  if (asking) return asking;
  const task = (async () => {
    try {
      permissions.clear();
      for (const name of HOST_PERMISSIONS) {
        askingNow = name; told();
        permissions.set(name, await askPermission(name).catch(() => 'no' as const));
      }
      return permissions as ReadonlyMap<HostPermission, PermissionState>;
    } finally {
      // Over the moment the last answer is in (not a tick later, when a second asking would still ride this one).
      asking = undefined; askingNow = null; told(); watchers.clear();
    }
  })();
  // Every question is behind an await, so the asking cannot have ended before this line.
  asking = task;
  return task;
}

/** True when the host exposes a callable method of that name. */
export function hostHas(method: string): boolean {
  return typeof risuHost()?.[method] === 'function';
}

/**
 * Writes database keys (modules, the enabled list, personas). `setDatabaseLite` where the host has it: it assigns
 * the keys and no more. `setDatabase` also runs Risu's whole settings normaliser, which ends by marking every chat
 * of every bot as not streaming, so a module written while a reply streamed (a person registered from its first
 * block, the TTS module switched) told Risu, and our own "is it still streaming?" checks, that the reply was over.
 */
let databaseWrites = 0;
/** How many database writes we have made: what was read before the last one is older than it. */
export function hostDatabaseWrites(): number { return databaseWrites; }
export async function writeHostDatabase(patch: Record<string, unknown>): Promise<void> {
  patch = allowedPatch(patch);
  const host = risuHost();
  databaseWrites++;
  const lite = host?.setDatabaseLite, full = host?.setDatabase;
  if (typeof lite === 'function') { await lite.call(host, patch as never); return; }
  if (typeof full !== 'function') throw new Error('Risu database writing unavailable');
  await full.call(host, patch as never);
}
