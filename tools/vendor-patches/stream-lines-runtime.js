function omniScanLineRun(run, final=false) {
  const card=omniStreamCard();
  const result=run.lineBatcher.scan(run.text,card.stream_lines_count || 30,parsedStreamKeywords(card),final,final || !!run.identity);
  if(!final && !run.identity) {
    if(!run.target && result.batches.some(range=>messageBodyChars(range.text)>30)) {
      const target=omniCaptureKeywordTarget().catch(error=>{y('warn','stream.lines.target',String(error));return null;});
      run.target=target;
      void target.then(value=>{
        if(run.target!==target || run.cancelled || run.committing)return;
        if(!value){run.target=null;return;}
        run.identity=value;run.targetResolved=true;
        omniScanLineRun(run);
      });
    }
    return run;
  }
  for(const range of result.batches) {
    if(messageBodyChars(range.text)<=30)continue;
    const batch={...range,task:null,payload:null,jobId:''};
    run.batches.push(batch);run.fired=true;
    batch.task=omniStartKeywordJob(run,range.text,batch).catch(error=>{
      y('error','stream.lines.start',String(error));return null;
    });
  }
  return run;
}
// The streaming ID groups generation jobs. Only the completed reply owns the bake.
function omniMatchesInlineOutput(run,target,chat,index,text) {
  if(!run.inlineMode || index!==target.index || !run.batches.length ||
    chat.message?.some(m=>String(m?.chatId || m?.id || '')===target.id))return false;
  const blocks=globalThis.__INLAY_STREAM_KW__.inlineShotBlocks(text);
  return run.batches.every(({inline,slots})=>slots ? slots.every(slot=>blocks.some(b=>b.n===slot.n && b.body===slot.marker)) : inline && blocks.some(block=>
    block.n===inline.n && block.body.slice(0,12000)===inline.body));
}
function omniCommitLineReply(arg,msg,text,key) {
  if(t.unloading || !omniIllustrationsOn()){omniCancelKeywordRun();return false;}
  const characterId=String(arg.char?.chaId || arg.char?.id || ''),chatId=String(arg.chat?.id || arg.chat?.chatId || '');
  const id=String(msg.chatId || msg.id || '');
  let run=omniKeywordRun;
  if(!id || !characterId || !chatId)return false;
  const live=run?.identity;
  if(live && (live.scope.characterId!==characterId || live.scope.chatId!==chatId ||
    (live.id!==id && !omniMatchesInlineOutput(run,live,arg.chat,arg.messageIndex,text))))return false;
  if(run && run.mode!==omniStreamMode(omniStreamCard())){omniCancelKeywordRun(run);run=null;}
  if(!run)omniKeywordRun=run=omniNewKeywordRun();
  // Short replies (or a final burst before the scan window) have no captured
  // streaming target. Use the committed event, with the same identity check.
  if(!run.identity)run.target=Promise.resolve().then(async()=>{
    const scope=await Z({useOverride:false});
    if(scope.characterId!==characterId || scope.chatId!==chatId)return null;
    return omniKeywordIdentity({...scope,chat:arg.chat},arg.messageIndex);
  }).then(value=>{run.identity=value;run.targetResolved=true;return value;});
  stopStreamKeywordTick();run.text=text;run.outputComplete=true;
  run=run.inlineMode ? omniScanInlineRun(run,true) : omniScanLineRun(run,true);
  // Without a line tagging request, the ordinary reply listener owns ON/OFF,
  // character limits and dedupe. Do not mark this reply as stream-handled.
  if(!run.batches.length){omniCancelKeywordRun(run);return false;}
  if(run.inlineMode && run.batches.every(batch=>batch.parked))return omniParkInlineReply(run,arg,text,key);
  omniKeywordSeen.add(key);
  if(omniKeywordSeen.size>128)omniKeywordSeen.delete(omniKeywordSeen.values().next().value);
  run.committing=true;clearTimeout(run.expiry);
  void Promise.all(run.batches.map(batch=>batch.task)).then(async targets=>{
    if(run.cancelled || t.unloading)return;
    const accepted=run.batches.filter((batch,i)=>batch.payload && targets[i]);
    if(!accepted.length)return;
    if(targets.some(target=>target && (target.scope.characterId!==characterId || target.scope.chatId!==chatId ||
      (target.id!==id && target.id!==live?.id)))) {
      omniCancelKeywordRun(run);return;
    }
    const result=await K('/v1/jobs/commit-output',{method:'POST',body:{...accepted[0].payload,
      job_ids:accepted.map(batch=>batch.jobId),...(run.inlineMode?{output_message_id:id}:{}),
      message_index:arg.messageIndex,assistant_text:text,content_hash:ye(text)}});
    if(!result?.ok)throw Error(result?.error?.message || '답장에 그림을 저장하지 못했어요');
    run.committed=true;
    omniPollLineJobs(run.identity.scope.sessionId,result.job_ids || accepted.map(batch=>batch.jobId),ye(text),run);
  }).catch(error=>{omniCancelKeywordRun(run);y('error','stream.lines.commit',String(error));})
    .finally(()=>{if(omniKeywordRun===run)omniKeywordRun=null;});
  return true;
}
// The frozen poller owns one job ID. A line group needs one shared timer so an
// earlier slow tagger still refreshes the gallery after a later batch finishes.
function omniPollLineJobs(sessionId,ids,hash,run) {
  if(run){if(hash)run.pollHash=hash;if(run.pollStarted)return;run.pollStarted=true;}
  const cache=new Map();let previous='',timer;
  if(t.pollTimer)clearInterval(t.pollTimer);
  const poll=async()=>{
    if(t.unloading || t.pollTimer!==timer || run?.cancelled)return;
    const current=run ? run.batches.map(batch=>batch.jobId).filter(Boolean) : ids;
    const jobs=await Promise.all(current.map(async id=>{
      try {const job=await K(`/v1/jobs/${id}`,{method:'GET'},15000);return {id,job};}
      catch {return {id,job:null};}
    }));
    if(t.unloading || t.pollTimer!==timer)return;
    for(const {id,job} of jobs)if(job?.ok)cache.set(id,job);else if(job?.error?.code==='not_found')cache.set(id,{...cache.get(id),state:'done'});
    const rows=current.map(id=>cache.get(id)).filter(Boolean);
    const active=jobs.find(({job})=>job?.ok && !['done','error','cancelled'].includes(job.state));
    t.activeJobId=active?.id || '';
    const summary=globalThis.__INLAY_VIEWER_CORE__.aggregateStreamLineProgress(rows,{batchCount:run?.batches.length || ids.length,outputComplete:run?!!run.outputComplete:true,committed:run?!!run.committed:true});
    t.jobProgress={...summary,parked:run?.batches.some(b=>b.parkTags),jobId:run?.streamId || ids[0],toastRun:run?.streamId || ids[0]};
    // A SafeDOM write failure must not break the next poll or completion sound.
    try {if(typeof syncProgressToast==='function')await syncProgressToast();}
    catch(error){y('warn','stream.lines.toast',String(error));}
    const finished=['done','error','cancelled'].includes(summary.state),stamp=run?.committed ? finished?'done':'inserted':'';
    if(stamp && stamp!==previous) {
      previous=stamp;
      try {await ce(sessionId,true);await onSelectionChanged(finished?'full':'content');await Se();}
      catch(error){y('warn','stream.lines.refresh',String(error));}
    }
    if(t.pollTimer!==timer)return;
    if(!finished) {t.pollTimer=timer=setTimeout(poll,1000);if(run)run.linePollTimer=timer;}
    else {
      t.pollTimer=null;t.jobsInFlight?.delete(run?.pollHash || hash);
      if(summary.state==='done' && summary.shot_done>0)nxPlayImageDoneSoundOnce(run?.streamId || ids[0]);
    }
  };
  t.pollTimer=timer=setTimeout(poll,1);
  if(run)run.linePollTimer=timer;
}
