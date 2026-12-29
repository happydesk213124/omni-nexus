// The chat module paints closed inline blocks. Only this private scroller receives
// the snap event. Its offset depends on the largest rendered slot in this reply.
let nxSignalEpoch=0, nxSignalDispose=null, nxHookTail=Promise.resolve();
function nxDisarmSignal(){
  ++nxSignalEpoch;
  const dispose=nxSignalDispose;
  nxSignalDispose=null;
  if(dispose)void dispose().catch(e=>y('warn','slot.dispose',String(e)));
}
async function nxArmSignal(index, card){
  nxDisarmSignal();
  if(t.unloading || card.power===false || card.illustration_enabled===false || (!card.omni_helper_prompt && (!card.stream_inline_tags || !omniInlineAutogen(card))))return;
  const epoch=nxSignalEpoch;
  globalThis.__INLAY_STREAM_KW__?.traceCast?.('arm',card.stream_inline_tags?'메인 모델 · 스피너 감지 시작':'보조 모델 · 위치 감지 시작');
  const doc=t.hostDoc || await k.getRootDocument();
  const body=await doc.querySelector('body');
  if(!body)return;
  let box,style,listener;
  const cleanup=async()=>{
    if(listener)await box.removeEventListener('scroll',listener).catch(()=>{});
    for(const node of [box,style])if(node){
      await node.remove().catch(()=>{});
      await omniRelease(node);
    }
  };
  try{
    const id='nx-slot-signal-'+epoch;
    const scope=Number.isInteger(index)?[index,index-1].map(i=>'.risu-chat[data-chat-index="'+i+'"]'):['.risu-chat'];
    const rules=['.'+id+'{position:fixed!important;top:0;left:0;width:2px!important;height:2px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;scroll-snap-type:y mandatory!important}',
      '.'+id+'>div{height:2px!important;display:block!important}.'+id+'>div:first-child{height:0!important}.'+id+'>div:nth-child(2){scroll-snap-align:start!important}'];
    // A closed position or tag can appear before its job exists.
    if(Number.isInteger(index))rules.push(scope.map(row=>row+' [data-inx-slot] [data-inray-actions]').join(',')+'{display:none!important}');
    for(let n=1;n<=Math.min(100,Math.max(10,Number(card.image_max)||1));n++){
      const slots=scope.map(row=>row+' [data-inx-slot="'+n+'"]').join(',');
      rules.push('body:has('+slots+') .'+id+'>div:first-child{height:'+(2+n*2)+'px!important}');
    }
    [style,box]=await Promise.all([doc.createElement('style'),doc.createElement('div')]);
    await Promise.all([style.setTextContent(rules.join('')),box.addClass(id),
      box.setInnerHTML('<div></div><div></div><div></div>')]);
    let busy=false, again=false;
    listener=await box.addEventListener('scroll',async()=>{
      if(epoch!==nxSignalEpoch || t.unloading)return;
      if(busy){again=true;return;}
      busy=true;
      try{
        do{
          again=false;
          const target=await omniCaptureKeywordTarget();
          if(!target || epoch!==nxSignalEpoch || t.unloading){
            globalThis.__INLAY_STREAM_KW__?.traceCast?.('signal',!target?'작성 중인 답장을 찾지 못함':'조회 중 감지 종료',true);
            return;
          }
          const text=String(target.scope.chat.message[target.index]?.data || '');
          const shots=text ? globalThis.__INLAY_STREAM_KW__.inlineShotBlocks(text,{live:true}).length : 0;
          globalThis.__INLAY_STREAM_KW__?.traceCast?.('signal','본문 '+text.length+'자 · 그림 '+shots+'개 · inxc '+(text.includes('inxc')?'있음':'없음'),!shots);
          if(!shots)continue;
          globalThis.__OMNI_STREAM_TEXT__?.(text);
          globalThis.__OMNI_STREAM_TICK__?.(text);
          const run=omniKeywordRun || (omniKeywordRun=omniNewKeywordRun(target));
          if(!run.inlineMode || run.cancelled || run.committing || (run.identity && run.identity.id!==target.id)){
            globalThis.__INLAY_STREAM_KW__?.traceCast?.('skip',!run.inlineMode?'모드 불일치':run.cancelled?'취소됨':run.committing?'박제 중':'답장 ID 변경',true);
            return;
          }
          run.identity=target;run.targetResolved=true;run.text=text;run.activeAt=Date.now();
          omniArmKeywordExpiry(run);
          omniScanInlineRun(run);
        }while(again);
      }catch(error){globalThis.__INLAY_STREAM_KW__?.traceCast?.('signal','스피너 신호 처리 오류',true);y('warn','slot.signal',String(error));}
      finally{busy=false;}
    });
    if(epoch!==nxSignalEpoch)return await cleanup();
    await body.appendChild(style);
    await body.appendChild(box);
    if(epoch!==nxSignalEpoch)return await cleanup();
    nxSignalDispose=cleanup;
  }catch(error){await cleanup();throw error;}
  finally{await omniRelease(body);}
}
globalThis.__OMNI_ARM_SLOTS__=nxArmSignal;
function nxSyncStreamHook(card){
  const enabled=card?.power!==false && card?.illustration_enabled!==false;
  const want=enabled && !card?.stream_inline_tags && !card?.omni_helper_prompt && !!((!card?.stream_timing && card?.stream_lines_enabled) || card?.stream_keywords_enabled);
  if(!enabled || (!card?.omni_helper_prompt && (!card?.stream_inline_tags || !omniInlineAutogen(card))))nxDisarmSignal();
  if(!enabled || (omniKeywordRun && omniKeywordRun.mode!==omniStreamMode(card)))omniCancelKeywordRun();
  return nxHookTail=nxHookTail.catch(()=>{}).then(async()=>{
    if(t.unloading || want===!!t._scriptOutputReady)return;
    if(want)await k.addRisuScriptHandler("output", onScriptOutput);
    else await k.removeRisuScriptHandler?.("output", onScriptOutput);
    t._scriptOutputReady=want;
  });
}
globalThis.__OMNI_SYNC_STREAM__=nxSyncStreamHook;
