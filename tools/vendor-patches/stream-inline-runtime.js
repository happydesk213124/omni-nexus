// Streaming tag generation: each closed [[inxN]] block the chat model writes is
// one line-batch job that skips the tagger. Group, toast, commit and bake are
// the line-batch path; the block's own position is its slot.
function omniStreamMode(card) {
  return card?.stream_inline_tags === true ? 'inline' : card?.omni_helper_prompt ? 'places' : !card?.stream_timing && card?.stream_lines_enabled ? 'lines' : 'keywords';
}
// A tapped waiting slot is an ordinary job; the frozen poller shows its toast.
function omniTrackJob(sessionId,jobId,batch=false) {
  if(!jobId || t.unloading)return;
  t.activeJobId=jobId;
  // The batch owns progress and one final chat write. A child poll would announce completion early.
  if(!batch)ua(sessionId,jobId,'');
}
globalThis.__OMNI_WAIT_END__=(jobId,complete)=>{
  if(t.activeJobId===jobId)t.activeJobId='';
  if(complete && !t.unloading && typeof nxPlayImageDoneSoundOnce==='function')nxPlayImageDoneSoundOnce(jobId);
};
// Registered at load: a double tap before any chat scope was read still gets its toast.
globalThis.__OMNI_TRACK_JOB__=omniTrackJob;
function omniInlineAutogen(card) { return card?.stream_inline_autogen!==false; }
// 「새 캐릭터를 맨 앞에 쓰기」: the reply's [[inxc]] block registers its new people the
// moment it closes, before their first line. Nothing is drawn, so it runs even when
// 「이미지 바로 생성」 is off. It goes to the reply's address, the one its shot blocks wait for too, and ahead of
// them (their roster reads wait for its write: stream-continuity). It used to be marked sent before that address
// was known: a lookup that came back after a long chat's stream had ended ("not streaming"), or a reply with no
// picture (its run cancelled at the end while the cast still waited), dropped it for good, and its people never
// registered. It is marked sent once sent; a try that failed goes once more with the reply's end.
async function omniSendInlineCast(run, body, final) {
  const target=await run.target;
  // A reply that ended keeps its cast, even when its run is cancelled for having no picture.
  const trace=globalThis.__INLAY_STREAM_KW__?.traceCast;
  if(!target || t.unloading || !omniIllustrationsOn() || (run.cancelled && !final)){
    trace?.('skip',!target?'대상 답장 없음':t.unloading?'플러그인 종료':run.cancelled?'답장 취소':'삽화 꺼짐',true);
    return false;
  }
  const scope=target.scope;
  trace?.('send',(final?'완료 후':'작성 중')+' · 등록 요청 '+body.length+'자');
  const result=await K('/v1/inline-tags/cast',{method:'POST',body:{stream_id:run.streamId,session_id:scope.sessionId,character_id:scope.characterId,chat_id:scope.chatId,
    char_index:scope.charIndex,chat_index:scope.chatIndex,host_message_id:target.id,body:String(body||'').slice(0,12000)}});
  if(!result?.ok){
    trace?.('reject','등록 요청 거절 · '+String(result?.error?.code||'unknown').replace(/[^a-z0-9_]/gi,'').slice(0,40),true);
    throw Error(result?.error?.message || '새 캐릭터를 등록하지 못했습니다.');
  }
  return true;
}
/** Once while streaming (with the address known) and once with the reply's end if not sent by then. */
function omniTryInlineCast(run, final=false) {
  // Cast-first only controls the prompt. A closed inxc can be the only copy of the people and outfits.
  if(run.castSent || run.castBusy)return;
  if(final ? run.castFinal : run.castTried)return;
  const cast=globalThis.__INLAY_STREAM_KW__.inlineCastBlock?.(run.text,{live:!final});
  if(!cast){
    if(final || !run.castMissLogged)globalThis.__INLAY_STREAM_KW__?.traceCast?.('miss',
      (final?'완료 후':'작성 중')+' · '+(run.text.includes('inxc')?'표시는 있으나 읽을 수 있는 완성 블록 없음':'본문에 inxc 없음'),true);
    run.castMissLogged=true;
    return;
  }
  // While streaming it waits for the address with the shot blocks (asked here as well, as a closed block asks).
  if(!final && !run.identity){globalThis.__INLAY_STREAM_KW__?.traceCast?.('wait','블록 확인 · 답장 위치 대기');omniAskInlineTarget(run);return;}
  run.castBusy=true;
  if(final)run.castFinal=true;else run.castTried=true;
  void omniSendInlineCast(run,cast.body,final).then(sent=>{run.castSent=sent;})
    .catch(error=>{globalThis.__INLAY_STREAM_KW__?.traceCast?.('fail','등록 호출 실패',true);y('warn','stream.inline.cast',String(error));})
    .finally(()=>{run.castBusy=false;if(!run.castSent && run.outputComplete)omniTryInlineCast(run,true);});
}
/**
 * The streaming reply's address, asked once at a time: as it starts (onScriptOutput), and again by a closed block
 * while none is known. With it, the blocks waiting for it go.
 */
function omniAskInlineTarget(run) {
  if(run.target || run.identity)return;
  const target=omniCaptureKeywordTarget().catch(error=>{y('warn','stream.inline.target',String(error));return null;});
  run.target=target;
  void target.then(value=>{
    if(run.target!==target || run.cancelled || run.committing)return;
    // Not marked streaming yet: the next closed block asks again.
    if(!value){run.target=null;return;}
    run.identity=value;run.targetResolved=true;
    omniScanInlineRun(run);
  });
}
// Reserve a group before yielding. A rerender and the output event can both
// report the same marks; only the unclaimed tail is flushed at reply end.
function omniScanPositions(run,final) {
  const SK=globalThis.__INLAY_STREAM_KW__, card=omniStreamCard();
  const size=Math.min(20,Math.max(1,Math.trunc(Number(card?.stream_batch_size))||2));
  run.inlineSeen ||= new Set();
  const fresh=SK.inlineShotBlocks(run.text,{live:!final}).filter(b=>b.aspect && !run.inlineSeen.has(b.n));
  if(!final && !run.identity){omniAskInlineTarget(run);return run;}
  while(fresh.length && (final || fresh.length>=size)) {
    const blocks=fresh.splice(0,size);
    const text=SK.analysisBody(run.text.slice(0,blocks[blocks.length-1].start));
    if(!text.trim())break;
    const slots=blocks.map(b=>({n:b.n,line:Math.max(1,SK.inlineShotLine(run.text,b)),aspect:b.aspect,comic:b.comic,marker:b.body}));
    slots.forEach(slot=>run.inlineSeen.add(slot.n));
    const batch={parkTags:!omniInlineAutogen(card),start:slots[0].line,end:slots[slots.length-1].line,slots,jobId:'',payload:null};
    run.batches.push(batch);run.fired=true;
    // Serialize registration, not image requests. Later jobs see earlier roster gates.
    batch.task=run.registration=Promise.resolve(run.registration).then(()=>omniStartKeywordJob(run,text,batch))
      .catch(error=>{y('error','stream.places.start',String(error));return null;});
  }
  return run;
}
function omniScanInlineRun(run, final=false) {
  if(run.mode==='places')return omniScanPositions(run,final);
  const SK=globalThis.__INLAY_STREAM_KW__, card=omniStreamCard();
  omniTryInlineCast(run,final);
  // 「이미지 바로 생성」 off: nothing starts while streaming; completion parks every block.
  const parked=!omniInlineAutogen(card);
  if(parked && !final)return run;
  run.inlineSeen ||= new Set();
  // Only text that arrived since the last tick can close a new block.
  // Reasoning is never a slot; while streaming, an unclosed <Thoughts> counts as reasoning.
  const fresh=SK.inlineShotBlocks(run.text,{live:!final}).filter(block=>!block.aspect && !run.inlineSeen.has(block.n));
  if(!fresh.length)return run;
  if(!final && !run.identity){omniAskInlineTarget(run);return run;}
  for(const block of fresh) {
    // L numbers count prose only. A block before any prose waits for its line.
    const before=SK.inlineShotLine(run.text,block);
    const line=Math.max(1,before);
    const text=before ? SK.analysisBody(run.text.slice(0,block.start)) : SK.analysisBody(run.text).split('\n').find(Boolean) || '';
    // A broken block keeps its slot: the job asks to fix its JSON, kept here as written.
    if(!text && !final)continue;
    const tagged=SK.inlineShotTagged(block.body,line);
    if(!text && !tagged)continue;
    run.inlineSeen.add(block.n);
    const batch={start:line,end:line,text,task:null,payload:null,jobId:'',inline:{n:block.n,tagged,raw:tagged?'':String(block.body||'').slice(0,4000),body:String(block.body||'').slice(0,12000)},parked};
    run.batches.push(batch);run.fired=true;
    if(!parked)batch.task=omniStartKeywordJob(run,text,batch).catch(error=>{y('error','stream.inline.start',String(error));return null;});
  }
  return run;
}
// Every block becomes a waiting (pink) slot in one write; a tap generates it later.
function omniParkInlineReply(run,arg,text,key) {
  omniKeywordSeen.add(key);
  if(omniKeywordSeen.size>128)omniKeywordSeen.delete(omniKeywordSeen.values().next().value);
  run.committing=true;clearTimeout(run.expiry);
  void Promise.resolve(run.target).then(async target=>{
    if(!target || run.cancelled || t.unloading)return;
    const scope=target.scope;
    const result=await K('/v1/inline-tags/park',{method:'POST',body:{character_id:scope.characterId,chat_id:scope.chatId,char_index:scope.charIndex,chat_index:scope.chatIndex,
      host_message_id:target.id,message_index:arg.messageIndex,assistant_text:text,blocks:run.batches.map(batch=>({n:batch.inline.n,line:batch.start,tagged:batch.inline.tagged || null,...(batch.inline.raw?{raw:batch.inline.raw}:{})}))}});
    if(!result?.ok)throw Error(result?.error?.message || '대기 칸을 만들지 못했습니다.');
    run.committed=true;
    globalThis.__OMNI_WAIT_TAPS__?.sync?.();
  }).catch(error=>{y('error','stream.inline.park',String(error));})
    .finally(()=>{if(omniKeywordRun===run)omniKeywordRun=null;});
  return true;
}
