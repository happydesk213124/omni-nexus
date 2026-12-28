import { risuHost } from '../core/host';
import { dbg } from '../core/debug';
import type { JobRequest } from '../core/types';

async function release(node:SafeElement|null) {
  const fn=node && Reflect.get(node,'release');
  if(typeof fn==='function')try{await fn.call(node);}catch{ /* host closed */ }
}

// Keep rules outside the message. Risu replaces that subtree while streaming.
// Each owner removes only its own style, even when several jobs finish out of order.
function hide(selectors:string[]) {
  if(!selectors.length)return ()=>{};
  const mounted=(async()=>{
    const doc=await risuHost()?.getRootDocument?.();
    if(!doc?.createElement)return;
    let body:SafeElement|null=null;
    try {
      body=await doc.querySelector('body');
      if(!body)return;
      const style=await doc.createElement('style');
      try {
        await style.setTextContent(':is('+selectors.join(',')+') [data-inray-actions]{display:none!important}');
        await body.appendChild(style);
        return style;
      }catch(error){await release(style);throw error;}
    }finally{await release(body);await release(doc);}
  })().catch(error=>{dbg('wait.controls',{message:String(error)},'warn');});
  return ()=>{void mounted.then(async style=>{
    if(!style)return;
    try{await style.remove();}finally{await release(style);}
  }).catch(error=>dbg('wait.controls.remove',{message:String(error)},'warn'));};
}

function row(index:unknown){
  return Number.isInteger(index) && Number(index)>=0 ? '.risu-chat[data-chat-index="'+index+'"] ' : '';
}
export function hideBatchControls(index:unknown){
  const scope=row(index);
  return hide(scope?[scope+'[data-inray-wait]',scope+'[data-inray-spinner]']:[]);
}

export function hideJobControls(jobId:string,request:JobRequest) {
  if(request.inline_wait_defer || request.stream_park)return ()=>{};
  const scope=row(request.message_index);
  if(request.inline_wait){
    const id=request.inline_wait;
    return hide(scope && /^[a-zA-Z0-9_-]{1,64}$/.test(id)?[scope+'[data-inray-wait="'+id+'"]']:[]);
  }
  // The original inline blocks can be replaced with job-scoped tokens on commit.
  const selectors=['[data-inray-wait^="'+jobId+'_"]','[data-inray-spinner^="'+jobId+'_"]'];
  if(scope)for(const n of request.stream_slots?.map(s=>s.n)??[request.inline_block]){
    if(Number.isInteger(n))selectors.push(scope+'[data-inx-slot="'+n+'"]',scope+'[data-inray-wait="b'+n+'"]');
  }
  return hide(selectors);
}
