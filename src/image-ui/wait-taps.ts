import { illustrationsOn } from '../core/module-power';
import { bindChat, directInput, listenAt, pressAt } from '../services/host-input';
import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import { generateAllInlineWaits, generateInlineWait, type BulkWaitProgress } from '../services/inline-waits';
import { currentTtsContext } from '../services/tts-context';
import { getConfig } from '../services/context';
import { inlineWaitCount, subscribeInlineWaits } from '../storage/inline-wait-store';
import { hitHost, releaseHost, safeArray, type HostPoint } from '../tts-ui/host-utils';
import { focusTaps, noteFocusTap, omniWindowUp } from '../services/viewer-presence';
import { hideToast, showToast } from '../services/host-toasts';
import type { ToastCard } from '../domain/toast-lane';

/**
 * Pink waiting slots (streaming tags): a double tap generates that slot. Chat clicks are
 * watched while streaming tags are on (a waiting block lives in the message, from
 * this session or an earlier one) or an older stored slot waits, so a chat without
 * them pays nothing. The frozen UI's pointer pipeline is not touched.
 */
let installed = false;
/** Two taps on the same slot within this long count as one double tap. */
export const DOUBLE_TAP_MS = 450;
/** How far apart the two taps of a double tap may land. */
export const TAP_SLOP_PX = 32;
/** A press held this long on a pink slot makes every pink slot of its message. */
export const LONG_PRESS_MS = 1500;
/**
 * Only a finger still down this long is looked at. Looking on every touch measured each
 * pink slot through the bridge, on taps and scroll starts alike, and held up other
 * gestures (the double tap that opens an image full screen) on a phone.
 */
export const PRESS_LOOK_MS = 300;
/** A reply still arriving: its slots cannot be made yet, so a press shows nothing. */
const replyStreaming = (): boolean => { const live = Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__'); return typeof live === 'function' && !!live(); };
let synchronize: () => Promise<void> = async () => {};

/** Called once the chat is known with streaming tags on; boot itself reads nothing. */
export function syncWaitTaps(): Promise<void> { return synchronize(); }

/** What a slot's job needs to find its message, read when the slot is acted on. */
async function messageTarget(index: number) {
  const host = risuHost()!;
  const [context, charIndex, chatIndex] = await Promise.all([currentTtsContext({ chatOnly: true }), host.getCurrentCharacterIndex?.(), host.getCurrentChatIndex?.()]);
  const message = context.messages[index] as Record<string, unknown> | undefined;
  if (!message) return null;
  return { session_id: context.sessionId, character_id: context.characterId, chat_id: context.chatId,
    char_index: charIndex, chat_index: chatIndex, host_message_id: String(message.chatId || message.id || ''), message_index: index };
}
// The frozen UI owns the progress toast; it follows a slot's job like any other.
function track(sessionId: string, jobId: string): void {
  const follow = Reflect.get(globalThis, '__OMNI_TRACK_JOB__');
  if (typeof follow === 'function') follow(sessionId, jobId);
}
/**
 * Every pink slot of the message at `index`, from `waitId` down then from the top (none named: from the top), each
 * job followed by the frozen UI: a press held on a slot here, and 옴니 뷰어's 전체 생성. null when the message is gone.
 */
export async function makeMessageWaits(index: number, progress: (state: BulkWaitProgress) => void, waitId = ''): Promise<{ ok?: boolean; total?: unknown; error?: { message?: unknown } } | null> {
  const target = await messageTarget(index);
  if (!target) return null;
  const tracked = new Set<string>();
  return await generateAllInlineWaits({ ...target, wait_id: waitId }, state => {
    if (state.jobId && !tracked.has(state.jobId)) { tracked.add(state.jobId); track(target.session_id, state.jobId); }
    progress(state);
  }) as { ok?: boolean; total?: unknown; error?: { message?: unknown } };
}


export function installWaitTaps(): void {
  if (installed) return;
  installed = true;
  Reflect.set(globalThis, '__OMNI_WAIT_TAPS__', { sync: () => { void syncWaitTaps().catch(error => dbg('wait.taps.sync', { message: String(error) }, 'warn')); } });
  let doc: SafeDocument | null = null, busy = false, syncing: Promise<void> | null = null;
  let listeners: Array<[string, string]> = [];
  let directStop: (() => Promise<void>) | undefined;

  const slotAt = async (event: HostPoint, selector = '[data-inray-wait],[data-inray-spinner]'): Promise<{ id: string; index: number } | null> => {
    // A spinner whose job ended without it (kept shot) is tapped like a pink slot.
    const nodes = await safeArray(await doc!.querySelectorAll(selector));
    const owned: unknown[] = [...nodes];
    try {
      // Every slot measured at once: one after another, a long chat's slots cost a round trip each, in a row.
      const hits = await Promise.all(nodes.map(node => hitHost(node, event).catch(() => false)));
      const hit = nodes[hits.indexOf(true)];
      return hit ? await slotOf(hit) : null;
    } finally { for (const item of owned) await releaseHost(item); }
  };
  /**
   * The slot the browser gave the tap to (viewer-presence.ts, focusTaps): undefined when no slot is focused. Where
   * taps focus, a tap that focused none landed on something lying over the point, never on the slot beneath.
   */
  const focusedSlot = async (): Promise<{ id: string; index: number } | null | undefined> => {
    const node = await doc!.querySelector('[data-inray-wait]:focus,[data-inray-spinner]:focus');
    if (!node) return undefined;
    noteFocusTap();
    try { return await slotOf(node); } finally { await releaseHost(node); }
  };
  const slotOf = async (hit: SafeElement): Promise<{ id: string; index: number } | null> => {
    const owned: unknown[] = [];
    try {
      const id = /\bdata-inray-(?:wait|spinner)="([a-zA-Z0-9_-]{1,64})"/.exec(String(await hit.getOuterHTML()).split('>')[0] || '')?.[1];
      if (!id) return null;
      // The slot's message: only the matching wrapper's opening tag is read.
      let parent = await hit.getParent();
      for (let depth = 0; parent && depth < 16; depth++) {
        owned.push(parent);
        if (await parent.matches('.risu-chat')) {
          const html = await parent.getOuterHTML();
          const index = Number(/\bdata-chat-index="(\d+)"/.exec(html.slice(0, html.indexOf('>') + 1))?.[1] ?? NaN);
          return Number.isInteger(index) ? { id, index } : null;
        }
        parent = await parent.getParent();
      }
      return null;
    } finally { for (const item of owned) await releaseHost(item); }
  };

  // A card of the toast lane while a press is held and while its slots are made. Busy, it stands for the pictures it
  // starts: the lane does not show their own card beside it (each slot is a job of one picture).
  const say = (card: ToastCard, holdMs = 0): Promise<void> => showToast('wait', card, holdMs);
  const hush = (): Promise<void> => hideToast('wait');

  /**
   * A double tap on one slot makes it; a single tap (scrolling, a stray touch) never spends a request. Nor does it
   * cost a look at the page: every tap on the chat measured every pink slot to learn whether it was on one. The
   * first tap is only remembered (where, when); a second one near it in time and place is the one that looks, and
   * two taps that close together are on the same slot (a slot is far larger than TAP_SLOP_PX).
   */
  let last: { x: number; y: number; at: number; node?:SafeElement|string } | null = null, ignoreClickUntil = 0;
  const tap = async (event: HostPoint, node?:SafeElement, resolved?:{id:string;index:number}, now=Date.now()) => {
    if (busy || Date.now() < ignoreClickUntil) return;
    const first = last, key = resolved ? resolved.index+':'+resolved.id : node;
    if (!first || first.node !== key || Math.abs(now - first.at) > DOUBLE_TAP_MS || Math.hypot(event.clientX - first.x, event.clientY - first.y) > TAP_SLOP_PX) {
      last = { x: event.clientX, y: event.clientY, at: now, node:key };
      return;
    }
    last = null;
    const focused = resolved ?? (node ? await slotOf(node) : await focusedSlot());
    const slot = focused !== undefined ? focused : focusTaps() ? null : await slotAt(event);
    if (!slot) return;
    busy = true;
    try {
      const target = await messageTarget(slot.index);
      if (!target) return;
      const result = await generateInlineWait({ ...target, wait_id: slot.id });
      const row = result as { ok?: boolean; job_id?: unknown; error?: { message?: unknown } };
      if (!row.ok || !row.job_id) { dbg('wait.tap.refused', { message: String(row.error?.message || '') }, 'warn'); return; }
      track(target.session_id, String(row.job_id));
    } finally { busy = false; }
  };

  /**
   * 꾹 누르기: a press held on a pink slot for 1.5 s makes every pink slot of that message,
   * from the pressed one down, then from the top. A notice shows while it is held; a lift
   * or a scroll (the pointer is cancelled) before then is an ordinary tap.
   */
  let press: { timer?: ReturnType<typeof setTimeout>; fired: boolean; shown: boolean } | null = null;
  const down = (event: HostPoint, node?:SafeElement, at=Date.now()) => {
    if (busy || (event.button ?? 0) !== 0 || replyStreaming()) return;
    const held: { timer?: ReturnType<typeof setTimeout>; fired: boolean; shown: boolean } = { fired: false, shown: false };
    press = held;
    // Nothing is asked of the page until the finger has stayed: a tap or a scroll is gone by then.
    held.timer = setTimeout(() => { void (async () => {
      if (press !== held || replyStreaming()) return;
      const slot = node ? (await node.matches('[data-inray-wait]') ? await slotOf(node) : null) : await slotAt(event, '[data-inray-wait]');
      if (press !== held) return;
      if (!slot) { press = null; return; }
      held.shown = true;
      void say({ title: '계속 누르면 이 답장의 분홍 칸을 다 그려요', tone: 'info' });
      held.timer = setTimeout(() => {
        if (press !== held) return;
        held.fired = true; ignoreClickUntil = Date.now() + 1000;
        void makeAll(slot).catch(error => { void say({ title: '분홍 칸을 그리지 못했어요', detail: String((error as Error)?.message || error), tone: 'error' }, 6000); });
      }, Math.max(0, LONG_PRESS_MS - (Date.now() - at)));
    })().catch(error => dbg('wait.press', { message: String(error) }, 'warn')); }, Math.max(0,PRESS_LOOK_MS-(Date.now()-at)));
  };
  const lift = () => {
    const held = press; press = null;
    if (held && !held.fired) { clearTimeout(held.timer); if (held.shown) void hush(); }
  };
  const makeAll = async (slot: { id: string; index: number }) => {
    let ended = false;
    const result = await makeMessageWaits(slot.index, state => {
      if (state.finished) {
        ended = true;
        if (state.stopped) void say({ title: `분홍 칸 ${state.made}개 그리고 멈췄어요`, detail: String(state.stopped), tone: 'warn' }, 6000);
        else void say({ title: `분홍 칸 ${state.made}개를 다 그렸어요`, tone: 'ok' }, 2500);
      } else void say({ title: `분홍 칸 그리는 중 · ${Math.min(state.done + 1, state.total)}번째 / ${state.total}개`, tone: 'busy', ratio: state.total ? state.done / state.total : null });
    }, slot.id);
    if (!result) { await hush(); return; }
    if (!result.ok) await say({ title: '분홍 칸을 그리지 못했어요', detail: String(result.error?.message || ''), tone: 'error' }, 6000);
    // The run is over when this returns: its last word (다 그렸어요, 멈췄어요) stays. A "starting" card here stood after
    // it with nothing left to end it.
    else if (!ended) await say({ title: `분홍 칸 ${Number(result.total)}개를 누른 칸부터 그려요`, tone: 'busy', ratio: 0 }, 4000);
  };

  const listen = async (type: string, fn: (event: HostPoint) => void) => { listeners.push([type, await doc!.addEventListener(type, fn)]); };
  synchronize = () => syncing ??= (async () => {
    const host = risuHost();
    if (!host?.getRootDocument) return;
    const waiting = illustrationsOn(getConfig().card) && (getConfig().card?.stream_timing === 'during' || getConfig().card?.stream_inline_tags === true || await inlineWaitCount() > 0);
    if (waiting && !listeners.length && !directStop) {
      doc ||= await host.getRootDocument();
      if (!doc) return;
      const report = (name: string) => (error: unknown) => dbg(name, { message: String(error) }, 'warn');
      // 옴니 뷰어 lies over the chat: its taps are not taps on a pink slot beneath.
      const underViewer = (event: HostPoint) => { const covers = Reflect.get(globalThis, '__OMNI_VIEWER_COVERS__'); return omniWindowUp() || (typeof covers === 'function' && !!covers(event.clientX, event.clientY)); };
      if(directInput()){
        directStop=bindChat('[data-inray-wait],[data-inray-spinner]',async node=>{
          const click=await listenAt(node,'click',e=>{if(!underViewer(e))return tap(e,node);});
          const press=await pressAt(doc!,node,e=>{if(!underViewer(e))down(e,node);},lift,lift);
          return async()=>{await Promise.all([click(),press()]);};
        },undefined,{
          async click(node,e){
            if(underViewer(e))return;
            const slot=await slotOf(node);
            if(slot)await tap(e,undefined,slot,e.nxDownAt);
          },
          async press(node,e,end){
            if(underViewer(e))return;
            down(e,node,e.nxDownAt);
            const held=press;
            await end;
            if(held && press===held)lift();
          }
        });
        return;
      }
      await listen('click', event => { if (!underViewer(event)) void tap(event).catch(report('wait.tap')); });
      await listen('pointerdown', event => { if (!underViewer(event)) down(event); });
      await listen('pointerup', lift);
      await listen('pointercancel', lift);
    } else if (!waiting && directStop) {
      await directStop(); directStop=undefined;
    } else if (!waiting && listeners.length && doc) {
      for (const [type, id] of listeners.splice(0)) await doc.removeEventListener(type, id);
    }
  })().finally(() => { syncing = null; });
  subscribeInlineWaits(() => { void synchronize().catch(error => dbg('wait.taps.sync', { message: String(error) }, 'warn')); });
}
