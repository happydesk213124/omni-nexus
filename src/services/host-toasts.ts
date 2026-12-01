import { risuHost } from '../core/host';
import { toastAnchorStyle } from '../ui-contract/viewer-core';
import { toastLaneHtml, visibleToasts, type ToastCard, type ToastChannel } from '../domain/toast-lane';

/**
 * The toast lane on the chat page (see domain/toast-lane.ts): one element in the page, painted whole when a card comes,
 * changes or goes (one or two bridge calls, never one per card). Its corner is the 진행 알림 › 자리 setting, which the
 * frozen UI keeps; it tells us through __OMNI_TOAST_ANCHOR__.
 *
 * The frozen UI's progress toast, its host toast, the voices' toast and the pink slots' notice all come here
 * (globalThis.__OMNI_TOASTS__ for the vendor code, `showToast` / `hideToast` for ours).
 */
const cards: Partial<Record<ToastChannel, ToastCard>> = {};
const timers = new Map<ToastChannel, ReturnType<typeof setTimeout>>();
let lane: SafeElement | null = null, mounting: Promise<SafeElement | null> | null = null;
let painted = '', placed = '', tail: Promise<void> = Promise.resolve(), dirty = false;

const anchor = (): unknown => { const read = Reflect.get(globalThis, '__OMNI_TOAST_ANCHOR__'); try { return typeof read === 'function' ? read() : 'tc'; } catch { return 'tc'; } };

async function mount(): Promise<SafeElement | null> {
  if (lane) return lane;
  return mounting ||= (async () => {
    const doc = (await risuHost()?.getRootDocument?.()) as SafeDocument | null | undefined;
    if (!doc) return null;
    const body = await doc.querySelector('body');
    if (!body) return null;
    const node = await doc.createElement('div');
    await node.setAttribute('x-omni-toasts', '1');
    await body.appendChild(node);
    lane = node;
    return node;
  })().finally(() => { mounting = null; });
}

/** Paints what the cards are now; calls that come while one is painting are folded into one more paint. */
function paint(): Promise<void> {
  dirty = true;
  return tail = tail.catch(() => {}).then(async () => {
    if (!dirty) return;
    dirty = false;
    const shown = visibleToasts(cards);
    if (!shown.length && !lane) return;
    const node = await mount();
    if (!node) return;
    const where = String(anchor());
    const html = toastLaneHtml(shown, where === 'bl' || where === 'br');
    // A little wider than the old chips: two lines of Korean fit without breaking a word.
    const style = toastAnchorStyle(where, { visible: shown.length > 0, pointerEvents: false, zIndex: 100000, insetPx: 16 }).replace('width:min(280px,92vw)', 'width:min(320px,calc(100vw - 24px))');
    if (html !== painted) { painted = html; await node.setInnerHTML(html); }
    if (style !== placed) { placed = style; await node.setStyleAttribute(style); }
  });
}

/** A card from `channel`, replacing its last one. With `ms` it goes by itself after that long. */
export function showToast(channel: ToastChannel, card: ToastCard, ms = 0): Promise<void> {
  clearTimeout(timers.get(channel));
  timers.delete(channel);
  cards[channel] = card;
  if (ms > 0) timers.set(channel, setTimeout(() => { timers.delete(channel); if (cards[channel] === card) void hideToast(channel); }, ms));
  return paint();
}
export function hideToast(channel: ToastChannel): Promise<void> {
  clearTimeout(timers.get(channel));
  timers.delete(channel);
  if (!cards[channel]) return tail;
  delete cards[channel];
  return paint();
}
/** The corner setting changed: the lane moves. */
export function replaceToasts(): Promise<void> { placed = ''; return paint(); }

/** The page is going (the plugin unloads): the lane with it. */
export async function disposeToasts(): Promise<void> {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  for (const key of Object.keys(cards) as ToastChannel[]) delete cards[key];
  await tail.catch(() => {});
  const node = lane;
  lane = null; painted = ''; placed = '';
  if (node) await node.remove().catch(() => {});
}

// A lane left by an earlier load of the plugin (a reload in the same page) goes before this one takes its place.
{
  const earlier = Reflect.get(globalThis, '__OMNI_TOASTS__') as { dispose?: () => Promise<void> } | undefined;
  void Promise.resolve(earlier?.dispose?.()).catch(() => {});
  Reflect.set(globalThis, '__OMNI_TOASTS__', { show: showToast, hide: hideToast, replace: replaceToasts, dispose: disposeToasts });
}
