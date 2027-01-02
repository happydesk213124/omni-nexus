import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {findStreamSignal,analysisBody} from '../.test-build/message-body.mjs';
import {retirePercentPlacement} from '../tools/vendor-patches/runtime-rebuild.mjs';
import {parseStreamKeywords} from '../.test-build/stream-keywords.mjs';
import {createStreamSignalScanner} from '../.test-build/stream-signal.mjs';
import {createStreamLineBatcher} from '../.test-build/stream-lines.mjs';
import {inlineCastBlock,inlineShotBlocks,inlineShotLine,inlineShotTagged} from '../.test-build/inline-shots.mjs';
import {aggregateStreamLineProgress,progressToastView} from '../.test-build/viewer-core.mjs';
const source=readFileSync('tools/vendor-patches/stream-keyword-runtime.js','utf8')+'\n'+readFileSync('tools/vendor-patches/stream-lines-runtime.js','utf8')+'\n'+readFileSync('tools/vendor-patches/stream-inline-runtime.js','utf8');
const replySource=readFileSync('tools/vendor-patches/reply-runtime.js','utf8');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(card={},syncProgressToast,readScope) {
  const prose='First narrative paragraph that is long enough.\nSecond spoken dialogue.';
  const msg={role:'char',chatId:'m',data:prose},chat={id:'room',isStreaming:true,message:[{role:'user',data:'previous'},msg]};
  const scope={characterId:'c',chatId:'room',charIndex:0,chatIndex:0,sessionId:'s',chat};
  const t={backendSettings:{card:{power:true,stream_keywords_enabled:true,stream_keywords:'RP-Guide',...card}}};
  const calls=[],polls=[],galleries=[],autoGenerations=[],sounds=[],jobStates=new Map(),timers=new Map();let scans=0,seq=0,reads=0,now=Date.now(),timerWrites=0;
  const context={t,console,Promise,Date:class extends Date {static now(){return now;}},Math,setTimeout:(fn,ms)=>{timerWrites++;timers.set(++seq,{fn,ms});return seq;},clearTimeout:id=>timers.delete(id),
    clearInterval:id=>timers.delete(id),ce:async id=>galleries.push(id),onSelectionChanged:async()=>{},Se:async()=>{},syncProgressToast,
    __INLAY_VIEWER_CORE__:{aggregateStreamLineProgress},
    __INLAY_STREAM_KW__:{parseStreamKeywords,analysisBody,findStreamSignal,createStreamLineBatcher,inlineCastBlock,inlineShotBlocks,inlineShotLine,inlineShotTagged,
      createStreamSignalScanner:()=>{const scanner=createStreamSignalScanner();return {scan:(...args)=>{scans++;return scanner.scan(...args);}};}},
    Z:async()=>{reads++;return readScope?readScope(scope,reads):scope;},k:{getCurrentCharacterIndex:async()=>0,getCurrentChatIndex:async()=>0,getChatFromIndex:async()=>chat},
    omniStreamOutput:()=>{},omniStreamScrollTrack:()=>{},omniStreamScrollEnd:()=>{},scheduleHashRelinkAfterReply:()=>{},D:async(_name,read)=>read(),w:value=>String(value),
    Be:async(scope,text,force)=>autoGenerations.push({scope,text,force}),
    nxPlayImageDoneSoundOnce:id=>{if(t.backendSettings.card.image_done_sound && !sounds.includes(id))sounds.push(id);},
    isSelectedCharRole:role=>role==='char',messageBodyChars:s=>s.length,ve:async()=>({enabled:true}),la:async()=>[],
    re:(v,_a,_b,f)=>v??f,Xe:chat=>chat.message,ye:s=>'hash:'+s,y:()=>{},ua:(...args)=>polls.push(args),
    K:async(path,options)=>{
      calls.push({path,body:options.body});
      if(path.endsWith('/create'))return {accepted:true,job_id:'j'+calls.filter(c=>c.path.endsWith('/create')).length};
      if(options.method==='GET') {
        const state=jobStates.get(path.split('/').at(-1)) || 'done';
        return typeof state==='object'?{ok:true,...state}:{ok:true,state,progress:{shot_count:1,shot_done:state==='done'?1:0}};
      }
      return {ok:true};
    }};
  runInNewContext(source+'\n'+replySource+';this.api={onScriptOutput,onChatOutput,omniCommitStreamReply,omniKeywordScope,omniCancelKeywordRun};',context);
  const fire=async(ms=1000,elapsed=ms)=>{now+=elapsed;for(const [id,row]of [...timers])if(row.ms===ms){timers.delete(id);row.fn();}await tick();};
  return {...context.api,context,t,scope,msg,prose,calls,polls,galleries,autoGenerations,sounds,jobStates,timers,fire,advance:ms=>now+=ms,scans:()=>scans,reads:()=>reads,timerWrites:()=>timerWrites,arg:()=>({char:{chaId:'c'},chat,messageIndex:1,characterIndex:0,chatIndex:0})};
}

test('illustrations off skips streaming and committed images even with stale UI preferences',async()=>{
  for(const mode of [{stream_inline_tags:true},{stream_lines_enabled:true},{stream_keywords_enabled:true}]) {
    const f=fixture({...mode,auto_gen_on_reply:true});
    f.context.__OMNI_CARD_NOW__=()=>({...f.t.backendSettings.card,illustration_enabled:false});
    f.onScriptOutput(f.prose+'[[imgstart]]');
    await f.fire();
    await f.onChatOutput(f.arg());
    await tick();
    assert.equal(f.timerWrites(),0);
    assert.equal(f.autoGenerations.length,0);
    assert.equal(f.calls.length,0);
  }
});

test('incoming chunks allocate only one scan timer and one idle timer per window',async()=>{
  const f=fixture();
  for(let n=0;n<10000;n++)f.onScriptOutput(f.prose+n);
  assert.equal(f.timerWrites(),2);
  await f.fire();
  for(let n=0;n<10000;n++)f.onScriptOutput(f.prose+' more '+n);
  assert.equal(f.timerWrites(),3);
  await f.fire();
  assert.equal(f.calls.length,0);
});

test('idle cleanup reschedules from activity without resetting its timer on each chunk',async()=>{
  const f=fixture();f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();
  f.advance(2400);f.onScriptOutput(f.prose+'[[imgstart]]\nMore status');
  await f.fire(3000,500);
  assert.equal(f.calls.length,1);
  assert.ok([...f.timers.values()].some(row=>row.ms===2500));
  // The reply is gone when the quiet window closes: nothing to bake into.
  f.scope.chat.isStreaming=false;f.scope.chat.message.pop();
  await f.fire(2500);await tick();assert.equal(f.calls[1].body.cancel,true);
});

test('replaced replies cancel paid attachment at the scan window or at completion before that window',async()=>{
  for(const immediate of [false,true]) {
    const f=fixture();f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();
    const replacement='Entirely different narrative that is sufficiently long. image/start';
    f.t.backendSettings.card.stream_keywords='image/start';
    f.msg.data=replacement;f.onScriptOutput(replacement);
    if(!immediate)await f.fire();
    f.omniCommitStreamReply(f.arg(),f.msg,replacement);await tick();
    assert.deepEqual(f.calls.map(call=>call.path),['/v1/jobs/create','/v1/jobs/commit-output','/v1/jobs/create','/v1/jobs/commit-output']);
    assert.equal(f.calls[1].body.cancel,true);
    assert.equal(f.calls[2].body.assistant_text,replacement.slice(0,replacement.indexOf('image/start')).trim());
  }
});
test('10,000 incoming callbacks coalesce to one scan per changed 1-second window; detection stops scans',async()=>{
  const f=fixture();
  for(let n=0;n<10000;n++)assert.equal(f.onScriptOutput(f.prose+n),f.prose+n);
  assert.equal(f.scans(),0);assert.equal(f.timers.size,2);assert.equal(f.reads(),0);
  await f.fire();assert.equal(f.scans(),1);assert.equal(f.timers.size,1);
  await f.fire();assert.equal(f.scans(),1);
  f.onScriptOutput(f.prose+'\nRP-');await f.fire();assert.equal(f.calls.length,0);
  f.onScriptOutput('<Thoughts>RP-Guide [[imgstart]]</Thoughts>\n'+f.prose+'\nRP-Guide\nSTATUS');
  await f.fire();assert.equal(f.calls.length,1);assert.equal(f.calls[0].body.assistant_text,f.prose);
  assert.equal(f.calls[0].body.recent_messages.length,1,'current accumulated message must not leak through context');
  assert.equal(f.calls[0].body.defer_attachment,true);assert.equal(f.polls.length,0);
  for(let i=0;i<10000;i++)f.onScriptOutput('<Thoughts>RP-Guide [[imgstart]]</Thoughts>\n'+f.prose+'\nRP-Guide\nSTATUS'+'x'.repeat(i));await f.fire();assert.equal(f.scans(),3);
  f.msg.data=f.prose+'\nRP-Guide\nSTATUS';
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
  assert.equal(f.calls[1].path,'/v1/jobs/commit-output');assert.equal(f.polls.length,1);
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await tick();assert.equal(f.calls.length,2);
  f.msg.data='[[@inrayspinner::j_0::832::1216]][[@inray::card::inxshot_test.webp]]\n'+f.msg.data;
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await tick();assert.equal(f.calls.length,2,'baked output notifications must not generate again');
  assert.doesNotMatch(source,/querySelector|MutationObserver|setInterval\(|runAutoGenFromDom|scheduleAutoGenOnReply/);
});

test('percent retirement build guard rejects missing or drifted frozen viewer readers',()=>{
  const expressions=['c?.y_percent ?? c?.anchor_percent ?? c?.read_percent','e?.y_percent ?? e?.anchor_percent ?? e?.read_percent','Q.y_percent ?? Q.anchor_percent ?? Q.read_percent'];
  const fixture=[expressions[0],expressions[0],expressions[1],expressions[1],expressions[2]].join('\n');
  assert.doesNotMatch(retirePercentPlacement(fixture),/y_percent/);
  assert.throws(()=>retirePercentPlacement(fixture.replace(expressions[2],'changed')),/percent placement drift/);
  assert.throws(()=>retirePercentPlacement(''),/percent placement drift/);
});
test('built-in marker triggers at final output without intermediate callbacks or keyword toggle',async()=>{
  const f=fixture({stream_keywords_enabled:false,auto_gen_on_reply:false});
  f.msg.data=f.prose+'\n[[imgstart]]\nSTATUS';f.scope.chat.isStreaming=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
  assert.deepEqual(f.calls.map(c=>c.path),['/v1/jobs/create','/v1/jobs/commit-output']);
  assert.equal(f.calls[0].body.assistant_text,f.prose);
});
test('thought-only signals do nothing; switching chats cancels without attaching',async()=>{
  const f=fixture();f.onScriptOutput('<think>'+f.prose+' [[imgstart]]');await f.fire();assert.equal(f.calls.length,0);
  f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();assert.equal(f.calls.length,1);
  f.omniKeywordScope({...f.scope,chatId:'other'});await tick();
  assert.equal(f.calls[1].body.cancel,true);assert.equal(f.polls.length,0);
});
test('expiry with the reply gone cancels a pending job, and a later stream can start afresh',async()=>{
  const f=fixture();f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();
  f.scope.chat.isStreaming=false;f.scope.chat.message.pop();
  await f.fire(3000);await tick();assert.equal(f.calls[1].body.cancel,true);
  // A new reply starts streaming.
  f.scope.chat.isStreaming=true;f.scope.chat.message.push(f.msg);
  f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();assert.equal(f.calls[2].path,'/v1/jobs/create');
});

test('keyword OFF and ordinary chunks perform no host chat reads or generation',async()=>{
  const f=fixture({stream_keywords_enabled:false});
  for(let i=0;i<20;i++){f.onScriptOutput(f.prose+' RP-Guide '+i);await f.fire();}
  assert.equal(f.reads(),0);assert.equal(f.calls.length,0);
  // The quiet check ends a run that started nothing without reading the chat.
  await f.fire(3000);await tick();assert.equal(f.timers.size,0);assert.equal(f.reads(),0);
});

test('line mode sends 1-10 and 11-20 during streaming, then commits both without a tail or keyword duplicate',async()=>{
  const f=fixture({stream_lines_enabled:true,stream_lines_count:10});
  const lines=n=>Array.from({length:n},(_,i)=>`Narrative line ${i+1}, long enough to depict.`).join('\n');
  for(let n=1;n<=25;n++){f.onScriptOutput(lines(n)+'\n');await f.fire();}
  assert.deepEqual(f.calls.map(c=>[c.body.stream_line_start,c.body.stream_line_end]),[[1,10],[11,20]]);
  assert.equal(f.polls.length,0,'no UI job polling before committed output');
  assert.equal(f.reads(),1,'all sibling jobs share one captured target');
  f.msg.data=lines(25)+'\nRP-Guide\nSTATUS';f.scope.chat.isStreaming=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
  assert.equal(f.calls.length,3);
  assert.deepEqual(Array.from(f.calls.at(-1).body.job_ids),['j1','j2']);
  assert.equal(f.galleries.length,0);
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await tick();assert.equal(f.calls.length,3);
  f.jobStates.set('j1','tagging');await f.fire(1);
  assert.equal(f.galleries.length,1);
  assert.equal(f.t.activeJobId,'j1','a later completed batch cannot end polling of the earlier tagger');
  f.jobStates.set('j1','done');await f.fire();
  assert.equal(f.galleries.length,2);assert.equal(f.t.pollTimer,null);
});
const shot=(n,extra='')=>`[[inx${n}]]{"place":"room, indoor","aspect":"portrait","characters":[{"name":"Harin","action":"waving"}]${extra}}[[/inx${n}]]`;
test('streaming tags ask where the reply goes once, as it starts: a block closed later starts at once, whatever the host says by then',async()=>{
  const f=fixture({stream_inline_tags:true});
  f.onScriptOutput('First narrative line, long enough to depict.');await tick();await tick();
  assert.equal(f.reads(),1,'asked with the first chunk, before any block');
  // Later the host answers as if the reply were done (behind 옴니 뷰어's calls it answered after the stream):
  // the address it gave at the start is the one used, so the block need not wait for the reply's end.
  f.scope.chat.isStreaming=false;
  f.onScriptOutput(['First narrative line, long enough to depict.',shot(1),'Second line.'].join('\n'));await f.fire();await tick();
  assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1,'the block started mid-stream');
  assert.equal(f.reads(),1,'and nothing was asked again');
});
test('a reply Risu ends without completion (an error or Stop) is committed as it stands, so its images bake',async()=>{
  const f=fixture({stream_inline_tags:true});
  const reply=['First narrative line, long enough to depict.',shot(1),'Second line of the scene.',shot(2),'Third line, cut off by an err'];
  for(let n=1;n<=reply.length;n++){f.onScriptOutput(reply.slice(0,n).join('\n'));await f.fire();}
  const creates=()=>f.calls.filter(c=>c.path.endsWith('/create'));
  assert.equal(creates().length,2);
  // Risu kept what it got, turned streaming off and never sent the completion signal.
  f.msg.data=reply.join('\n');f.scope.chat.isStreaming=false;
  await f.fire(3000);await tick();
  assert.equal(f.calls.filter(c=>c.path==='/v1/jobs/commit-output').length,0,'3 quiet seconds, streaming off: 2 more for a completion on its way');
  await f.fire(2000);await tick();await tick();
  const commit=f.calls.find(c=>c.path==='/v1/jobs/commit-output');
  assert.ok(commit,'committed, not cancelled');
  assert.notEqual(commit.body.cancel,true);
  assert.deepEqual(Array.from(commit.body.job_ids),['j1','j2'],'both blocks bake into the partial reply');
  assert.equal(commit.body.assistant_text,reply.join('\n'));
  // Its completion arriving late, even with finished text, is not a second commit.
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data+' (post-processed)'),true);await tick();
  assert.equal(f.calls.filter(c=>c.path==='/v1/jobs/commit-output').length,1);
  assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,2,'and starts nothing');
});
test('a completion right after streaming stops wins over the quiet check',async()=>{
  const f=fixture({stream_inline_tags:true});
  const reply=['First narrative line, long enough to depict.',shot(1),'Done.'];
  for(let n=1;n<=reply.length;n++){f.onScriptOutput(reply.slice(0,n).join('\n'));await f.fire();}
  f.msg.data=reply.join('\n');f.scope.chat.isStreaming=false;
  await f.fire(3000);await tick();
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
  await f.fire(2000);await tick();await tick();
  assert.equal(f.calls.filter(c=>c.path==='/v1/jobs/commit-output').length,1,'one commit, from the completion');
});
test('a stream still running after 3 quiet seconds is waited for, then committed once it ends',async()=>{
  const f=fixture({stream_inline_tags:true});
  const reply=['First narrative line, long enough to depict.',shot(1),'More.'];
  for(let n=1;n<=reply.length;n++){f.onScriptOutput(reply.slice(0,n).join('\n'));await f.fire();}
  await f.fire(3000);await tick();
  assert.equal(f.calls.filter(c=>c.path==='/v1/jobs/commit-output').length,0,'a long pause cancels nothing');
  assert.ok([...f.timers.values()].some(row=>row.ms===6000),'and is read again later, not every 3 seconds');
  f.msg.data=reply.join('\n');f.scope.chat.isStreaming=false;
  await f.fire(6000);await tick();await f.fire(2000);await tick();await tick();
  const commit=f.calls.find(c=>c.path==='/v1/jobs/commit-output');
  assert.ok(commit && commit.body.cancel!==true,'committed when it ended');
});

test('an active stream keeps its pending job through a long pause but eventually expires',async()=>{
  const f=fixture();
  f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();
  f.advance(29*60000);
  await f.fire(3000);await tick();
  assert.equal(f.calls.length,1);
  f.advance(61000);
  await f.fire(6000);await tick();
  assert.equal(f.calls[1].body.cancel,true);
});
test('inline output binds the completed ID only for the same streamed blocks',async()=>{
  for(const mode of ['same','unrelated','different chat','old still present']){
    const f=fixture({stream_inline_tags:true});
    f.msg.data=f.prose+'\n'+shot(1);
    f.onScriptOutput(f.msg.data);await f.fire();
    assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
    const msg={...f.msg,chatId:'completed',data:mode==='unrelated'?f.prose+'\n'+shot(1).replace('room','garden'):f.msg.data+'\nEnd.'};
    const arg=f.arg();
    arg.chat={...arg.chat,isStreaming:false,message:[arg.chat.message[0],msg]};
    if(mode==='different chat')arg.chat.id='different';
    if(mode==='old still present')arg.chat.message.push(f.msg);
    await f.onChatOutput(arg);await tick();
    const sent=f.calls.filter(c=>c.path.endsWith('/commit-output')&&!c.body.cancel);
    assert.equal(sent.length,mode==='same'?1:0,mode);
    if(sent.length)assert.equal(sent[0].body.output_message_id,'completed');
  }
});

test('streaming tags: each closed block starts one tagger-free job at its line, once; line batches and keywords stay off',async()=>{
  const f=fixture({stream_inline_tags:true,stream_lines_enabled:true,stream_lines_count:2,stream_keywords_enabled:true});
  const reply=['First narrative line, long enough to depict.',shot(1),'Second line of the scene.','Third line here. RP-Guide','[[inx2]]{"place":"ro'];
  for(let n=1;n<=reply.length;n++){f.onScriptOutput(reply.slice(0,n).join('\n'));await f.fire();}
  const creates=()=>f.calls.filter(c=>c.path.endsWith('/create'));
  assert.equal(creates().length,1,'a block still being written starts nothing; no line batch or keyword job');
  const body=creates()[0].body;
  assert.deepEqual([body.stream_line_start,body.stream_line_end,body.inline_block],[1,1,1]);
  assert.equal(body.assistant_text,'First narrative line, long enough to depict.','the job sees exactly the prose before its block');
  assert.deepEqual(body.inline_tagged.scenes[0].shots[0].characters,[{name:'Harin',action:'waving'}]);
  assert.equal(body.lorebook.length,0,'no tagger, so no lorebook read');
  const full=[...reply.slice(0,4),shot(2,',"new_characters":[{"name":"Minsu"}]'),'Last line.'];
  f.onScriptOutput(full.join('\n'));await f.fire();f.onScriptOutput(full.join('\n')+' ');await f.fire();
  assert.deepEqual(creates().map(c=>[c.body.inline_block,c.body.stream_line_start]),[[1,1],[2,3]],'block 2 follows line 3; nothing repeats');
  assert.equal(creates()[1].body.inline_tagged.new_characters[0].name,'Minsu');
  f.msg.data=full.join('\n');f.scope.chat.isStreaming=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
  assert.equal(creates().length,2,'completion adds no tagger job for a reply that carries blocks');
  assert.deepEqual(Array.from(f.calls.at(-1).body.job_ids),['j1','j2']);
});
test('streaming tags: a shot drafted in the thoughts never starts a job, while streaming or at completion',async()=>{
  const f=fixture({stream_inline_tags:true});
  const thinking=['<Thoughts>','Plan the scene. '+shot(1),'Still thinking.'];
  f.onScriptOutput(thinking.join('\n'));await f.fire();
  assert.equal(f.calls.length,0,'an unclosed <Thoughts> is reasoning while it streams');
  const reply=[...thinking,'</Thoughts>','First narrative line, long enough to depict.',shot(1),'Last line.'].join('\n');
  f.onScriptOutput(reply);await f.fire();
  const creates=()=>f.calls.filter(c=>c.path.endsWith('/create'));
  assert.equal(creates().length,1,'only the story block');
  assert.equal(creates()[0].body.assistant_text,'First narrative line, long enough to depict.');
  f.msg.data=reply;f.scope.chat.isStreaming=false;f.omniCommitStreamReply(f.arg(),f.msg,reply);await tick();
  assert.equal(creates().length,1,'completion adds nothing for the draft');
});
test('streaming tags with 이미지 바로 생성 off: nothing starts while streaming; completion parks every block in one call',async()=>{
  const f=fixture({stream_inline_tags:true,stream_inline_autogen:false});
  const reply=['First narrative line, long enough to depict.',shot(1),'Second line of the scene.','[[inx2]]unreadable[[/inx2]]','Last line.'].join('\n');
  for(let n=1;n<=reply.length;n+=40){f.onScriptOutput(reply.slice(0,n));await f.fire();}
  assert.equal(f.calls.length,0,'no job, no target read while the reply streams');
  f.msg.data=reply;f.scope.chat.isStreaming=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,reply),true,'the reply is handled: no ordinary auto-generation on top');await tick();
  assert.deepEqual(f.calls.map(c=>c.path),['/v1/inline-tags/park']);
  const body=f.calls[0].body;
  assert.equal(body.assistant_text,reply);assert.equal(body.host_message_id,'m');
  assert.equal(JSON.stringify(body.blocks.map(b=>[b.n,b.line,!!b.tagged])),'[[1,1,true],[2,2,false]]','a broken block parks too; its tap asks the tagger');
  f.omniCommitStreamReply(f.arg(),f.msg,reply);await tick();assert.equal(f.calls.length,1,'one park per reply');
});
test('inline requests ignore obsolete per-chat POV decisions',async()=>{
  for(const chatId of ['room','other']){
    const f=fixture({stream_inline_tags:true});
    f.context.__OMNI_INLINE_TAGS__={requestScope:()=>({characterId:'c',chatId,povAllowed:false})};
    f.msg.data=f.prose+'\n'+shot(1);f.scope.chat.isStreaming=false;
    f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await tick();
    assert.equal(f.calls.find(c=>c.path.endsWith('/create')).body.inline_pov_allowed,undefined);
  }
});
test('a leading illustration uses the first prose line without a tagger',async()=>{
  const f=fixture({stream_inline_tags:true,auto_gen_on_reply:true});
  const text='[[inx1]]{"place":"room"[[/inx1]]\nFirst line of the story.';
  f.msg.data=text;f.scope.chat.isStreaming=false;
  f.omniCommitStreamReply(f.arg(),f.msg,text);await tick();
  const create=f.calls.find(c=>c.path.endsWith('/create')).body;
  assert.equal(create.inline_tagged.scenes[0].place,'room');
  assert.equal(create.stream_line_end,1);
});
test('streaming tags: a broken block keeps its slot and asks the tagger; a reply with no block yields to auto-generation',async()=>{
  const f=fixture({stream_inline_tags:true,auto_gen_on_reply:true});
  const text='Opening line of prose here.\n[[inx1]]unreadable[[/inx1]]\nMore prose.';
  f.msg.data=text;f.scope.chat.isStreaming=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,text),true);await tick();
  const create=f.calls.find(c=>c.path.endsWith('/create')).body;
  assert.equal(create.inline_block,1);assert.equal(create.inline_tagged,undefined,'no shot: the job runs the tagger for this one slot');
  const g=fixture({stream_inline_tags:true,auto_gen_on_reply:true});
  g.msg.data='Plain reply without any block, long enough.';g.scope.chat.isStreaming=false;
  assert.equal(g.omniCommitStreamReply(g.arg(),g.msg,g.msg.data),false,'the ordinary reply listener owns a reply with no block');
  await tick();assert.equal(g.calls.length,0);
});

test('line mode handles a final short reply and a final burst without streaming callbacks',async()=>{
  for(const count of [8,25]) {
    const f=fixture({stream_lines_enabled:true,stream_lines_count:10,auto_gen_on_reply:true});
    f.msg.data=Array.from({length:count},(_,i)=>`Final prose line ${i+1}, describing a scene.`).join('\n');
    f.scope.chat.isStreaming=false;
    assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),true);await tick();
    const creates=f.calls.filter(c=>c.path.endsWith('/create'));
    assert.deepEqual(creates.map(c=>[c.body.stream_line_start,c.body.stream_line_end]),count===8?[[1,8]]:[[1,10],[11,20]]);
    assert.equal(f.calls.at(-1).path,'/v1/jobs/commit-output');
    await f.fire(1);assert.equal(f.galleries.length,1);assert.equal(f.t.pollTimer,null);
  }
});

test('final 80-percent tails create one additional global range, while smaller tails stay skipped',async()=>{
  for(const [size,tail,accepted] of [[10,7,false],[10,8,true],[30,23,false],[30,24,true]]) {
    const f=fixture({stream_lines_enabled:true,stream_lines_count:size,auto_gen_on_reply:true});
    const text=Array.from({length:size+tail},(_,i)=>`Final narrative line ${i+1}, describing a scene.`).join('\n');
    f.onScriptOutput(text+'\n');await f.fire();
    assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
    f.msg.data=text;f.scope.chat.isStreaming=false;
    assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,text),true);await tick();
    assert.deepEqual(f.calls.filter(c=>c.path.endsWith('/create')).map(c=>[c.body.stream_line_start,c.body.stream_line_end]),accepted?[[1,size],[size+1,size+tail]]:[[1,size]]);
    const commits=f.calls.filter(c=>c.path.endsWith('/commit-output'));
    assert.equal(commits.length,1);assert.equal(commits[0].body.job_ids.length,accepted?2:1);
    f.omniCommitStreamReply(f.arg(),f.msg,text);await tick();assert.equal(f.calls.filter(c=>c.path.endsWith('/commit-output')).length,1);
  }
});

test('an entire response below 80 percent yields to ordinary reply auto-generation',async()=>{
  for(const [size,total] of [[10,7],[30,23],[50,20]]) {
    const f=fixture({stream_lines_enabled:true,stream_lines_count:size,auto_gen_on_reply:true});
    const text=Array.from({length:total},(_,i)=>`Final narrative line ${i+1}, describing a scene.`).join('\n');
    f.msg.data=text;f.scope.chat.isStreaming=false;
    assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,text),false,'no line request leaves the ordinary committed listener in control');
    await tick();assert.equal(f.calls.length,0);
    assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,text),false);await tick();assert.equal(f.calls.length,0);
  }
});

test('50-line mode with a 20-line reply follows the actual auto-generation toggle and character limit once',async()=>{
  for(const [enabled,limited,expected] of [[true,false,1],[false,false,0],[true,true,0]]) {
    const f=fixture({stream_lines_enabled:true,stream_lines_count:50,auto_gen_on_reply:enabled,auto_gen_char_limit_enabled:limited,auto_gen_char_limit:2000,image_min:4,image_max:4});
    const text=Array.from({length:20},(_,i)=>`Final narrative line ${i+1}, describing a scene.`).join('\n');
    f.onScriptOutput(text+'\n');await f.fire();
    assert.equal(f.calls.length,0,'no line request while streaming');
    f.msg.data=text;f.scope.chat.isStreaming=false;
    await f.onChatOutput(f.arg());await tick();
    await f.onChatOutput(f.arg());await tick();
    assert.equal(f.autoGenerations.length,expected,'real committed listener preserves ON/OFF, character threshold and dedupe');
    assert.equal(f.calls.filter(c=>c.path.endsWith('/create') || c.path.endsWith('/commit-output')).length,0);
    if(expected){assert.equal(f.autoGenerations[0].text,text);assert.equal(f.autoGenerations[0].force,false);}
    assert.equal(f.t.backendSettings.card.image_max,4,'ordinary generation keeps its general image budget');
  }
});

test('a full or qualifying final line batch blocks ordinary auto-generation even with a zero image budget',async()=>{
  for(const [total,stream,max] of [[40,false,2],[70,true,2],[50,true,0]]) {
    const f=fixture({stream_lines_enabled:true,stream_lines_count:50,stream_lines_image_min:0,stream_lines_image_max:max,auto_gen_on_reply:true});
    const text=Array.from({length:total},(_,i)=>`Final narrative line ${i+1}, describing a scene.`).join('\n');
    if(stream){f.onScriptOutput(text+'\n');await f.fire();}
    f.msg.data=text;f.scope.chat.isStreaming=false;
    await f.onChatOutput(f.arg());await tick();
    await f.onChatOutput(f.arg());await tick();
    assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
    assert.equal(f.calls.filter(c=>c.path.endsWith('/commit-output') && !c.body.cancel).length,1);
    assert.equal(f.autoGenerations.length,0,'a line tagging request already owns the reply regardless of its image count');
  }
});
test('line batches keep paid work and L ranges when the same reply body changes',async()=>{
  const f=fixture({stream_lines_enabled:true,stream_lines_count:2});
  f.onScriptOutput(f.prose+'\n');await f.fire();assert.equal(f.calls.length,1);
  const replaced='Entirely new first narrative paragraph.\nEntirely new second narrative paragraph.\n';
  f.onScriptOutput(replaced);await f.fire();
  assert.equal(f.calls.length,1,'body changes cannot restart a paid range');
  f.msg.data=replaced+'A third paragraph long enough.\nA fourth paragraph long enough.';
  f.scope.chat.isStreaming=false;
  await f.onChatOutput(f.arg());await tick();
  assert.deepEqual(f.calls.filter(c=>c.path.endsWith('/create')).map(c=>[c.body.stream_line_start,c.body.stream_line_end]),[[1,2],[3,4]]);
  assert.equal(f.calls.filter(c=>c.body.cancel).length,0);
  assert.equal(f.calls[0].body.stream_id,f.calls[1].body.stream_id);
});

test('96 prose lines at size 20 tag five ranges once and sound only after the whole reply finishes',async()=>{
 for(const enabled of [false,true]) {
  const f=fixture({stream_lines_enabled:true,stream_lines_count:20,image_done_sound:enabled});
  const lines=n=>Array.from({length:n},(_,i)=>`Narrative paragraph ${i+1}, long enough for an image.`).join('\n');
  for(const n of [20,40,60,80,96]){f.onScriptOutput('<think>hidden\nhidden again</think>\n'+lines(n)+'\n');await f.fire();}
  assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,4);
  for(let n=1;n<=5;n++)f.jobStates.set('j'+n,'generating');
  f.msg.data=lines(96).replace('paragraph 1,','paragraph one,');f.scope.chat.isStreaming=false;
  await f.onChatOutput(f.arg());await tick();
  assert.deepEqual(f.calls.filter(c=>c.path.endsWith('/create')).map(c=>[c.body.stream_line_start,c.body.stream_line_end]),[[1,20],[21,40],[41,60],[61,80],[81,96]]);
  assert.equal(f.calls.filter(c=>c.body.cancel).length,0);
  await f.fire(1);assert.equal(f.sounds.length,0);
  for(let n=1;n<=4;n++)f.jobStates.set('j'+n,'done');
  await f.fire();assert.equal(f.sounds.length,0,'one pending image group must suppress completion sound');
  f.jobStates.set('j5','done');await f.fire();
  assert.equal(f.sounds.length,enabled?1:0);
  await f.onChatOutput(f.arg());await tick();await f.fire();
  assert.equal(f.sounds.length,enabled?1:0,'duplicate output cannot replay the sound');
 }
});

test('line groups with no generated images or a failed batch do not play a completion sound',async()=>{
 for(const state of [{state:'done',progress:{shot_count:0,shot_done:0}},{state:'error',progress:{shot_count:1,shot_done:0}}]) {
  const f=fixture({stream_lines_enabled:true,stream_lines_count:2,image_done_sound:true});
  f.onScriptOutput(f.prose+'\n');await f.fire();
  f.jobStates.set('j1',state);f.scope.chat.isStreaming=false;
  await f.onChatOutput(f.arg());await tick();await f.fire(1);
  assert.equal(f.sounds.length,0);
 }
});

test('a toast write failure cannot stop line progress, final refresh or completion sound',async()=>{
 for(const failAt of ['streaming','done']) {
  let failPaint=false,lastView;
  const f=fixture({stream_lines_enabled:true,stream_lines_count:10,image_done_sound:true},async()=>{
    if(failPaint)throw new Error('Instance not found or released');
    lastView=progressToastView(f.t.jobProgress,40000);
  });
  const text=Array.from({length:30},(_,i)=>`Narrative line ${i+1}, long enough to depict.`).join('\n');
  f.onScriptOutput(text+'\n');await f.fire();
  for(const [i,total] of [2,2,1].entries())f.jobStates.set('j'+(i+1),{state:'done',progress:{shot_count:total,shot_done:total}});
  await f.fire(1);
  assert.equal(lastView.detail,'태깅 3/3구간 · 이미지 5/5장 · 응답 출력 중');
  if(failAt==='done') {
    f.msg.data=text;f.scope.chat.isStreaming=false;
    await f.onChatOutput(f.arg());await tick();
  }
  failPaint=true;
  const timer=f.t.pollTimer, poll=f.timers.get(timer);
  assert.ok(poll,'the live group has a scheduled progress check');
  f.timers.delete(timer);
  await assert.doesNotReject(poll.fn);
  failPaint=false;
  if(failAt==='streaming') {
    assert.ok(f.timers.has(f.t.pollTimer),'a failed toast write must leave the next check scheduled');
    f.msg.data=text;f.scope.chat.isStreaming=false;
    await f.onChatOutput(f.arg());await tick();await f.fire();
    assert.equal(lastView.title,'선행 생성 완료');
    assert.doesNotMatch(lastView.detail,/응답 출력 중/);
  }
  assert.equal(f.t.jobProgress.state,'done');assert.equal(f.t.pollTimer,null);
  assert.equal(f.galleries.length,1,'completion must still refresh the saved images');
  assert.equal(f.sounds.length,1,'a toast error must not suppress the enabled completion sound');
  await f.onChatOutput(f.arg());await tick();await f.fire();
  assert.equal(f.calls.filter(call=>call.path.endsWith('/create')).length,3,'the fix cannot create more image jobs');
  assert.equal(f.calls.filter(call=>call.path.endsWith('/commit-output')).length,1);
  assert.equal(f.sounds.length,1);
 }
});

test('turning line mode off before the completion event cancels its pending ranges',async()=>{
  const f=fixture({stream_lines_enabled:true,stream_lines_count:2,stream_keywords_enabled:false});
  f.onScriptOutput(f.prose+'\n');await f.fire();assert.equal(f.calls.length,1);
  f.t.backendSettings.card.stream_lines_enabled=false;
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.prose),false);await tick();
  assert.equal(f.calls.length,2);assert.equal(f.calls[1].body.cancel,true);
  assert.equal(f.galleries.length,0);
});

test('a host target unavailable during streaming can be bound once at committed output',async()=>{
  const f=fixture({stream_lines_enabled:true,stream_lines_count:2});
  f.scope.chat.isStreaming=false;
  f.onScriptOutput(f.prose+'\n');await f.fire();assert.equal(f.calls.length,0);
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.prose),true);await tick();
  assert.deepEqual(f.calls.map(c=>c.path),['/v1/jobs/create','/v1/jobs/commit-output']);
  assert.equal(f.calls[0].body.stream_line_start,1);assert.equal(f.calls[0].body.stream_line_end,2);
});

test('a temporarily unavailable line target recovers during output without losing or repeating ranges',async()=>{
 for(const rewrite of [false,true]) {
  const views=[];
  const f=fixture({stream_lines_enabled:true,stream_lines_count:20},async()=>views.push(progressToastView(f.t.jobProgress)));
  const lines=n=>Array.from({length:n},(_,i)=>`Narrative paragraph ${i+1}, long enough for an image.`).join('\n');
  f.scope.chat.isStreaming=false;
  f.onScriptOutput(lines(20)+'\n');await f.fire();
  assert.equal(f.calls.length,0);
  f.scope.chat.isStreaming=true;
  const updated=n=>rewrite?lines(n).replace('paragraph 1,','paragraph one,'):lines(n);
  f.onScriptOutput(updated(40)+'\n');await f.fire();
  assert.deepEqual(f.calls.filter(c=>c.path.endsWith('/create')).map(c=>[c.body.stream_line_start,c.body.stream_line_end]),[[1,20],[21,40]]);
  await f.fire(1);
  assert.match(views.at(-1).detail,/응답 출력 중/,'the progress toast must appear before output completes');
  for(const n of [60,80]){f.onScriptOutput(updated(n)+'\n');await f.fire();}
  assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,4);
  f.msg.data=updated(96);f.scope.chat.isStreaming=false;
  await f.onChatOutput(f.arg());await tick();
  const requests=f.calls.filter(c=>c.path.endsWith('/create'));
  assert.deepEqual(requests.map(c=>[c.body.stream_line_start,c.body.stream_line_end]),[[1,20],[21,40],[41,60],[61,80],[81,96]]);
  assert.equal(new Set(requests.map(c=>c.body.stream_id)).size,1);
  assert.equal(f.calls.filter(c=>c.body?.cancel).length,0);
 }
});

test('unchanged snapshots retry an unbound line target without generating again at completion',async()=>{
 const f=fixture({stream_lines_enabled:true,stream_lines_count:2});
 f.scope.chat.isStreaming=false;
 f.onScriptOutput(f.prose+'\n');await f.fire();
 f.scope.chat.isStreaming=true;
 f.onScriptOutput(f.prose+'\n');await f.fire();
 assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
 f.scope.chat.isStreaming=false;
 await f.onChatOutput(f.arg());await tick();
 assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
 assert.equal(f.calls.filter(c=>c.path.endsWith('/commit-output')&&!c.body.cancel).length,1);
});

test('a delayed streaming capture cannot replace the committed message or duplicate line requests',async()=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 const f=fixture({stream_lines_enabled:true,stream_lines_count:2},undefined,(scope,reads)=>reads===1?pending:scope);
 f.onScriptOutput(f.prose+'\n');await f.fire();
 assert.equal(f.calls.length,0);
 f.scope.chat.isStreaming=false;
 await f.onChatOutput(f.arg());await tick();
 assert.deepEqual(f.calls.map(c=>c.path),['/v1/jobs/create','/v1/jobs/commit-output']);
 release({...f.scope,chat:{isStreaming:true,message:[{role:'char',chatId:'old-message'}]}});
 await tick();await f.fire(1);
 assert.equal(f.calls.filter(c=>c.path.endsWith('/create')).length,1);
 assert.equal(f.calls[0].body.host_message_id,'m');
 assert.equal(f.calls.filter(c=>c.body?.cancel).length,0);
 assert.equal(f.t.jobProgress.state,'done');
 assert.equal(f.galleries.length,1);
});

test('cached viewer rows cannot cancel a newly captured streaming message',async()=>{
  const f=fixture();f.onScriptOutput(f.prose+'[[imgstart]]');await f.fire();
  assert.equal(f.calls.length,1);
  f.omniKeywordScope({...f.scope,chat:{message:[]}});await tick();
  assert.equal(f.calls.length,1);
  f.msg.data=f.prose+'[[imgstart]]';
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await tick();
  assert.equal(f.calls[1].path,'/v1/jobs/commit-output');
  assert.equal(f.calls[1].body.cancel,undefined);
});

// 「새 캐릭터를 맨 앞에 쓰기」: the cast block registers the reply's new people; its shot blocks leave them to it.
const cast='[[inxc]]{"place":"room, indoor","new_characters":[{"name":"Mina","appearance":"short black hair"}]}[[/inxc]]';
const casts=f=>f.calls.filter(c=>c.path==='/v1/inline-tags/cast');
// Behind a long chat the address read came back after the stream: "not streaming", no address.
const lateRead=scope=>({...scope,chat:{...scope.chat,isStreaming:false}});
const settle=async()=>{for(let i=0;i<8;i++)await tick();};
test('an emitted inxc registers once before the shot even when cast-first prompting is off',async()=>{
  for(const entry of [
    {new_characters:[{name:'리나',appearance:'green eyes'}]},
    {new_costumes:[{name:'태희',costumes:[{name:'bloomers_gym',attire:'white gym shirt'}]}]},
  ]){
    const f=fixture({stream_inline_tags:true,stream_inline_cast_first:true,stream_fill_looks:false});
    f.context.__OMNI_CARD_NOW__=()=>({...f.t.backendSettings.card,stream_inline_cast_first:false});
    const reply=['@@inxc@@'+JSON.stringify(entry)+'@@/inxc@@','First narrative line, long enough to depict.',shot(1)].join('\n');
    f.onScriptOutput(reply);await f.fire();await settle();
    assert.equal(casts(f).length,1);
    assert.deepEqual(JSON.parse(casts(f)[0].body.body),entry);
    assert.ok(f.calls.indexOf(casts(f)[0])<f.calls.findIndex(c=>c.path.endsWith('/create')));
    f.msg.data=reply;f.scope.chat.isStreaming=false;
    await f.onChatOutput(f.arg());await settle();
    assert.equal(casts(f).length,1);
  }
});
test('the cast goes with the reply\'s address as soon as it is known, ahead of its first picture, and once',async()=>{
  const f=fixture({stream_inline_tags:true});
  const reply=[cast,'First narrative line, long enough to depict.',shot(1),'Second line.'];
  f.onScriptOutput(reply.join('\n'));await f.fire();await settle();
  assert.equal(casts(f).length,1,'sent while streaming');
  const order=f.calls.map(c=>c.path).filter(p=>p==='/v1/inline-tags/cast'||p.endsWith('/create'));
  assert.deepEqual(order,['/v1/inline-tags/cast','/v1/jobs/create'],'ahead of the first picture');
  assert.deepEqual([casts(f)[0].body.character_id,casts(f)[0].body.chat_id,casts(f)[0].body.host_message_id],['c','room','m'],'with the message, so the reply\'s place is kept');
  assert.match(casts(f)[0].body.body,/"Mina"/);
  f.msg.data=reply.join('\n');f.scope.chat.isStreaming=false;
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await settle();
  assert.equal(casts(f).length,1,'not again with the reply\'s end');
});
test('an address read that comes back after the stream has ended no longer drops the cast: it goes with the reply\'s end',async()=>{
  const f=fixture({stream_inline_tags:true},undefined,lateRead);
  const reply=[cast,'First narrative line, long enough to depict.',shot(1),'Second line.'];
  f.onScriptOutput(reply.slice(0,2).join('\n'));await f.fire();await settle();
  f.onScriptOutput(reply.join('\n'));await f.fire();await settle();
  assert.equal(casts(f).length,0,'no address while streaming: it waits, with the shot block');
  f.msg.data=reply.join('\n');
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await settle();
  assert.equal(casts(f).length,1,'sent with the reply\'s end');
  assert.equal(casts(f)[0].body.host_message_id,'m');
});
test('a reply with a cast and no picture still registers its people as its run ends',async()=>{
  const f=fixture({stream_inline_tags:true},undefined,lateRead);
  const reply=[cast,'First narrative line, long enough to depict.','No pictures this time.'];
  f.onScriptOutput(reply.join('\n'));await f.fire();await settle();
  f.msg.data=reply.join('\n');
  assert.equal(f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data),false,'no pictures: the run is cancelled here');
  await settle();
  assert.equal(casts(f).length,1,'its cast went anyway');
});
test('a cast that failed goes once more with the reply\'s end, and never again once sent',async()=>{
  const f=fixture({stream_inline_tags:true});
  const sendTo=f.context.K;let failures=1;
  f.context.K=async(path,options)=>{const result=await sendTo(path,options);if(path==='/v1/inline-tags/cast'&&failures>0){failures--;return {ok:false,error:{message:'busy'}};}return result;};
  const reply=[cast,'First narrative line, long enough to depict.',shot(1),'Second line.'];
  f.onScriptOutput(reply.join('\n'));await f.fire();await settle();
  f.onScriptOutput(reply.join('\n')+' More.');await f.fire();await settle();
  assert.equal(casts(f).length,1,'one try while streaming, not one per chunk');
  f.msg.data=reply.join('\n')+' More.';f.scope.chat.isStreaming=false;
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data);await settle();
  assert.equal(casts(f).length,2,'once more with the reply\'s end');
  f.omniCommitStreamReply(f.arg(),f.msg,f.msg.data+' ');await settle();
  assert.equal(casts(f).length,2,'and never after it went');
});
test('with the chat request\'s own scope, the reply\'s address reads only the open chat, never the whole bot',async()=>{
  const f=fixture({stream_inline_tags:true});
  const sent={sessionId:'s',characterId:'c',chatId:'room',charIndex:0,chatIndex:0,characterName:'Harin',chatName:'room',
    character:{name:'Harin',description:'as the request read her',personality:'calm'}};
  f.context.__OMNI_INLINE_TAGS__={requestScope:()=>sent};
  f.onScriptOutput(['First narrative line, long enough to depict.',shot(1),'Second line.'].join('\n'));await f.fire();await settle();
  assert.equal(f.reads(),0,'no whole read of the bot (Z)');
  const job=f.calls.find(c=>c.path.endsWith('/create'));
  assert.ok(job,'the block started mid-stream');
  assert.deepEqual([job.body.character_id,job.body.chat_id,job.body.host_message_id],['c','room','m']);
  assert.equal(job.body.character_description,'as the request read her','the bot as the request read it');
  // Another chat open by now: the request's scope is not it, so the whole read stands as before.
  const g=fixture({stream_inline_tags:true});
  g.context.__OMNI_INLINE_TAGS__={requestScope:()=>({...sent,chatIndex:3})};
  g.onScriptOutput(['First narrative line, long enough to depict.',shot(1),'Second line.'].join('\n'));await g.fire();await settle();
  assert.equal(g.reads(),1);
});

test('position markers: one tag request per pair, repeat signal ignored, only odd tail flushed on output',async()=>{
  // A short-reply limit applies only to rescue, never to slots the reply already supplied.
  const f=fixture({stream_timing:'during',omni_helper_prompt:true,stream_keywords_enabled:false,stream_inline_autogen:false,stream_rescue:true,
    auto_gen_char_limit_enabled:true,auto_gen_char_limit:500});
  const send=async text=>{
    f.msg.data=text;
    runInNewContext("omniKeywordRun ||= omniNewKeywordRun(omniKeywordIdentity(hostScope,1));omniKeywordRun.identity=omniKeywordIdentity(hostScope,1);omniKeywordRun.text=hostScope.chat.message[1].data;omniScanInlineRun(omniKeywordRun)",Object.assign(f.context,{hostScope:f.scope}));
    await tick();
  };
  const first=f.prose+'\n[[inx1:portrait]]',pair=first+'\nThe door opens.\n[[inx2:comic:square]]';
  const creates=()=>f.calls.filter(c=>c.path.endsWith('/create')).map(c=>c.body);
  await send(first);assert.equal(creates().length,0);
  await send(pair);await send(pair);assert.equal(creates().length,1);
  const last=pair+'\nA visitor enters.\n[[inx3:landscape]]';
  await send(last);assert.equal(creates().length,1);
  f.scope.chat.isStreaming=false;await f.onChatOutput(f.arg());await tick();
  assert.deepEqual(creates().map(b=>Array.from(b.stream_slots,s=>s.n)),[[1,2],[3]]);
  assert.ok(creates()[0].stream_slots[1].comic);
  assert.equal(creates()[1].assistant_text,f.prose+'\nThe door opens.\nA visitor enters.');
  assert.ok(creates().every(b=>b.stream_park));
  assert.equal(f.calls.filter(c=>c.path.endsWith('/commit-output')).length,1);
  assert.equal(f.autoGenerations.length,0);
});
