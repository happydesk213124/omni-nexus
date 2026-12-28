import { risuHost } from '../core/host';
import type { ChatPoint } from './chat-input-surface';

type Stop=()=>Promise<void>;
let sequence=0;

// A boolean :has(:hover) alone stays true when the pointer crosses directly
// from A to B. Mark the last button so leaving it and entering an unmarked
// one both change the snap position. No per-message listeners or timers.
export async function hoverSignal(
  root:SafeElement, selector:string,
  listen:(node:SafeElement,type:string,fn:()=>void)=>Promise<Stop>,
  release:(ref:unknown)=>Promise<void>,
  hit:(node:SafeElement,e:ChatPoint)=>Promise<void>,
):Promise<Stop>{
  if(!globalThis.CSS?.supports('selector(:has(*))') || !CSS.supports('scroll-snap-type','y mandatory'))
    throw Error('CSS hover signal unsupported');
  const doc=await risuHost()?.getRootDocument?.();
  if(!doc)throw Error('No chat document');
  const id='nx-hover-'+(++sequence);
  const scope='[x-omni-surface="'+id+'"] :is('+selector+')';
  const mark='x-omni-last-hover';
  const last='['+mark+'="'+id+'"]';
  let box:SafeElement|undefined,style:SafeElement|undefined,body:SafeElement|null=null;
  let off:Stop|undefined,live=true,again=false,running=false;
  const clear=async()=>{
    const old=await root.querySelector(last);
    if(old)try{await old.setAttribute(mark,'');}finally{await release(old);}
  };
  const sample=async()=>{
    if(running){again=true;return;}
    running=true;
    try{
      do{
        again=false;
        if(!live)return;
        const node=await root.querySelector(':is('+selector+'):hover');
        if(!node){await clear();continue;}
        let playing=false;
        try{
          if(await node.matches(last))continue;
          await clear();
          const rect=await node.getBoundingClientRect();
          if(!live || !rect.width || !rect.height || !await node.matches(scope+':hover'))continue;
          await node.setAttribute(mark,id);
          if(!live)return;
          playing=true;
          // A slow synthesis must not block the next hover.
          void hit(node,{type:'pointerover',clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2})
            .catch(report).finally(()=>release(node));
        }finally{if(!playing)await release(node);}
      }while(again);
    }finally{running=false;}
  };
  const report=(error:unknown)=>console.warn('[Omni] hover',error);
  const stop=async()=>{
    live=false;
    await off?.();
    for(const node of [box,style])if(node){await node.remove().catch(report);await release(node);}
    await clear().catch(report);
    await root.setAttribute('x-omni-surface','').catch(report);
  };
  try{
    body=await doc.querySelector('body');
    if(!body)throw Error('No host body');
    style=await doc.createElement('style');
    box=await doc.createElement('div');
    const signal='[x-omni-signal="'+id+'"]';
    const head=signal+'>div:first-child';
    await Promise.all([
      root.setAttribute('x-omni-surface',id),
      box.setAttribute('x-omni-signal',id),
      box.setInnerHTML('<div></div><div></div><div></div>'),
      style.setTextContent([
        signal+'{position:fixed!important;top:0;left:0;width:2px!important;height:2px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;scroll-snap-type:y mandatory!important}',
        signal+'>div{display:block!important;height:2px!important}',
        head+'{height:0!important}',
        signal+'>div:nth-child(2){scroll-snap-align:start!important}',
        '@media (any-hover:hover){',
        'body:has('+scope+last+':not(:hover)) '+head+'{height:4px!important}',
        'body:has('+scope+':hover:not('+last+')) '+head+'{height:8px!important}',
        '}',
      ].join(''))
    ]);
    off=await listen(box,'scroll',()=>{void sample().catch(report);});
    await body.appendChild(style);
    await body.appendChild(box);
    return stop;
  }catch(error){await stop();throw error;}
  finally{await release(body);await release(doc);}
}
