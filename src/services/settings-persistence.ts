import { illustrationsOn } from '../core/module-power';
import type { Settings } from '../core/types';
import { deepcopy } from '../core/util/object';
import { ensureInrayDisplayModule } from '../storage/inray-display-module';
import { messageControlsOf } from '../domain/message-controls';
import { slotRestSize } from '../domain/nai-meta/aspect';
import { ensureOmniHelperModule } from '../storage/omni-helper-module';
import { ensureInlineTagModule } from '../storage/inline-tag-module';
import { saveSettingsToStorage } from '../storage/settings-store';
import { configLock, getConfig } from './context';

type Waiting = { resolve: () => void; reject: (error: unknown) => void };
type Pending = { snapshot: Settings; verify: boolean; waiting: Waiting[] };
let pending: Pending | null = null;
let running = false;
let displayKey: string | undefined;
let helperEnabled: string | undefined;
let inlineKey: string | undefined;

/**
 * The streaming-tag module is written into Risu's database: every module read and written back, which froze the
 * window for a moment on a big library each time 그림 태그 만들기 was flipped. It is written after the flips stop
 * (the latest one only), and while the settings window is open, once it shuts (the module matters to the chat, not
 * to the window). A minute at most, then it is written anyway.
 */
let inlineTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleInlineModule(key: string, write: () => Promise<boolean>): void {
  clearTimeout(inlineTimer);
  const started = Date.now();
  const settingsOpen = (): boolean => { const open = Reflect.get(globalThis, '__OMNI_TTS_SETTINGS_OPEN__'); return typeof open === 'function' && !!open(); };
  const attempt = (): void => {
    if (inlineKey !== key) return;
    if (settingsOpen() && Date.now() - started < 60000) { inlineTimer = setTimeout(attempt, 1500); return; }
    void write().then(ok => { if (!ok && inlineKey === key) inlineKey = undefined; }, () => { if (inlineKey === key) inlineKey = undefined; });
  };
  inlineTimer = setTimeout(attempt, 1200);
}

function syncDisplay(snapshot: Settings): void {
  const card = snapshot.card;
  const scale = card?.inline_chat_scale_pct;
  const helper = illustrationsOn(card) && card.omni_helper_prompt === true;
  const rest = slotRestSize(snapshot.nai, Boolean(card.auto_aspect));
  const key = helper ? JSON.stringify([scale,rest]) : 'off';
  if (key !== helperEnabled) {
    helperEnabled = key;
    void ensureOmniHelperModule(helper,scale,rest).then(ok => {
      if (!ok && helperEnabled === key) helperEnabled = undefined;
    }, () => { if (helperEnabled === key) helperEnabled = undefined; });
  }
  const inline = illustrationsOn(card) && card.stream_inline_tags === true;
  // The scale only shapes the module's slots while it is on.
  const pending = card.stream_inline_autogen === false;
  // With 「자동 비율 조절」 off a slot is the size in the image settings, as its picture will be.

  const nextInline = inline ? JSON.stringify([true, scale, pending, rest]) : 'off';
  // Never used and still off: nothing to write, and no module read on the first save.
  if (inlineKey === undefined && !inline) inlineKey = nextInline;
  if (nextInline !== inlineKey) {
    inlineKey = nextInline;
    // Taps on waiting slots follow the switch.
    (Reflect.get(globalThis, '__OMNI_WAIT_TAPS__') as { sync?: () => void } | undefined)?.sync?.();
    scheduleInlineModule(nextInline, () => ensureInlineTagModule(inline, scale, pending, rest));
  }
  syncChatDisplay(snapshot);
}

// The live page hides the toolbar on power-off. Keep the module's rules and
// activation as they were, so a power cycle alone never reloads Display.
export function syncChatDisplay(snapshot: Settings): void {
  const card = snapshot.card;
  const folded = card.persist_chat_images_folded === true;
  const scale = card.inline_chat_scale_pct;
  const controls = messageControlsOf({ ...card, power: true });
  const key = JSON.stringify([folded, scale, controls, card.illustration_enabled !== false]);
  if (card.power === false) {
    displayKey ??= key;
    return;
  }
  if (key === displayKey) return;
  displayKey = key;
  // The picture size and the folded row are in the page's stylesheet too (image-ui/display-css).
  (Reflect.get(globalThis, '__OMNI_DISPLAY_CSS__') as { sync?: () => void } | undefined)?.sync?.();
  void ensureInrayDisplayModule(folded, scale, controls, 'settings').then(ok => {
    if (!ok && displayKey === key) displayKey = undefined;
  }, () => { if (displayKey === key) displayKey = undefined; });
}

/** At most one write and one latest snapshot wait behind the storage lock. */
export function persistSettingsSnapshot(verify: boolean): Promise<void> {
  const snapshot = deepcopy(getConfig());
  const result = new Promise<void>((resolve, reject) => {
    if (pending) {
      pending.snapshot = snapshot;
      pending.verify ||= verify;
      pending.waiting.push({ resolve, reject });
    } else pending = { snapshot, verify, waiting: [{ resolve, reject }] };
  });
  if (!running) {
    running = true;
    void drain();
  }
  return result;
}

async function drain(): Promise<void> {
  try {
    while (pending) {
      // Claim only after acquiring the lock, so edits during another write
      // replace a queued snapshot instead of building an unbounded backlog.
      await configLock.run(async () => {
        const batch = pending!;
        pending = null;
        try {
          await saveSettingsToStorage(batch.snapshot, { verify: batch.verify });
          syncDisplay(batch.snapshot);
          batch.waiting.forEach(waiter => waiter.resolve());
        } catch (error) {
          batch.waiting.forEach(waiter => waiter.reject(error));
        }
      });
    }
  } finally { running = false; }
}
