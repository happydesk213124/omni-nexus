// Read IDs at interaction time: browsing history can change them in place.
function nxBindChatControls(input,doc,start,finish,cancel) {
  const stops=[];
  const blocked=ev=>globalThis.__OMNI_CARD_NOW__?.()?.power===false||t.unloading||t.uiOpen||t._hostChromeBlocked||t._nxHostInspectOpen||
    globalThis.__OMNI_VIEWER_COVERS__?.(ev.clientX,ev.clientY);
  const action=(selector,fn)=>{
    const click=(node,ev)=>{if(!blocked(ev))return fn(node,ev);};
    stops.push(input.chat(selector,node=>input.listen(node,'click',ev=>click(node,ev)),undefined,{click}));
  };
  action('[data-omni-action],[x-omni-action]',async node=>{
    const hit=await omniBindModuleButton(node);
    if(hit)await runMsgChipAction(hit.kind,hit.index);
  });
  const controls=['fav','del','history','refresh','fs'].flatMap(kind=>['[data-inray-'+kind+']','[x-inray-'+kind+']']);
  action(controls.join(','),async (node,ev)=>{
    const kind=/(?:data|x)-inray-(fav|del|history|refresh|fs)=/.exec(await node.getOuterHTML())?.[1];
    if(!kind)return;
    if(kind==='history')return omniHistoryHit(doc,ev,false,node);
    if(kind==='fav'||kind==='del')return omniChatImageAction(doc,ev,node,kind);
    const event={...ev,button:0,nxNode:node,nxKind:kind};
    try{await start(event);}finally{await finish(event);}
  });
  const fold=(_node,ev)=>{
    if(!blocked(ev))return nxAroundScrollHold(()=>new Promise(r=>setTimeout(r,460)),{edge:'top',allowLarge:true,force:true});
  };
  stops.push(input.chat('[data-inlay-inline-shot] .inray-fold,[x-inlay-inline-shot] .inray-fold,[data-inray-toolbar] [title="접기 / 펼치기"]',
    node=>input.listen(node,'pointerdown',ev=>fold(node,ev)),undefined,{click:fold}));
  // The toolbar and history buttons are siblings of the image plane. Binding
  // the outer wrapper would count their clicks as double taps on the picture.
  const shots=':is([data-inlay-inline-shot],[x-inlay-inline-shot]):not([data-inray-spinner])';
  const plane=':is(.inray-image-plane,.x-risu-inray-image-plane)';
  const owner=async node=>{
    let wrap=node,clip;
    if(await node.matches(plane)){
      clip=await node.getParent();
      wrap=await clip?.getParent();
      await omniRelease(clip);
    }
    return wrap;
  };
  const gesture=async(node,ev,up)=>{
    if(blocked(ev)||ev.nxHeld)return;
    const wrap=await owner(node);
    if(!wrap)return;
    try {
      if(blocked(ev))return;
      const event={...ev,button:ev.button??0,nxNode:wrap,nxKind:'image'};
      const pending=start(event);
      const lift=up?await up:event;
      await Promise.all([pending,lift.type==='pointercancel'?cancel(lift):finish(lift)]);
    } finally {if(wrap!==node)await omniRelease(wrap);}
  };
  stops.push(input.chat(shots+' '+plane+','+shots+':not(:has('+plane+'))',async node=>{
    const wrap=await owner(node);
    if(!wrap)return async()=>{};
    const stop=await input.press(doc,node,ev=>{
      if(!blocked(ev))return start({...ev,button:ev.button??0,nxNode:wrap,nxKind:'image'});
    },finish,cancel);
    return async()=>{await stop();if(wrap!==node)await omniRelease(wrap);};
  },undefined,{press:gesture,click:gesture,holdEnabled:()=>{
    const mode=globalThis.__OMNI_CARD_NOW__?.()?.image_press_inspect ?? t.backendSettings?.card?.image_press_inspect;
    return globalThis.__INLAY_VIEWER_CORE__?.imagePressAllowsHold?.(mode) ?? (mode==null || mode==='hold' || mode==='both');
  }}));
  return async()=>{await Promise.allSettled(stops.splice(0).map(stop=>stop()));};
}
