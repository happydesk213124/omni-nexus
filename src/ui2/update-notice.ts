import { VERSION } from '../core/constants';
import { getDeviceStore, psSet } from '../storage/device-store';

const PROMPTS = 'omni.notice.2.2.1';
const STORAGE = 'omni.notice.2.2.4';
let pendingOrShown = false;

// Mark the displayed sheet once, covering X, backdrop, Back and all shortcuts.
export async function offerUpdateNotice(openAtHome: (includePrompts: boolean) => boolean): Promise<void> {
  const storage = VERSION === '2.2.4';
  if (pendingOrShown || (!storage && !['2.2.1', '2.2.2'].includes(VERSION))) return;
  pendingOrShown = true;
  const key = storage ? STORAGE : PROMPTS;
  let displayed = false;
  try {
    const { api } = await getDeviceStore();
    if (await api.getItem(key)) return;
    const includePrompts = !storage || !await api.getItem(PROMPTS);
    displayed = openAtHome(includePrompts);
    if (!displayed) { pendingOrShown = false; return; }
    await psSet(key, true);
    if (storage && includePrompts) await psSet(PROMPTS, true);
  } catch {
    // Retry a failed read on the next visit, but never repeat an open sheet this session.
    pendingOrShown = displayed;
  }
}
