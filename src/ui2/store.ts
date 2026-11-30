/**
 * Reading and writing settings for the 2.0 window. Values come from the frozen UI's live settings object and go
 * back through its own save (`pe`, a PUT of the patch), so there is one writer and one confirmed baseline.
 *
 * The frozen UI also saves whatever its mounted tab's form holds when the window closes or the tab changes
 * (it reads the DOM and writes what differs from its baseline). A tab left mounted under the 2.0 window would
 * write its old values back over these saves: embed.ts keeps it on a tab with no form while 2.0 pages show.
 */
type Tree = { [key: string]: unknown };
interface Actions {
  config?: () => Tree | undefined;
  save?: (patch: Tree) => Promise<void>;
  request?: (path: string, body?: unknown) => Promise<Tree>;
}

export const actions = (): Actions | undefined => Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as Actions | undefined;

/** What the reader just set, shown until the save comes back (a slow save must not flip the switch back). */
const draft = new Map<string, unknown>();
let failed: ((path: string, error: unknown) => void) | undefined;
export function onSaveError(report: (path: string, error: unknown) => void): void { failed = report; }

export function read(path: string): unknown {
  if (draft.has(path)) return draft.get(path);
  let node: unknown = actions()?.config?.();
  for (const key of path.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Tree)[key];
  }
  return node;
}

function patchOf(path: string, value: unknown): Tree {
  const keys = path.split('.');
  const patch: Tree = {};
  let node = patch;
  keys.forEach((key, at) => {
    if (at === keys.length - 1) node[key] = value;
    else node = (node[key] = {}) as Tree;
  });
  return patch;
}

export async function write(path: string, value: unknown): Promise<boolean> {
  draft.set(path, value);
  try {
    const save = actions()?.save;
    if (!save) throw new Error('settings are not ready');
    await save(patchOf(path, value));
    return true;
  } catch (error) {
    failed?.(path, error);
    return false;
  } finally {
    if (draft.get(path) === value) draft.delete(path);
  }
}
