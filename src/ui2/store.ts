import { emotionData, emotionReady, loadEmotionData, subscribeEmotion, updateEmotionSettings } from '../storage/emotion-store';
import { loadSoundData, soundData, soundReady, subscribeSound, updateSoundSettings } from '../storage/sound-store';
import { loadTtsData, subscribeTts, ttsData, updateTtsSettings } from '../storage/tts-store';
import { loadViewerPrefs, saveViewerPrefs, subscribeViewerPrefs, viewerPrefs } from '../storage/viewer-prefs';

/**
 * Reading and writing settings for the 2.0 window. A path names its store: `card.x` / `nai.x` / `llm.x` are the
 * plugin's settings, `tts:x` the voice settings, `snd:x` music and effects, `view:x` the viewer's, `emo:x` expression pictures.
 *
 * Plugin settings come from the frozen UI's live settings object and go back through its own save (`pe`, a PUT
 * of the patch), so there is one writer and one confirmed baseline. The frozen UI also saves whatever its mounted
 * tab's form holds when the window closes or the tab changes (it reads the DOM and writes what differs from its
 * baseline). A tab left mounted under the 2.0 window would write its old values back over these saves: embed.ts
 * keeps it on a tab with no form while 2.0 pages show.
 */
type Tree = { [key: string]: unknown };
interface Actions {
  config?: () => Tree | undefined;
  save?: (patch: Tree) => Promise<void>;
  request?: (path: string, body?: unknown, timeout?: number) => Promise<Tree>;
  flush?: () => Promise<void>;
  reload?: () => Promise<void>;
  /** The chat and bot the settings are open on: whose roster the character list is. */
  characterTarget?: () => { session_id: string; character_id: string };
  /** Puts every floating window back where it starts. */
  resetWindows?: () => Promise<void>;
  /** Opens the floating viewer in front. */
  openViewer?: () => Promise<void>;
  /** Draws for the last reply of the open chat, as the 1.x dashboard's button did. */
  runNow?: () => Promise<void>;
}

export const actions = (): Actions | undefined => Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as Actions | undefined;

/** The stores the sound and viewer screens keep on the device, each with its own save. */
const SIDE: Record<string, { get: () => Tree | undefined; set: (patch: Tree) => Promise<void> }> = {
  tts: { get: () => { try { return ttsData().settings as unknown as Tree; } catch { return undefined; } }, set: patch => updateTtsSettings(patch) },
  snd: { get: () => (soundReady() ? soundData().settings as unknown as Tree : undefined), set: patch => updateSoundSettings(patch) },
  view: { get: () => viewerPrefs() as unknown as Tree, set: patch => saveViewerPrefs(patch) },
  emo: { get: () => (emotionReady() ? emotionData().settings as unknown as Tree : undefined), set: patch => updateEmotionSettings(patch) },
};
/** A store kept by another module of the window (the prompt texts): same paths, same saves. */
export function addStore(name: string, store: { get: () => Tree | undefined; set: (patch: Tree) => Promise<void> }): void { SIDE[name] = store; }
const split = (path: string): [store: string, keys: string[]] => {
  const at = path.indexOf(':');
  return at < 0 ? ['', path.split('.')] : [path.slice(0, at), path.slice(at + 1).split('.')];
};

/** Reads the side stores once and tells the window when any of them changes (another screen or a module may write them). */
let watching = false;
export function watchStores(changed: () => void): void {
  if (watching) return;
  watching = true;
  for (const subscribe of [subscribeTts, subscribeSound, subscribeViewerPrefs, subscribeEmotion]) subscribe(changed);
  void Promise.allSettled([loadTtsData(), loadSoundData(), loadViewerPrefs(), loadEmotionData()]).then(changed);
}

/** What the reader just set, shown until the save comes back (a slow save must not flip the switch back). */
const draft = new Map<string, unknown>();
let failed: ((error: unknown) => void) | undefined;
export function onSaveError(tell: (error: unknown) => void): void { failed = tell; }
export function report(error: unknown): void { failed?.(error); }

export function read(path: string): unknown {
  if (draft.has(path)) return draft.get(path);
  const [store, keys] = split(path);
  let node: unknown = store ? SIDE[store]?.get() : actions()?.config?.();
  for (const key of keys) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Tree)[key];
  }
  return node;
}

/** One save per store for several paths: a row that is two keys saves them together. */
export async function writeMany(values: Record<string, unknown>): Promise<boolean> {
  const patches = new Map<string, Tree>();
  for (const [path, value] of Object.entries(values)) {
    const [store, keys] = split(path);
    draft.set(path, value);
    let node = patches.get(store);
    if (!node) patches.set(store, node = {});
    // A side store's save replaces a top-level field whole: a nested field goes with its siblings as they are now,
    // at every depth (`tts:translation.llm.model` carries the rest of `translation` and the rest of `llm`).
    let now: unknown = store ? SIDE[store]?.get() : undefined;
    keys.forEach((key, at) => {
      if (at === keys.length - 1) { node![key] = value; return; }
      now = now && typeof now === 'object' ? (now as Tree)[key] : undefined;
      node = (node![key] ||= { ...(now && typeof now === 'object' ? now as Tree : {}) }) as Tree;
    });
  }
  try {
    for (const [store, patch] of patches) {
      if (store) { await SIDE[store]!.set(patch); continue; }
      const save = actions()?.save;
      if (!save) throw new Error('settings are not ready');
      await save(patch);
    }
    return true;
  } catch (error) {
    failed?.(error);
    return false;
  } finally {
    for (const [path, value] of Object.entries(values)) if (draft.get(path) === value) draft.delete(path);
  }
}

export const write = (path: string, value: unknown): Promise<boolean> => writeMany({ [path]: value });
