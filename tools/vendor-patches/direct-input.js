// V3 trims the event target, but a listener on a specific button already
// knows its owner. Keep card IDs live: browsing history can change them.
function nxBindChatControls(input,doc,start,finish,cancel) {
  const stops=[];
  const blocked=ev=>globalThis.__OMNI_CARD_NOW__?.()?.power===false||t.unloading||t.uiOpen||t._hostChromeBlocked||t._nxHostInspectOpen||
    globalThis.__OMNI_VIEWER_COVERS__?.(ev.clientX,ev.clientY);
  const click=(node,fn)=>input.listen(node,'click',ev=>{
    if(!blocked(ev))return fn(ev);
  });
  stops.push(input.chat('[data-omni-action],[x-omni-action]',node=>click(node,async()=>{
    const hit=await omniBindModuleButton(node);
    if(hit)await runMsgChipAction(hit.kind,hit.index);
  })));
  const controls=['fav','del','history','refresh','fs'].flatMap(kind=>['[data-inray-'+kind+']','[x-inray-'+kind+']']);
  stops.push(input.chat(controls.join(','),node=>click(node,async ev=>{
    const kind=/(?:data|x)-inray-(fav|del|history|refresh|fs)=/.exec(await node.getOuterHTML())?.[1];
    if(!kind)return;
    if(kind==='history')return omniHistoryHit(doc,ev,false,node);
    if(kind==='fav'||kind==='del')return omniChatImageAction(doc,ev,node,kind);
    const event={...ev,button:0,nxNode:node,nxKind:kind};
    try{await start(event);}finally{await finish(event);}
  })));
  stops.push(input.chat('[data-inlay-inline-shot] .inray-fold,[x-inlay-inline-shot] .inray-fold,[data-inray-toolbar] [title="접기 / 펼치기"]',
    node=>input.listen(node,'pointerdown',ev=>{
      if(!blocked(ev))return nxAroundScrollHold(()=>new Promise(r=>setTimeout(r,460)),{edge:'top',allowLarge:true,force:true});
    })));
  // The toolbar and history buttons are siblings of the image plane. Binding
  // the outer wrapper would count their clicks as double taps on the picture.
  const shots=':is([data-inlay-inline-shot],[x-inlay-inline-shot]):not([data-inray-spinner])';
  const plane=':is(.inray-image-plane,.x-risu-inray-image-plane)';
  stops.push(input.chat(shots+' '+plane+','+shots+':not(:has('+plane+'))',async node=>{
    let wrap=node,clip;
    if(await node.matches(plane)){
      clip=await node.getParent();
      wrap=await clip?.getParent();
      await omniRelease(clip);
    }
    if(!wrap)return async()=>{};
    const stop=await input.press(doc,node,ev=>{
      if(!blocked(ev))return start({...ev,button:ev.button??0,nxNode:wrap,nxKind:'image'});
    },finish,cancel);
    return async()=>{await stop();if(wrap!==node)await omniRelease(wrap);};
  }));
  return async()=>{await Promise.allSettled(stops.splice(0).map(stop=>stop()));};
}
