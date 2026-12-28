import { risuHost } from '../core/host';
import { safeList } from '../core/util/safe-list';
import { watchChatScreen } from './chat-screen-watch';
import { listenChatSurface, type ChatRoute } from './chat-input-surface';
import { onConfigChange } from './context';

type Point = {clientX:number; clientY:number; button?:number; buttons?:number; pointerId?:number; type?:string};
type Handler = (e:Point) => unknown;
type Stop = () => Promise<void>;
type Binder = (node:SafeElement) => Promise<Stop>;
const quiet = (error:unknown) => console.warn('[Omni] input',error);
const release = async (ref:unknown) => {
  if (ref && typeof ref === 'object') {
    const drop = Reflect.get(ref,'release');
    if (typeof drop === 'function') try { await drop.call(ref); } catch { /* closed host */ }
  }
};
const combine = (stops:Stop[]):Stop => async () => {
  await Promise.allSettled(stops.splice(0).map(stop=>stop()));
};
let direct = false, unsafe = false;
export const directInput = () => direct;
export const acceptInput = () => !unsafe;

// Older V3 builds actually register every element listener on document. A
// detached element must never receive a physical press. If it does, suppress
// the fan-out before ANY button can run, especially delete or regenerate.
export async function installHostInput(legacy:boolean):Promise<void> {
  if (legacy) return;
  const host = risuHost(), doc = await host?.getRootDocument?.();
  if (!doc || !host?.createMutationObserver || !doc.createElement) return;
  const sentinel = await doc.createElement('div');
  const stops:Stop[] = [];
  try {
    for (const type of ['pointerdown','click','pointerenter']) {
      const id = await sentinel.addEventListener(type,()=>{ unsafe=true; },true);
      if (id == null) throw Error('SafeElement listeners unavailable');
      stops.push(()=>sentinel.removeEventListener(type,id,true));
    }
    direct = true;
    const offSettings=onConfigChange(()=>{if(surface)void enqueue(async()=>{await surface?.sync();});});
    Reflect.set(globalThis,'__OMNI_INPUT__',{chat:bindChat,listen:listenAt,press:pressAt,accept:acceptInput});
    await host.onUnload?.(async()=>{
      unsafe=true;
      offSettings();
      stopScreen?.(); stopScreen=undefined;
      await enqueue(()=>mount(false,++generation));
      await combine(stops)(); await release(sentinel);
    });
  } catch (err) {
    if (!direct) { await combine(stops)(); await release(sentinel); }
    quiet(err);
  } finally { await release(doc); }
}

// Risu keeps listener IDs on the exact SafeElement handle used at bind time.
export async function listenAt(node:SafeElement,type:string,fn:Handler,capture=false):Promise<Stop> {
  let live = true;
  const id = await node.addEventListener(type,(event:Point)=>{
    if (!live || unsafe) return;
    try { void Promise.resolve(fn(event)).catch(quiet); } catch (err) { quiet(err); }
  },capture);
  return async()=>{
    if (!live) return;
    live=false;
    await node.removeEventListener(type,id,capture).catch(quiet);
  };
}

// A child callback runs before the same event bubbles to the surface. Pass
// the button identity up synchronously so the surface handles a gesture once.
export async function bindButtons(root:SafeElement,selector:string,names:readonly string[],type:string,identify:(name:string)=>void):Promise<Stop> {
  const list=await root.querySelectorAll(selector);
  const nodes=await safeList(list);
  await release(list);
  const stops:Stop[]=[];
  try {
    if(nodes.length!==names.length)throw Error('Button layout changed: '+selector);
    const bindings=await Promise.allSettled(nodes.map(async(node,i)=>{
      const stop=await listenAt(node,type,()=>identify(names[i]!));
      stops.push(stop);
    }));
    const failure=bindings.find(x=>x.status==='rejected');
    if(failure)throw failure.reason;
  } catch(error) {await combine(stops)();quiet(error);}
  return async()=>{await combine(stops)();await Promise.all(nodes.map(release));};
}

// Listen on the element for a fast tap too: it can finish before the remote
// document registration returns. Only a held pointer needs outside release.
export async function pressAt(doc:SafeDocument,node:SafeElement,down:Handler,up:Handler,cancel:Handler):Promise<Stop> {
  let active:Promise<Stop>[]|undefined, epoch=0;
  const finish = (fn:Handler,event:Point,press=epoch) => {
    const held=active;
    if(!held || press!==epoch)return;
    active=undefined;
    for(const binding of held) void binding.then(stop=>stop()).catch(quiet);
    return fn(event);
  };
  const lifts = (target:SafeElement,press?:number) => [
    listenAt(target,'pointerup',e=>finish(up,e,press),true),
    listenAt(target,'pointercancel',e=>finish(cancel,e,press),true),
  ];
  const stops=await Promise.all([...lifts(node),listenAt(node,'pointerdown',e=>{
    if(!active)active=lifts(doc,++epoch);
    return down(e);
  })]);
  return async()=>{finish(cancel,{clientX:0,clientY:0});await combine(stops)();};
}

type Selector = string | (() => string);
type ContentListener = (records:SafeClassArray<SafeMutationRecord> | null) => void | Promise<void>;
const contentListeners = new Set<ContentListener>();
interface Group {selector:Selector; mark:string; bind:Binder; rows:Map<SafeElement,{stop:Stop;id:string}>;route?:ChatRoute}
let surface:Awaited<ReturnType<typeof listenChatSurface>>|undefined;
export const sharedChatInput=()=>!!surface;
const groups = new Set<Group>();
let serial=0, generation=0, nodeId=0, lastChange=0;
const instance=Date.now().toString(36);
let stopScreen:(()=>void)|undefined, root:SafeElement|null=null;
let observer:SafeMutationObserver|undefined, scanTimer:ReturnType<typeof setTimeout>|undefined;
let sweepTimer:ReturnType<typeof setTimeout>|undefined;
let work=Promise.resolve();
function enqueue(fn:()=>Promise<void>) { work=work.then(fn).catch(quiet); return work; }

async function clear(group:Group,prune=false) {
  const rows=[...group.rows];
  const removed:string[]=[];
  for(let i=0;i<rows.length;i+=24)await Promise.all(rows.slice(i,i+24).map(async([node,{stop,id}])=>{
    if(prune && await node.matches('body *').catch(()=>false))return;
    group.rows.delete(node);
    await stop().catch(quiet);
    removed.push('['+group.mark+'="'+id+'"]');
    await node.setAttribute(group.mark,'').catch(()=>{});
    await release(node);
  }));
  // cloneNode retains the marker, not the listeners. Restore a replacement
  // even when the host copied its HTML verbatim, without rebinding live rows.
  if(prune && root && removed.length){
    const list=await root.querySelectorAll(removed.join(','));
    const clones=await safeList(list);
    await release(list);
    for(const node of clones){
      await node.setAttribute(group.mark,'');
      await release(node);
    }
    if(clones.length)await scan();
  }
}
async function scan() {
  if (!root || unsafe || surface) return;
  const screen=root, epoch=generation;
  const prefix=instance+'-'+epoch+'-';
  const pending = [...groups].flatMap(group => {
    const selector = typeof group.selector === 'string' ? group.selector : group.selector();
    return selector ? [{group, selector: ':is('+selector+'):not(['+group.mark+'^="'+prefix+'"])'}] : [];
  });
  if(!pending.length)return;
  const candidate=await screen.querySelector(pending.map(row=>row.selector).join(','));
  if(!candidate)return;
  await release(candidate);
  await Promise.all(pending.map(async ({group,selector})=>{
    const list=await screen.querySelectorAll(selector);
    const nodes=await safeList(list);
    await release(list);
    for(let i=0;i<nodes.length;i+=12)await Promise.all(nodes.slice(i,i+12).map(async node=>{
      if(unsafe || epoch!==generation || !groups.has(group)){await release(node);return;}
      try {
        const stop=await group.bind(node);
        const id=prefix+(++nodeId);
        group.rows.set(node,{stop,id});
        await node.setAttribute(group.mark,id);
      } catch(error) {
        const binding=group.rows.get(node);
        if(binding)await binding.stop().catch(quiet);
        group.rows.delete(node);await release(node);quiet(error);
      }
    }));
  }));
}
// Bind the first redraw immediately. Coalesce streaming bursts, and retire
// disconnected handles even when the last paragraph keeps changing.
function changed() {
  const now=Date.now();
  if(now-lastChange>140 && !scanTimer)void enqueue(scan);
  else if(!scanTimer)scanTimer=setTimeout(()=>{void enqueue(async()=>{scanTimer=undefined;await scan();});},80);
  lastChange=now;
  // Do not poll every old button for attachment during a stream of redraws.
  clearTimeout(sweepTimer);
  sweepTimer=setTimeout(()=>{void enqueue(async()=>{
    sweepTimer=undefined;
    for(const group of groups)await clear(group,true);
  });},1200);
}
async function mount(present:boolean,epoch:number) {
  if(epoch!==generation)return;
  clearTimeout(scanTimer);scanTimer=undefined;clearTimeout(sweepTimer);sweepTimer=undefined;
  if(surface){const previous=surface;surface=undefined;await previous.stop();}
  if(observer) {
    try { await Reflect.get(observer,'disconnect').call(observer); } catch { /* disposed */ }
    await release(observer);observer=undefined;
  }
  if (root && contentListeners.size) await root.setAttribute('x-omnitts-watched','0').catch(quiet);
  await release(root);root=null;
  for(const group of groups)await clear(group);
  if(!present || (!groups.size && !contentListeners.size))return;
  const host=risuHost(),doc=await host?.getRootDocument?.();
  if(!doc || !host?.createMutationObserver)return;
  try { root=await doc.querySelector('.default-chat-screen'); } finally {await release(doc);}
  if(!root)return;
  // Only newest-first chat screens support positional lookup after a fast
  // touch. Other layouts retain the exact element listeners.
  if(direct && await root.matches('.flex-col-reverse,:has(> .flex-col-reverse)').catch(()=>false)){
    try {
      surface=await listenChatSurface(root,groups,listenAt,release);
      for(const fn of contentListeners)void Promise.resolve(fn(null)).catch(quiet);
      return;
    }catch(error){quiet(error);}
  }
  observer=await host.createMutationObserver(records=>{
    if(epoch!==generation){void release(records);return;}
    if(groups.size)changed();
    const tasks=[...contentListeners].map(async fn=>fn(records));
    void Promise.allSettled(tasks).then(()=>release(records));
  });
  await observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  if(contentListeners.size)await root.setAttribute('x-omnitts-watched',instance);
  for(const fn of contentListeners)void Promise.resolve(fn(null)).catch(quiet);
  await scan();
}
let powered=true;
export function powerChatInputs(on:boolean):void {
  if(powered===on)return;
  powered=on;
  if(on){ if(groups.size || contentListeners.size)watchScreen();return; }
  stopScreen?.();stopScreen=undefined;
  const epoch=++generation;
  void enqueue(()=>mount(false,epoch));
}
function watchScreen() {
  if(!powered)return;
  if(!stopScreen) {
    let drawn=-1, wasPresent=false;
    stopScreen=watchChatScreen(screen=>{
      if(screen.drawn===drawn && screen.present===wasPresent)return;
      drawn=screen.drawn;wasPresent=screen.present;
      const epoch=++generation;
      void enqueue(()=>mount(screen.present,epoch));
    });
  }
}
function stopIfUnused() {
  if(groups.size||contentListeners.size)return;
  stopScreen?.();stopScreen=undefined;
  const epoch=++generation;void enqueue(()=>mount(false,epoch));
}

/** Share the message subtree observer with all button groups. null denotes a new screen. */
export function watchChatContent(fn:ContentListener):Stop {
  contentListeners.add(fn);
  watchScreen();
  if(root && !surface)void root.setAttribute('x-omnitts-watched',instance).catch(quiet);
  return async()=>{
    contentListeners.delete(fn);
    if(!contentListeners.size && root)await root.setAttribute('x-omnitts-watched','0').catch(quiet);
    stopIfUnused();
    await work;
  };
}
export function refreshChatButtons():void { if(root && groups.size)void enqueue(async()=>surface?surface.sync():scan()); }

export function bindChat(selector:Selector,bind:Binder,mark='x-omni-bind-'+(++serial),route?:ChatRoute):Stop {
  const group:Group={selector,mark,bind,rows:new Map(),route};
  groups.add(group);
  watchScreen();
  refreshChatButtons();
  return async()=>{
    if(!groups.delete(group))return;
    stopIfUnused();
    await enqueue(async()=>{await clear(group);await surface?.sync();});
  };
}
