import { risuHost } from '../core/host';
import { onViewerUncovered, viewerCovering } from './viewer-presence';

/** A replacement at the same size still invalidates the viewer's marker and scroll hooks. */
export interface ChatScreen { present: boolean; left: number; top: number; width: number; height: number; drawn: number }
type Listener = (screen: ChatScreen) => void;

const listeners = new Set<Listener>();
const navigation = new Set<() => void>();
let structureChanged = false;
let doc: SafeDocument | null = null, screen: SafeElement | null = null;
let last: ChatScreen | null = null, soonTimer: ReturnType<typeof setTimeout> | undefined;
let checking: Promise<void> | null = null, stopSignals: (() => void) | undefined;
let observer: SafeMutationObserver | undefined, epoch = 0, pending = false;
let drawn = 0;
const pageHidden = () => typeof document !== 'undefined' && document.hidden;

async function release(value: unknown): Promise<void> {
  if (!value || typeof value !== 'object') return;
  const free = Reflect.get(value, 'release');
  if (typeof free === 'function') try { await free.call(value); } catch { /* host closed */ }
}
async function disconnect(watch?: SafeMutationObserver): Promise<void> {
  if (!watch) return;
  try {
    const stop = Reflect.get(watch, 'disconnect');
    if (typeof stop === 'function') await stop.call(watch);
  } catch { /* host closed */ }
  await release(watch);
}
const box = async (node: SafeElement | null) => node ? node.getBoundingClientRect().catch(() => null) : null;
const shown = (r: { width: number; height: number } | null) => !!r && r.width > 0 && r.height > 0;

// Watch the path to the screen, never the message subtree. In particular, streaming
// text, pictures loading, and virtualized rows must not all cross the bridge.
// With the chat unmounted, watch the application shell until it comes back.
async function observeLayout(root: SafeDocument, current: SafeElement | null, generation: number): Promise<void> {
  const host = risuHost();
  if (typeof host?.createMutationObserver !== 'function') return;
  let watch: SafeMutationObserver | undefined, parent: SafeElement | null = null;
  try {
    watch = await host.createMutationObserver(records => {
      for (const handle of Array.isArray(records) ? records : [records]) void release(handle);
      if (generation === epoch && observer === watch) {
        structureChanged = true;
        checkChatScreenSoon();
      }
    });
    if (current) {
      await watch.observe(current, { childList: true, attributes: true, attributeFilter: ['class','style','hidden'] });
      parent = await current.getParent();
    } else {
      parent = await root.querySelector('#app') ?? await root.querySelector('main') ?? await root.querySelector('body');
      if (!parent) return;
    }
    // Risu can replace <main> itself when entering settings. Its parent is the
    // one that receives that change, even when the old main stays intact.
    for (let i = 0; parent && i < 16 && generation === epoch; i++) {
      const outer = await parent.matches('body,#app');
      const shell = !current && i === 0;
      await watch.observe(parent, shell
        ? { childList: true, subtree: !await parent.matches('body') }
        : { childList: true, attributes: true, attributeFilter: ['class','style','hidden'] });
      if (outer) break;
      const prev = parent;
      parent = await prev.getParent();
      void release(prev);
    }
    if (generation !== epoch) return;
    const previous = observer;
    observer = watch;
    void disconnect(previous);
  } catch { /* Input and visibility events also work on older hosts. */ }
  finally {
    void release(parent);
    if (watch !== observer) void disconnect(watch);
  }
}

async function lookAtChatScreen(generation: number): Promise<void> {
  const root = doc ?? await risuHost()?.getRootDocument?.();
  if (!root || generation !== epoch) return;
  doc = root;
  let r = await box(screen);
  if (generation !== epoch) return;
  const old = screen;
  if (!shown(r)) {
    const replacement = await root.querySelector('.default-chat-screen');
    r = await box(replacement);
    if (generation !== epoch) { void release(replacement); return; }
    screen = replacement;
    if (old && old !== replacement) void release(old);
    if (old && shown(r)) drawn++;
  }
  const next: ChatScreen = shown(r)
    ? { present: true, left: Math.round(r!.left), top: Math.round(r!.top), width: Math.round(r!.width), height: Math.round(r!.height), drawn }
    : { present: false, left: 0, top: 0, width: 0, height: 0, drawn };
  if (!observer || !last || old !== screen || last.present !== next.present || (!screen && structureChanged)) {
    await observeLayout(root, screen, generation);
    if (generation !== epoch) return;
  }
  if (structureChanged) {
    structureChanged = false;
    if (next.present) for (const fn of navigation) { try { fn(); } catch { /* isolated listener */ } }
  }
  if (last && last.present === next.present && last.left === next.left && last.top === next.top && last.width === next.width && last.height === next.height && last.drawn === next.drawn) return;
  last = next;
  for (const fn of [...listeners]) { try { fn(next); } catch { /* one subscriber cannot block the others */ } }
}

function checkChatScreen(): void {
  if (!listeners.size || viewerCovering() || pageHidden()) return;
  if (checking) { pending = true; return; }
  const generation = epoch;
  checking = lookAtChatScreen(generation).catch(() => {}).finally(() => {
    if (generation !== epoch) return;
    checking = null;
    if (pending) { pending = false; checkChatScreen(); }
  });
}

function listen(): () => void {
  const wake = () => { clearTimeout(soonTimer); soonTimer = undefined; checkChatScreen(); };
  const uncovered = onViewerUncovered(wake);
  const visible = () => { if (!pageHidden()) wake(); };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visible);
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', checkChatScreenSoon);
    window.addEventListener('orientationchange', checkChatScreenSoon);
    window.addEventListener('pageshow', wake);
  }
  return () => {
    uncovered();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visible);
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', checkChatScreenSoon);
      window.removeEventListener('orientationchange', checkChatScreenSoon);
      window.removeEventListener('pageshow', wake);
    }
  };
}

export function watchChatScreen(fn: Listener): () => void {
  listeners.add(fn);
  if (last) queueMicrotask(() => { if (listeners.has(fn) && last) fn(last); });
  if (!stopSignals) {
    stopSignals = listen();
    checkChatScreen();
  }
  return () => {
    if (!listeners.delete(fn) || listeners.size) return;
    epoch++;
    checking = null; pending = false; structureChanged = false;
    clearTimeout(soonTimer); soonTimer = undefined;
    stopSignals?.(); stopSignals = undefined;
    void disconnect(observer); observer = undefined;
    last = null;
    const held = screen; screen = null; void release(held);
  };
}

// A chat switch can reuse the same screen at exactly the same size.
export function watchNavigation(fn: () => void): () => void {
  navigation.add(fn);
  const stop = watchChatScreen(() => {});
  return () => { navigation.delete(fn); stop(); };
}

// Screen geometry is already known here. No host read for clicks in ordinary chat content.
export function outsideChat(x: number, y: number): boolean {
  return !observer || !last?.present || !Number.isFinite(x) || !Number.isFinite(y) ||
    x < last.left || y < last.top || x >= last.left + last.width || y >= last.top + last.height;
}

export function checkChatScreenSoon(): void {
  if (!listeners.size || soonTimer || viewerCovering() || pageHidden()) return;
  soonTimer = setTimeout(() => { soonTimer = undefined; checkChatScreen(); }, 300);
}
