import { FOLDERS_KEY } from '../core/constants';
import { normalizeFolderData, type FolderData } from '../domain/character/folders';
import { psGet, psSet } from './device-store';

/**
 * 폴더 as they are kept (`onx_folders`, plugin storage): read once, then held, and written whole. Here rather than in
 * services/folders because the roster storage reads it too: which of a bot's people are written to plugin storage is
 * said by the 대시보드's choice and by each folder's (`rosterStore`, a folder's `store`).
 */
let cache: FolderData | null = null;
let writes: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

export async function loadFolderData(): Promise<FolderData> { return cache ??= normalizeFolderData(await psGet(FOLDERS_KEY)); }
/** What was read, if anything was: for code that may not wait (a running job's ordered stretch). */
export function peekFolderData(): FolderData | null { return cache; }
/** Writes what `loadFolderData` handed out, as the caller changed it. One write after another. */
export function saveFolderData(): Promise<void> {
  const data = cache!;
  const done = writes.then(() => psSet(FOLDERS_KEY, data)).then(() => undefined);
  writes = done.catch(() => undefined);
  for (const listener of listeners) listener();
  return done;
}
export function onFolderDataChange(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** For tests: forget what was read. */
export function resetFolderDataCache(): void { cache = null; }
