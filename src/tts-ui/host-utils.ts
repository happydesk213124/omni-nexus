export { safeList as safeArray } from '../core/util/safe-list';
/** 소리's settings: the 2.0 window's 소리 place when that window is in use (app.ts `__OMNI_UI2_OPEN__`), else the 1.x TTS tab. */
export async function openTtsSettings(): Promise<void> { const ui2 = Reflect.get(globalThis,'__OMNI_UI2_OPEN__'); if (typeof ui2 === 'function' && await (ui2 as (spec: { place: string }) => Promise<boolean>)({ place: 'sound' })) return; const open = Reflect.get(globalThis,'__OMNI_OPEN_TTS__'); if (typeof open !== 'function') throw new Error('플러그인 설정에서 TTS 탭을 열어 주세요.'); await open(); }
export interface HostPoint { clientX:number;clientY:number;button?:number;buttons?:number }
/** A press may end before Risu returns a listener ID. Ignore late events and
 * remove the exact registration even when the next drag has already started. */
export function hostMotion(doc:SafeDocument, move:(e:HostPoint)=>void) {
  let pending:Promise<string>|undefined;
  const options={capture:true,passive:true};
  return (on:boolean):Promise<void>|undefined => {
    if(on){
      if(pending)return;
      const binding=doc.addEventListener('pointermove',(e:HostPoint)=>{if(pending===binding)move(e);},options);
      pending=binding;
      void binding.catch(()=>{if(pending===binding)pending=undefined;});
    }else if(pending){
      const binding=pending;
      pending=undefined;
      return binding.then(id=>doc.removeEventListener('pointermove',id,options)).then(()=>{},()=>{});
    }
  };
}
// Risu sanitizes x-* in HTML but preserves data-*. SafeElement only permits
// getAttribute(x-*), so read the sanitized opening tag, as the image viewer does.
export async function hostAttributes(node:SafeElement):Promise<Record<string,string>> {
  const html=await node.getOuterHTML(),head=html.slice(0,html.indexOf('>')+1),attrs:Record<string,string>={};
  for(const match of head.matchAll(/\b((?:data|x)-[\w-]+)="([^"]*)"/g))attrs[match[1]]=match[2].replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  return attrs;
}
export async function hitHost(node:SafeElement,event:HostPoint):Promise<boolean>{
  if(!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return false;
  const r=await node.getBoundingClientRect();
  return r.width>0&&r.height>0&&event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;
}
export async function releaseHost(value:unknown):Promise<void>{
  if(!value || typeof value!=='object')return;
  const release=Reflect.get(value,'release');
  if(typeof release==='function')await release.call(value);
}
export async function disconnectHost(value:SafeMutationObserver):Promise<void>{
  const disconnect=Reflect.get(value,'disconnect');
  if(typeof disconnect==='function')await disconnect.call(value);
  await releaseHost(value);
}
