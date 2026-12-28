import { hoverSignal } from './chat-hover-signal';
import { safeList } from '../core/util/safe-list';

export type ChatPoint = {clientX:number; clientY:number; button?:number; buttons?:number; pointerId?:number; type?:string; nxDownAt?:number; nxHeld?:boolean};
type Hit = (node:SafeElement,event:ChatPoint)=>unknown;
export interface ChatRoute {
  click?: Hit;
  hover?: Hit;
  holdEnabled?: ()=>boolean;
  press?: (node:SafeElement,event:ChatPoint,end:Promise<ChatPoint>)=>unknown;
}
export interface ChatTarget { selector: string | (()=>string); route?: ChatRoute }
type Stop = ()=>Promise<void>;
type Listen = (node:SafeElement,type:string,fn:(e:ChatPoint)=>unknown,capture?:boolean)=>Promise<Stop>;
type Release = (node:unknown)=>Promise<void>;
const touch = () => !!globalThis.navigator?.maxTouchPoints || !!globalThis.matchMedia?.('(hover:none)').matches;
const report = (error:unknown)=>console.warn('[Omni] chat input',error);
const inside = (r:DOMRect,e:ChatPoint)=>r.width>0 && r.height>0 &&
  e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom;

// SafeDOM drops event.target. Touch browsers can also drop :active before
// the RPC returns. Only the standard newest-first list has this ordering.
async function touchedRow(root:SafeElement,e:ChatPoint,release:Release) {
  const list=await root.querySelectorAll('.risu-chat[data-chat-index]');
  try {
    let low=0, high=(Array.isArray(list)?list.length:await list.length())-1;
    while(low<=high){
      const mid=(low+high)>>1;
      const row=Array.isArray(list)?list[mid]:await list.at(mid);
      if(!row)break;
      let keep=false;
      try {
        const rect=await row.getBoundingClientRect();
        if(inside(rect,e)){keep=true;return row;}
        if(e.clientY<rect.top)low=mid+1;
        else high=mid-1;
      } finally {if(!keep)await release(row);}
    }
  } finally {await release(list);}
  return null;
}

async function locate(root:SafeElement,selector:string,e:ChatPoint,release:Release){
  const keyboard=e.type==='click' && e.clientX===0 && e.clientY===0;
  const point=keyboard?':focus':e.type==='pointerover'?':hover':':is(:hover,:active)';
  const first=await root.querySelector(selector+point);
  if(first){
    if(keyboard || inside(await first.getBoundingClientRect(),e))return first;
    await release(first);
  }
  if(keyboard || e.type==='pointerover')return null;
  if(e.type==='click'){
    const focused=await root.querySelector(selector+':focus');
    if(focused){
      if(inside(await focused.getBoundingClientRect(),e))return focused;
      await release(focused);
    }
  }
  if(!touch())return null;
  const row=await touchedRow(root,e,release);
  if(!row)return null;
  try {
    const list=await row.querySelectorAll(selector);
    const nodes=await safeList<SafeElement>(list);
    await release(list);
    let found:SafeElement|null=null;
    try {
      const hits=await Promise.all(nodes.map(async node=>inside(await node.getBoundingClientRect(),e)));
      // Never guess between two overlapping actions.
      if(hits.indexOf(true)===hits.lastIndexOf(true))found=nodes[hits.indexOf(true)]??null;
      return found;
    } finally {await Promise.all(nodes.map(node=>node===found?undefined:release(node)));}
  } finally {await release(row);}
}

/** A constant number of listeners on the chat viewport. No observer on messages. */
export async function listenChatSurface(root:SafeElement,groups:Set<ChatTarget>,listen:Listen,release:Release){
  let live=true, hoverStop:Stop|undefined;
  const stops:Stop[]=[],pressStops:Stop[]=[];
  type Press={point:ChatPoint; end:Promise<ChatPoint>; finish:(e:ChatPoint)=>void; started:boolean; cancelled:boolean};
  let held:Press|undefined, last:Press|undefined, delay:ReturnType<typeof setTimeout>|undefined;
  const dispatch=async(kind:keyof ChatRoute,e:ChatPoint,press?:Press)=>{
    const routes=[...groups].flatMap(group=>{
      if(!group.route?.[kind] || (kind==='press' && group.route.holdEnabled?.()===false))return [];
      const selector=typeof group.selector==='function'?group.selector():group.selector;
      return selector?[{group,selector}]:[];
    });
    if(!live || !routes.length || press?.cancelled)return;
    const selector=':is('+routes.map(r=>r.selector).join(',')+')';
    const node=await locate(root,selector,e,release);
    if(!node)return;
    try {
      for(const {group,selector} of routes){
        if(!await node.matches(selector))continue;
        if(!await node.matches('.default-chat-screen *') || !live || !groups.has(group) || press?.cancelled)return;
        if(kind==='press' && press){
          if(held!==press)return;
          press.started=true;
          await group.route?.press?.(node,e,press.end);
        }else if(kind!=='press')await group.route?.[kind]?.(node,e);
        return;
      }
    } finally {await release(node);}
  };
  const end=(e:ChatPoint)=>{
    const press=held;
    if(!press)return;
    clearTimeout(delay);
    held=undefined;
    press.cancelled=e.type!=='pointerup';
    press.finish(e);
  };
  const down=(e:ChatPoint)=>{
    if((e.button??0)!==0)return;
    if(held)end({...e,type:'pointercancel'});
    let finish!:(e:ChatPoint)=>void;
    const done=new Promise<ChatPoint>(resolve=>{finish=resolve;});
    const point={...e,nxDownAt:Date.now()};
    const press:Press={point,end:done,finish,started:false,cancelled:false};
    held=last=press;
    // Most touch scrolls have already sent pointercancel by this time.
    delay=setTimeout(()=>{if(held===press)void dispatch('press',point,press).catch(report);},110);
  };
  const click=(e:ChatPoint)=>{
    const press=e.clientX===0 && e.clientY===0?undefined:last;last=undefined;
    if(press?.cancelled)return;
    const point={...e,type:'click',nxHeld:press?.started,nxDownAt:press?.point.nxDownAt??Date.now()};
    void dispatch('click',point,press).catch(report);
  };
  const cancel=()=>end({clientX:0,clientY:0,type:'pointercancel'});
  const sync=async()=>{
    const wanted=live && [...groups].some(g=>g.route?.hover);
    if(wanted && !hoverStop){
      const targets=[...groups].filter(g=>g.route?.hover);
      const selector=(g:ChatTarget)=>typeof g.selector==='function'?g.selector():g.selector;
      try{
        hoverStop=await hoverSignal(root,targets.map(selector).join(','),listen,release,async(node,e)=>{
          for(const group of targets){
            if(live && groups.has(group) && await node.matches(selector(group))){
              await group.route?.hover?.(node,e);
              break;
            }
          }
        });
      }catch{
        // Older webviews still need their original play-on-hover behavior.
        hoverStop=await listen(root,'pointerover',e=>dispatch('hover',{...e,type:'pointerover'}).catch(report),true);
      }
    }
    if(!wanted && hoverStop){await hoverStop();hoverStop=undefined;}
    const needPress=live && [...groups].some(g=>g.route?.press && g.route.holdEnabled?.()!==false);
    if(needPress && !pressStops.length){
      for(const [event,fn] of [['pointerdown',down],['pointerup',end],['pointercancel',end]] as const)
        pressStops.push(await listen(root,event,e=>fn({...e,type:event}),true));
      pressStops.push(await listen(root,'pointerleave',cancel));
    }
    if(!needPress && pressStops.length){
      cancel();last=undefined;
      await Promise.allSettled(pressStops.splice(0).map(fn=>fn()));
    }
  };
  const stop=async()=>{
    live=false;
    await Promise.allSettled([...stops.map(fn=>fn()),sync()]);
  };
  try {
    stops.push(await listen(root,'click',click,true));
    await sync();
    return {stop,sync};
  }catch(error){await stop();throw error;}
}
