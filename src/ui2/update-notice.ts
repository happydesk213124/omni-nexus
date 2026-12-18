import { VERSION } from '../core/constants';
import { psGet, psSet } from '../storage/device-store';

const KEY = 'omni.notice.2.2.1';
let pendingOrShown = false;

// Mark the displayed sheet once, covering X, backdrop, Back and either shortcut.
export async function offerUpdateNotice(openAtHome: () => boolean): Promise<void> {
  if (!['2.2.1', '2.2.2'].includes(VERSION) || pendingOrShown) return;
  pendingOrShown = true;
  try {
    if (await psGet(KEY)) return;
    if (!openAtHome()) { pendingOrShown = false; return; }
    await psSet(KEY, true);
  } catch { /* Keep a storage failure from interrupting settings or reopening the sheet this session. */ }
}
