import { illustrationsOn } from '../core/module-power';
import { bindChat, directInput, listenAt } from '../services/host-input';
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

let installed = false;
const selector = '[data-inray-make]';
type Slot = { id:string; index:number; all:boolean };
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
function track(sessionId: string, jobId: string, batch = false): void {
  const follow = Reflect.get(globalThis, '__OMNI_TRACK_JOB__');
  if (typeof follow === 'function') follow(sessionId, jobId, batch);
}
/**
 * Every pink slot of the message at `index`, from `waitId` down then from the top (none named: from the top), each
 * job followed by the frozen UI: the lower button here, and 옴니 뷰어's 전체 생성. null when the message is gone.
 */
export async function makeMessageWaits(index: number, progress: (state: BulkWaitProgress) => void, waitId = ''): Promise<{ ok?: boolean; total?: unknown; error?: { message?: unknown } } | null> {
  const target = await messageTarget(index);
  if (!target) return null;
  const tracked = new Set<string>();
  return await generateAllInlineWaits({ ...target, wait_id: waitId }, state => {
    if (state.jobId && !tracked.has(state.jobId)) { tracked.add(state.jobId); track(target.session_id, state.jobId, true); }
    if (state.finished && state.jobId) {
      const end = Reflect.get(globalThis, '__OMNI_WAIT_END__');
      if (typeof end === 'function') end(state.jobId, !state.stopped && state.total > 0 && state.made === state.total);
    }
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

  // Document-only hosts may have no focus on touch. Never pick a hidden action
  // or click through a panel on browsers where taps do transfer focus.
  const legacySlot = async (event:HostPoint):Promise<Slot|null> => {
    const focused = await doc!.querySelector(selector+':focus');
    if(focused){
      noteFocusTap();
      try{
        if(!event.clientX && !event.clientY || await hitHost(focused,event))return await slotOf(focused);
        return null;
      }finally{await releaseHost(focused);}
    }
    if(focusTaps())return null;
    const list = await doc!.querySelectorAll(selector);
    const nodes = await safeArray(list);
    try {
      const hits = await Promise.all(nodes.map(node=>hitHost(node,event).catch(()=>false)));
      const index=hits.indexOf(true);
      return index>=0 && index===hits.lastIndexOf(true)?await slotOf(nodes[index]!):null;
    } finally {await Promise.all([...nodes,list].map(releaseHost));}
  };
  const slotOf = async (hit:SafeElement):Promise<Slot|null> => {
    const owned:unknown[]=[];
    try {
      const attrs=String(await hit.getOuterHTML()).split('>')[0] || '';
      const id=/\bdata-inray-target="([a-zA-Z0-9_-]{1,64})"/.exec(attrs)?.[1];
      const mode=/\bdata-inray-make="(one|all)"/.exec(attrs)?.[1];
      if(!id || !mode)return null;
      // The slot's message: only the matching wrapper's opening tag is read.
      let parent = await hit.getParent();
      for (let depth = 0; parent && depth < 16; depth++) {
        owned.push(parent);
        if (await parent.matches('.risu-chat')) {
          const html = await parent.getOuterHTML();
          const index = Number(/\bdata-chat-index="(\d+)"/.exec(html.slice(0, html.indexOf('>') + 1))?.[1] ?? NaN);
          return Number.isInteger(index) ? { id, index, all:mode==="all" } : null;
        }
        parent = await parent.getParent();
      }
      return null;
    } finally { for (const item of owned) await releaseHost(item); }
  };

  const say = (card: ToastCard, holdMs = 0): Promise<void> => showToast('wait', card, holdMs);
  const hush = (): Promise<void> => hideToast('wait');

  const activate = async (event:HostPoint,node?:SafeElement) => {
    if(busy || !illustrationsOn(getConfig().card))return;
    busy=true;
    try {
      const slot=node?await slotOf(node):await legacySlot(event);
      if(!slot)return;
      if(slot.all)return await makeAll(slot);
      const target=await messageTarget(slot.index);
      if(!target)return;
      const result=await generateInlineWait({...target,wait_id:slot.id}) as {ok?:boolean;job_id?:unknown;error?:{message?:string}};
      if(result.ok && result.job_id)track(target.session_id,String(result.job_id));
      else if(result.error?.message)await say({title:result.error.message,tone:'info'},2600);
    }finally{busy=false;}
  };

  const makeAll = async (slot: { id: string; index: number }) => {
    let ended = false;
    const result = await makeMessageWaits(slot.index, state => {
      if (state.finished) {
        ended = true;
        if (state.stopped) void say({ title: `분홍 칸 ${state.made}개 그리고 멈췄어요`, detail: String(state.stopped), tone: 'warn' }, 6000);
        else if (state.made < state.total) void say({ title: `분홍 칸 ${state.total}개 중 ${state.made}개 저장`, detail: '남은 분홍 칸에서 다시 시도해 주세요.', tone: 'warn' }, 6000);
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
      const click=(node:SafeElement,event:HostPoint)=>{if(!underViewer(event))return activate(event,node);};
      if(directInput()){
        directStop=bindChat(selector,node=>listenAt(node,'click',e=>click(node,e)),undefined,{click});
        return;
      }
      await listen('click',event=>{if(!underViewer(event))void activate(event).catch(report('wait.click'));});
    } else if (!waiting && directStop) {
      await directStop(); directStop=undefined;
    } else if (!waiting && listeners.length && doc) {
      for (const [type, id] of listeners.splice(0)) await doc.removeEventListener(type, id);
    }
  })().finally(() => { syncing = null; });
  subscribeInlineWaits(() => { void synchronize().catch(error => dbg('wait.taps.sync', { message: String(error) }, 'warn')); });
}
