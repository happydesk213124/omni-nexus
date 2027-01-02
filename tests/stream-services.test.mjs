import { png } from './fixtures/upscale-image.mjs';
import test from 'node:test';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import {installHost,PNG_1X1,zipStore} from '../tools/parity/host.mjs';
import {analysisBody} from '../.test-build/message-body.mjs';
import {sessionIdHash} from '../.test-build/text-util.mjs';
let instance=0;
const sleep=()=>new Promise(r=>setTimeout(r,10));
const body='First narrative paragraph long enough for generating images.\nSecond dialogue in the scene.';
async function fixture() {
  const host=installHost({promptsDir:'prompts'});
  const api=await import(`../.test-build/stream-services.mjs?instance=${++instance}`);
  await api.openDb();await api.seedPrompts();
  const config=api.getConfig();
  Object.assign(config.card,{power:true,image_min:1,image_max:1,preprocessing:false,llm_reverse_bar:false,llm_tag_cal:false,lorebook:false,asset_nai_tags:'off',char_info:false,user_info:false,comic_gen:'off',nai5_first:false,nai5_only:false,include_max:0,inline_chat_text_side:'before'});
  config.llm={source:'custom',provider:'openai',endpoint:'https://api.openai.com/v1/chat/completions',model:'test',api_key:'test'};
  config.nai={...config.nai,api_key:'test',model:'nai-diffusion-4-5-full'};
  api.setConfig(config);
  host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{place:'garden',shots:[{line:2,paragraph:0,characters:[],composition:'flowers'}]}]}));
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:'<Thoughts>\nSECRET [[imgstart]]\n</Thoughts>\n'+body+'\n[[imgstart]]\nSTATUS'}]}]});
  const request={session_id:'session',character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0,message_role:'char',stream_id:'s',defer_attachment:true,assistant_text:body,content_hash:'partial'};
  const chat=()=>risuai.getChatFromIndex(0,0);
  const wait=async(id,predicate)=>{for(let n=0;n<400;n++){const job=await api.getJob(id);if(predicate(job))return job;if(job.state==='error')throw Error(job.error);await sleep();}throw Error('job timeout');};
  const commit=async(id,extra={})=>api.commitStreamOutput({...request,job_id:id,assistant_text:(await chat()).message[0].data,content_hash:'final',...extra});
  return {api,host,request,chat,wait,commit};
}

for (const inline of [false,true]) test('Lite wardrobe carries a new costume and both layers into later replies ('+(inline?'inline':'post')+')',async()=>{
  const f=await fixture(), card=f.api.getConfig().card;
  Object.assign(card,{lite_mode:true,costume:true,underwear_enabled:true,stream_inline_tags:inline,stream_fill_looks:false,stream_roster_all:true});
  await f.api.upsertCharacter('c',{name:'Mira',age:'30',appearance:'green eyes',attire:'white shirt',
    costumes:[{name:'default',attire:'white shirt'},{name:'garden',attire:'[base], apron',note:'gardening'}]});
  const actor={name:'Mira',state:['+ponytail','+tanned 260512'],costume:'office',wear_state:'top_torn',underwear:'top_half,bottom',tags:'woman, blue coat'};
  const shot={main:'office',line:1,characters:[actor]};
  const tagged={new_costumes:[{name:'Mira',costumes:[{name:'office',attire:'blue coat',underwear_top:'gray bra',underwear_bottom:'shorts'}]}],scenes:[{shots:[shot]}]};
  f.host.setLlmReply(JSON.stringify(tagged));
  const job=await f.api.createJob({...f.request,...(inline?{inline_block:1,inline_tagged:tagged}:{})});
  await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
  await f.commit(job.job_id);
  await f.wait(job.job_id,j=>j.state==='done');
  const next=async(chatId,story)=>[
    await f.api.inlineTagState({sessionId:'session',characterId:'c',chatId,recent:[story]}),
    (await f.api.buildTaggerMessages({...f.request,chat_id:chatId,assistant_text:story})).map(m=>m.content).join('\n'),
  ];
  for (const prompt of await next('chat','Mira walks home.')) {
    assert.match(prompt,/Mira.*ponytail, tanned 260512/);
    const active=prompt.split('\n').find(line=>line.startsWith('Mira|'));
    assert.match(active,/office\[2\].*blue coat.*\|top_torn\|gray bra\|shorts\|top_half,bottom/,active);
    assert.match(prompt,/default\[0\].*white shirt/);
    assert.match(prompt,/garden\[1\].*apron/);
  }
  const id='risu_'+sessionIdHash('c|chat'), roster=await f.api.listCharacters('c');
  const save=changes=>f.api.persistSessionOutfits(id,[{characters:[{name:'Mira',...changes}]}],roster,f.api.sessionOutfitRevision(id));
  await save({});
  for (const prompt of await next('chat','Mira returns.'))
    assert.match(prompt,/office\[2\].*\|top_torn\|gray bra\|shorts\|top_half,bottom/);
  for (const prompt of await next('other','Mira arrives.')) {
    assert.doesNotMatch(prompt,/tanned 260512|top_torn\|gray bra\|shorts\|top_half,bottom/);
  }
  await save({wear_state:'clothed'});
  for (const prompt of await next('chat','Mira gets dressed.'))
    assert.match(prompt,/office\[2\].*\|clothed\|gray bra\|shorts\|both/);
});

for (const inline of [false,true]) test('Lite job keeps repeated panels, hidden state and place ('+(inline?'inline':'post')+')',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{lite_mode:true,character_max:2,comic_gen:'on',comic_gen_ratio:100,
    stream_inline_tags:inline,stream_fill_looks:false,nai_use_coords:true,lite_state_memory:true});
  for(const name of ['Mira','June']) await f.api.upsertCharacter('c',{name,appearance:'green eyes',age:'30',attire:'white shirt'});
  const shot={line:1,kind:'comic',main:'2koma, library',location:'library, indoor',characters:[
    {name:'Mira',tags:'woman, reading a book',center_x:.5,center_y:.25},
    {name:'June',wear_state:'top_torn',state:['+ponytail']},
    {name:'Mira',tags:'woman, waving',center_x:.5,center_y:.75},
  ]};
  const tagged={scenes:[{shots:[shot]}]};
  f.host.setLlmReply(JSON.stringify(tagged));
  const job=await f.api.createJob({...f.request,...(inline?{inline_block:1,inline_tagged:tagged}:{})});
  await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
  await f.commit(job.job_id);
  await f.wait(job.job_id,j=>j.state==='done');
  const caption=f.host.naiRequests.find(r=>r.kind==='generate').body.parameters.v4_prompt.caption;
  assert.equal(caption.char_captions.length,2);
  assert.match(caption.char_captions[0].char_caption,/reading a book/);
  assert.match(caption.char_captions[1].char_caption,/waving/);
  assert.deepEqual(caption.char_captions.map(c=>c.centers[0].y),[.25,.75]);
  const story='Mira and June are here.';
  for (const prompt of [await f.api.inlineTagState({sessionId:'session',characterId:'c',chatId:'chat',recent:[story]}),
    (await f.api.buildTaggerMessages({...f.request,assistant_text:story})).map(m=>m.content).join('\n')]){
    assert.match(prompt,/June\|[^\n]*top_torn/);
    assert.match(prompt,/June.*ponytail/);
    assert.match(prompt,/prev_location: library, indoor/);
  }
});

async function assertRuntimeReleased(f, id) {
  for(let i=0;i<100 && f.api.jobRunMeta.has(id);i++) await sleep();
  assert.equal(f.api.jobRunMeta.has(id),false,'finished job must release its body and runtime metadata');
  assert.equal([...f.api.jobEpochByKey.values()].some(row=>row.jobId===id),false);
  assert.equal(f.api.jobLlmControllers.has(id),false);
  assert.equal(f.api.streamJob(id),undefined);
}

test('line batches cap paid images at their own limit despite a general five-image setting',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{image_min:5,image_max:5,stream_lines_image_min:1,stream_lines_image_max:2,preprocessing:true});
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:Array.from({length:5},()=>({line:2,composition:'scene'}))}]}));
  const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
  const waiting=await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(waiting.progress.shot_count,2);assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,2);
  const prompt=f.host.llmRequests.at(-1).messages.map(m=>m.content).join('\n');
  assert.match(prompt,/between 1 and 2 shots/);assert.doesNotMatch(prompt,/exactly 5 shot/);
  await f.commit(created.job_id);await assertRuntimeReleased(f,created.job_id);
  assert.equal(f.api.getConfig().card.image_max,5);
  const normal=await f.api.createJob({...f.request,content_hash:'normal-after-batch'});
  await f.wait(normal.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,7,'keyword generation still uses the general five-image count');
  await f.commit(normal.job_id);await assertRuntimeReleased(f,normal.job_id);
});

test('streaming tags: each block is its own tagger-free slot at its position; a broken one asks the tagger for that slot only',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3,preprocessing:true,lorebook:true});
  const first='First narrative paragraph long enough for generating images.';
  const block=(n,aspect)=>`[[inx${n}]]{"place":"garden, outdoor","aspect":"${aspect}","characters":[]}[[/inx${n}]]`;
  const reply=`${first}\n${block(1,'portrait')}\n${block(2,'landscape')}\nSecond dialogue in the scene.\n[[inx3]]{"place":"broken"[[/inx3]]\nLast line.`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
  const tagged=aspect=>({new_characters:[],scenes:[{place:'garden, outdoor',shots:[{aspect,characters:[],line:1,paragraph:0}]}]});
  const job=extra=>f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,...extra});
  const a=await job({inline_block:1,inline_tagged:tagged('portrait')}),b=await job({inline_block:2,inline_tagged:tagged('landscape')});
  assert.equal(a.accepted,true);assert.equal(b.accepted,true,'two blocks after the same line are two slots, not one busy range');
  for(const id of [a.job_id,b.job_id])await f.wait(id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,0,'no tagger, preprocess or lorebook filter: the chat model already wrote the shot');
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,2);
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{place:'garden',shots:[{line:2,composition:'flowers'}]}]}));
  const c=await f.api.createJob({...f.request,assistant_text:first+'\nSecond dialogue in the scene.',stream_line_start:2,stream_line_end:2,inline_block:3});
  await f.wait(c.job_id,j=>j.progress.phase==='waiting_output');
  const asked=f.host.llmRequests.map(r=>r.messages.map(m=>m.content).join('\n')).join('\n');
  assert.match(asked,/ONLY from L2 through L2/);assert.match(asked,/Produce 1 to 1 shots/,'the broken block gets exactly its one slot');
  await f.commit(a.job_id,{job_ids:[a.job_id,b.job_id,c.job_id]});
  for(const id of [a.job_id,b.job_id,c.job_id])await f.wait(id,j=>j.state==='done');
  const saved=(await f.chat()).message[0].data;
  assert.doesNotMatch(saved,/\[\[\/?inx/,'no block survives in the saved reply');
  const slot='\\[\\[@inray::[^\\]]+\\]\\]';
  assert.match(saved,new RegExp(`^${first}\\n${slot}\\n${slot}\\nSecond dialogue in the scene\\.\\n${slot}\\nLast line\\.$`),'each image sits exactly where its block was');
  assert.doesNotMatch(saved,/inrayspinner/,'no block ever becomes a purple spinner');
  for(const id of [a.job_id,b.job_id,c.job_id])await assertRuntimeReleased(f,id);
});

test('streaming blocks of one reply carry wear_state and location on: a block that leaves them out keeps the earlier block\'s, and the note gets the last once',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  await f.api.upsertCharacter('c',{name:'세라',aliases:['Sera'],gender:'girl',appearance:'1girl, red hair',attire:'office suit',bottoms:'pencil skirt'});
  const first='First narrative paragraph long enough for generating images.';
  const shot=(character,location)=>({new_characters:[],scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[{name:'세라',action:'standing',...character}],...(location?{location}:{}),line:1,paragraph:0}]}]});
  // The alias in block 2: the same person, so the same running state.
  const blocks=[shot({wear_state:'nude'},'manager office, indoor'),shot({name:'Sera'}),shot({wear_state:'topless'},'bedroom, indoor'),shot({})];
  const ids=[];
  for(const [i,tagged] of blocks.entries())ids.push((await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:i+1,inline_tagged:tagged})).job_id);
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  const captions=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions ?? r.body));
  assert.equal(captions.length,4);
  // nude shows the whole body (pussy), topless only the chest; clothed shows neither.
  const nude=/pussy/, chest=/nipples/;
  assert.match(captions[0],nude,'block 1 states nude');
  assert.match(captions[1],nude,'block 2 says nothing: still nude, not back in the suit');
  assert.match(captions[2],chest);assert.doesNotMatch(captions[2],nude,'block 3 states topless');
  assert.match(captions[3],chest);assert.doesNotMatch(captions[3],nude,'block 4 keeps block 3, not block 1');
  const prompts=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>String(r.body.input));
  assert.match(prompts[1],/manager office/,'block 2 states no place: still the office, not the last reply\'s');
  assert.match(prompts[3],/bedroom/);assert.doesNotMatch(prompts[3],/manager office/,'block 4 keeps block 3\'s place');
  // 옴니 뷰어 stages the reply where its first picture is: block 1's place, not the later bedroom.
  for(let n=0;n<100&&!await f.api.replyPlace('c','chat','m');n++)await sleep();
  assert.equal(await f.api.replyPlace('c','chat','m'),'manager office, indoor');
  const note=async()=>JSON.parse((await f.chat()).localLore?.find(e=>e.comment==='omni.nexus.note')?.content ?? '{"note":{}}').note;
  assert.equal((await note()).wear,undefined,'nothing written to the chat while the reply streams');assert.equal((await note()).location,undefined);
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  const wear=Object.values((await note()).wear ?? {});
  assert.deepEqual(wear.map(row=>[row.name,row.wear]),[['세라','topless']],'the reply\'s last stated state, once the reply is done');
  assert.equal((await note()).location,'bedroom, indoor','and its last stated place, whichever block finished last');
});

test('inline comic keeps POV hands out of MAIN and uses only spare character slots for them', async()=>{
  for(const share of [100,0]){
    const f=await fixture();
    Object.assign(f.api.getConfig().card,{stream_inline_tags:true,comic_gen:share?'on':'off',comic_gen_ratio:share,pov_mode:share>0,pov_ratio:share,stream_fill_looks:false});
    const cuts=Array.from({length:share?6:2},()=>({base:'room, pov, warm light',characters:[
      {name:'Viewer',frame:'hands, pov'},{name:'Friend',frame:'upper',action:'waving'}
    ]}));
    const comic={kind:'comic',comic_page:{cuts},line:1};
    const story='A friend waves from across the room.';
    const reply=story+'\n[[inx1]]'+JSON.stringify(comic)+'[[/inx1]]';
    await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
    const job=await f.api.createJob({...f.request,assistant_text:story,stream_line_start:1,stream_line_end:1,inline_block:1,
      inline_tagged:{scenes:[{shots:[comic]}]}});
    await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
    await f.commit(job.job_id);
    await f.wait(job.job_id,j=>j.state==='done');
    const request=f.host.naiRequests.find(r=>r.kind==='generate').body;
    const captions=request.parameters.v4_prompt.caption.char_captions.map(c=>c.char_caption);
    const hands=captions.filter(c=>/only hands pov/.test(c));
    assert.equal(captions.length,share ? 6 : 4);
    assert.equal(captions.filter(c=>/waving/.test(c)&&!/hands|pov/.test(c)).length,cuts.length);
    assert.equal(hands.length,share ? 0 : 2);
    for(const tag of hands) assert.match(tag,/disembodied hands/);
    assert.equal(request.input.match(/warm light/g)?.length,cuts.length);
    assert.doesNotMatch(request.input,/\bpov\b|disembodied hands/i);
  }
});

test('comic blocks carry the last stated cut outfit forward without changing earlier cuts',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{stream_inline_tags:true,comic_gen:'on',comic_gen_ratio:100,stream_fill_looks:false});
  const story='First narrative paragraph long enough for generating images.';
  const page=(...people)=>({kind:'comic',comic_page:{cuts:people.map(person=>({base:'office',characters:[{name:'Sera',frame:'full',...person}]}))}});
  const pages=[page({}, {wear_state:'bottom_half'}, {frame:'face',wear_state:'bottomless'}),page({frame:'upper'},{}),page({wear_state:'clothed'}),page({})];
  const reply=[story,...pages.map((p,i)=>'[[inx'+(i+1)+']]'+JSON.stringify(p)+'[[/inx'+(i+1)+']]')].join('\n');
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
  await f.api.upsertCharacter('c',{name:'Sera',gender:'girl',appearance:'red hair, thick thighs',attire:'white shirt',bottoms:'black skirt'});
  const ids=[], captions=[];
  for(const [i,p] of pages.entries()){
    const {job_id}=await f.api.createJob({...f.request,assistant_text:story,stream_line_start:1,stream_line_end:1,inline_block:i+1,inline_tagged:{scenes:[{shots:[{...p,line:1}]}]}});
    ids.push(job_id);
    await f.wait(job_id,j=>j.progress.phase==='waiting_output');
    captions.push(f.host.naiRequests.filter(r=>r.kind==='generate').at(-1).body.parameters.v4_prompt.caption.char_captions.map(c=>c.char_caption));
  }
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  assert.match(captions[1][1],/bottomless/);
  assert.match(captions[1][0],/upperbody, 2::close-up, face focus::/);
  assert.doesNotMatch(captions[1][0],/out of frame/);
  assert.match(captions[1][0],/2::bottomless::/);
  assert.doesNotMatch(captions[1][0],/thighs|pussy|skirt/);
  assert.match(captions[0][0],/black skirt/);
  assert.match(captions[0][1],/1\.5::partially bottomless::/);
  assert.doesNotMatch(captions[0][2],/bottomless|skirt/);
  assert.match(captions[3][0],/black skirt/);
  assert.doesNotMatch(captions[3][0],/bottomless/);
});

test('separately planned comic pages inherit cut changes over provisional cast defaults',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{comic_gen:'on',comic_gen_ratio:100,comic_llm_batch:'once',stream_lines_image_max:2});
  await f.api.upsertCharacter('c',{name:'Sera',gender:'girl',appearance:'red hair',bottoms:'black skirt'});
  const shots=[1,2].map(line=>({line,kind:'comic',characters:[{name:'Sera'}]}));
  const pages=[{wear_state:'bottom_half'},{}].map((change,shot_index)=>({shot_index,cuts:[{base:'office',characters:[{name:'Sera',...change}]}]}));
  f.host.setLlmReply(JSON.stringify({scenes:[{shots}],pages}));
  const job=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
  await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
  const prompts=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>r.body.parameters.v4_prompt.caption.char_captions[0].char_caption);
  await f.commit(job.job_id);
  await f.wait(job.job_id,j=>j.state==='done');
  assert.equal(prompts.length,2);
  for(const prompt of prompts)assert.match(prompt,/1\.5::partially bottomless::/);
});

for (const schedule of ['wait_taggers', 'overlap']) {
  test(`illustration inherits final comic cut unless explicitly redressed (${schedule})`, async () => {
    const f = await fixture();
    Object.assign(f.api.getConfig().card, {comic_gen:'on', comic_gen_ratio:50, comic_llm_batch:'once',
      comic_schedule:schedule, image_min:2, image_max:2, stream_lines_image_max:2});
    const cast = ['Sera','Mina'].map(name => ({name}));
    for (const person of cast) await f.api.upsertCharacter('c', {...person, gender:'girl', age:'25', attire:'white shirt'});
    const shots = [{line:1, kind:'comic', characters:cast},
      {line:2, kind:'illustration', characters:[cast[0], {...cast[1], wear_state:'clothed'}]}];
    const page = {shot_index:1, cuts:[{base:'top', characters:cast},
      {base:'bottom', characters:cast.map(person => ({...person, wear_state:'top_torn'}))}]};
    f.host.setLlmReply(JSON.stringify({scenes:[{shots}], pages:[page]}));
    const job = await f.api.createJob({...f.request, ...(schedule === 'wait_taggers' ? {stream_line_start:1,stream_line_end:2} : {})});
    await f.wait(job.job_id, j => j.progress.phase === 'waiting_output');
    const captions = f.host.naiRequests.filter(r => r.kind === 'generate')
      .map(r => r.body.parameters.v4_prompt.caption.char_captions.map(c => c.char_caption));
    await f.commit(job.job_id);
    await f.wait(job.job_id, j => j.state === 'done');
    assert.equal(captions.length, 2);
    const illustration = captions.find(c => c.length === 2);
    assert.match(illustration[0], /2::torn top::/);
    assert.doesNotMatch(illustration[1], /torn top/);
  });
}

test('the session note rides the bake write: no chat write of its own once a reply is done',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  const first='First narrative paragraph long enough for generating images.';
  const block=n=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait","characters":[{"name":"세라"}]}[[/inx${n}]]`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:`${first}\n${block(1)}\n${block(2)}\nLast line.`}]}]});
  await f.api.upsertCharacter('c',{name:'세라',gender:'girl',appearance:'1girl, red hair',attire:'office suit'});
  const shot=(character,location)=>({new_characters:[],scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[{name:'세라',action:'standing',...character}],...(location?{location}:{}),line:1,paragraph:0}]}]});
  const ids=[];
  for(const [i,tagged] of [shot({wear_state:'nude'},'manager office, indoor'),shot({})].entries())ids.push((await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:i+1,inline_tagged:tagged})).job_id);
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  // Every chat write from here on: did it change a message, or only the note?
  const writes=[],setChat=risuai.setChatToIndex;
  risuai.setChatToIndex=async(ci,ti,chat)=>{const before=await risuai.getChatFromIndex(ci,ti);writes.push({message:JSON.stringify(before.message)!==JSON.stringify(chat.message),note:JSON.stringify(before.localLore)!==JSON.stringify(chat.localLore)});return setChat(ci,ti,chat);};
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  await new Promise(r=>setTimeout(r,50));
  risuai.setChatToIndex=setChat;
  const note=JSON.parse((await f.chat()).localLore?.find(e=>e.comment==='omni.nexus.note')?.content ?? '{"note":{}}').note;
  assert.equal(note.location,'manager office, indoor');assert.deepEqual(Object.values(note.wear??{}).map(r=>r.wear),['half']);
  assert.ok(writes.some(w=>w.message&&w.note),'the note went out with a bake write');
  assert.deepEqual(writes.filter(w=>w.note&&!w.message),[],'no chat write was the note alone');
});

test('a reply\'s shots register in one character write at its bake, none while it streams',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  const first='First narrative paragraph long enough for generating images.';
  const block=n=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait","characters":[]}[[/inx${n}]]`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:`${first}\n${block(1)}\n${block(2)}\n${block(3)}\nLast line.`}]}]});
  // Every character write: did it add to the asset list?
  const registrations=[],setChar=risuai.setCharacterToIndex;
  risuai.setCharacterToIndex=async(i,char)=>{const before=await risuai.getCharacterFromIndex(i);if((char.additionalAssets||[]).length!==(before?.additionalAssets||[]).length)registrations.push((char.additionalAssets||[]).length-(before?.additionalAssets||[]).length);return setChar(i,char);};
  const tagged={new_characters:[],scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[],line:1,paragraph:0}]}]};
  const ids=[];
  for(const n of [1,2,3])ids.push((await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:n,inline_tagged:tagged})).job_id);
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  assert.deepEqual(registrations,[],'three images made, the character not written once while the reply streams');
  // The listing already sees them.
  assert.equal((await f.api.galleryIndexNewestFirst()).length>=3,true,'waiting shots are listed as if registered');
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  risuai.setCharacterToIndex=setChar;
  assert.deepEqual(registrations,[3],'all three registered in one character write, at the bake');
  const saved=(await f.chat()).message[0].data, names=((await risuai.getCharacterFromIndex(0)).additionalAssets||[]).map(a=>a[0]);
  for(const name of saved.match(/inxshot_[^:\]]+/g)||[])assert.ok(names.includes(name),'every baked token names a registered shot: '+name);
  assert.equal((saved.match(/\[\[@inray::/g)||[]).length,3);
});

test('a person block 1 introduces: known in block 2 at once, written with the shots in the bake\'s one character write',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  const first='First narrative paragraph long enough for generating images.';
  const block=n=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait","characters":[{"name":"세라"}]}[[/inx${n}]]`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:`${first}\n${block(1)}\n${block(2)}\nLast line.`}]}]});
  const writes=[],setChar=risuai.setCharacterToIndex;
  risuai.setCharacterToIndex=async(i,char)=>{writes.push(char);return setChar(i,char);};
  const shot=(extra,newChars=[])=>({new_characters:newChars,scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[{name:'세라',...extra}],line:1,paragraph:0}]}]});
  const sera={name:'세라',gender:'girl',appearance:'1girl',hair_color:'crimson hair',hair_style:'long hair',eye_color:'green eyes',attire:'office suit'};
  const ids=[];
  ids.push((await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:1,inline_tagged:shot({action:'standing'},[sera])})).job_id);
  ids.push((await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:2,inline_tagged:shot({action:'sitting'})})).job_id);
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  assert.equal(writes.length,0,'nothing written to the character while the reply streams');
  const sitting=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions)).find(c=>/sitting/.test(c));
  assert.match(sitting,/crimson hair/,'block 2 already draws her with the looks block 1 registered');
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  risuai.setCharacterToIndex=setChar;
  assert.equal(writes.length,1,'one character write at the bake');
  const roster=JSON.parse(writes[0].globalLore.find(e=>e.comment==='omni.nexus.data.global').content).roster;
  assert.ok(roster.some(row=>row.name==='세라'),'her registration rode it');
  assert.equal(writes[0].additionalAssets.filter(a=>/^inxshot_/.test(a[0])).length,2,'and both shots');
});

test('a user\'s roster edit while a job\'s new person waits writes both, the user\'s change kept',async()=>{
  const f=await fixture();
  const stored=async()=>JSON.parse((await risuai.getCharacterFromIndex(0)).globalLore?.find(e=>e.comment==='omni.nexus.data.global')?.content ?? '{"roster":[]}').roster;
  await f.api.upsertCharacter('c',{name:'하나',appearance:'1girl, blue hair'});
  // A job registers 세라: waiting, but every read already has her.
  await f.api.upsertCharacter('c',{name:'세라',appearance:'1girl, red hair'},{buffer:true});
  assert.ok(!(await stored()).some(r=>r.name==='세라'),'not written yet');
  assert.ok((await f.api.listCharacters('c')).some(r=>r.name==='세라'),'but listed');
  // The user edits 하나 in the character tab: written at once, and it carries 세라 along.
  await f.api.upsertCharacter('c',{...(await f.api.listCharacters('c')).find(r=>r.name==='하나'),appearance:'1girl, green hair'});
  const rows=await stored();
  assert.match(rows.find(r=>r.name==='하나').appearance,/green hair/,'the user\'s change');
  assert.ok(rows.some(r=>r.name==='세라'&&/red hair/.test(r.appearance)),'and the waiting person, in the same write');
  assert.equal((await f.api.listCharacters('c')).filter(r=>r.name==='세라').length,1,'never twice');
});

test('a shot saved but not registered when the app closed is registered at the next start',{timeout:15000},async()=>{
  await fixture();
  // shot-character on its own: putShotAsset also names shot-module's export in the shared bundle.
  const built=await build({entryPoints:['src/storage/shot-character.ts'],bundle:true,write:false,format:'esm',platform:'node',define:{__PLUGIN_ID__:'"omni-nexus"',__PLUGIN_VERSION__:'"t"'}});
  const sc=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
  const assets=async()=>((await risuai.getCharacterFromIndex(0)).additionalAssets||[]).map(a=>a[0]);
  const before=(await assets()).length;
  sc.holdShotAssets();
  const saved=await sc.putShotAsset('restartshot1',png(64,64),'',{id:'c',index:0});
  assert.ok(saved?.path,'the file itself is saved at once');
  assert.equal((await assets()).length,before,'its registration waits while a job holds it');
  // The app closes here: the waiting list survives in plugin storage, and the next start registers it.
  await sc.restorePendingShotAssets();
  assert.ok((await assets()).includes(saved.name),'registered at the next start');
  sc.releaseShotAssets();
});

test('a shot waiting for a bot that is gone is dropped, and never fails another bot\'s bake',{timeout:15000},async()=>{
  await fixture();
  const built=await build({entryPoints:['src/storage/shot-character.ts'],bundle:true,write:false,format:'esm',platform:'node',define:{__PLUGIN_ID__:'"omni-nexus"',__PLUGIN_VERSION__:'"t"'}});
  // Its own copy of the module (a data: URL of the same text is the same module): this host's storage, nothing waiting.
  const sc=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text+'\n// gone-bot').toString('base64'));
  const waiting=async()=>((await risuai.pluginStorage.getItem('onx_pending_shot_assets'))||[]).map(entry=>entry.target.id);
  const names=async index=>((await risuai.getCharacterFromIndex(index))?.additionalAssets||[]).map(a=>a[0]);
  const bot=(index,id)=>risuai.setCharacterToIndex(index,{chaId:id,name:id,chats:[]});
  await bot(1,'gone');
  sc.holdShotAssets();
  await sc.putShotAsset('goneshot1',png(64,64),'',{id:'gone',index:1});
  const kept=await sc.putShotAsset('keptshot1',png(64,64),'',{id:'c',index:0});
  // The bot is deleted, and another stands at its index.
  await bot(1,'other');
  // A list that cannot be read says nothing: the registration waits on, and is nobody else's failure.
  const getDatabase=risuai.getDatabase;
  risuai.getDatabase=async()=>null;
  await sc.flushShotAssets(0);
  assert.ok((await names(0)).includes(kept.name),'the bot being baked registers its own shot, the other bot\'s failure aside');
  await assert.rejects(sc.flushShotAssets(),/Character assets unavailable/);
  assert.deepEqual(await waiting(),['gone'],'kept while the list cannot say where its bot is');
  // Two bots with one id are refused as before, not dropped: a bake of that index still fails on it.
  risuai.getDatabase=getDatabase;
  await bot(2,'gone');await bot(3,'gone');
  await assert.rejects(sc.flushShotAssets(1),/Character assets unavailable/);
  assert.deepEqual(await waiting(),['gone']);
  // In a list read just now and in none of its bots: dropped, at a restart too, and nothing fails after.
  await bot(2,'x2');await bot(3,'x3');
  await sc.restorePendingShotAssets();
  assert.deepEqual(await waiting(),[],'nothing waits for a bot that is gone');
  await sc.flushShotAssets();
  sc.releaseShotAssets();
});

test('someone block 1 registers is known by name in block 2, even when block 1 registers late',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  const first='First narrative paragraph long enough for generating images.';
  // Block 1 is broken JSON: its repair runs first, so 세라 reaches the roster after block 2 has started.
  const repaired={place:'office, indoor',aspect:'portrait',characters:[{name:'세라',action:'standing'}],
    new_characters:[{name:'세라',gender:'girl',appearance:'1girl',hair_color:'crimson hair',hair_style:'long hair',eye_color:'green eyes',attire:'office suit'}]};
  f.host.setLlmReply(JSON.stringify(repaired));
  // The repair answers late, as a real model does: block 2 is long underway by then.
  const fetchFirst=risuai.nativeFetch;
  risuai.nativeFetch=async(url,options)=>{if(String(url).includes('completions'))await new Promise(r=>setTimeout(r,300));return fetchFirst(url,options);};
  const one=await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:1,inline_raw:'unreadable'});
  const two=await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:2,
    inline_tagged:{new_characters:[],scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[{name:'세라',action:'sitting'}],line:1,paragraph:0}]}]}});
  for(const id of [one.job_id,two.job_id])await f.wait(id,j=>j.progress.phase==='waiting_output');
  const captions=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions));
  assert.equal(captions.length,2);
  const sitting=captions.find(c=>/sitting/.test(c));
  assert.match(sitting,/crimson hair/,'block 2 draws 세라 with the looks block 1 registered');
});

test('a pink slot tapped later follows its own message\'s earlier block, not the chat\'s state now',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,stream_inline_autogen:false,llm_json_retry:false});
  const first='First narrative paragraph long enough for generating images.';
  const block=(n,extra,more='')=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait"${more},"characters":[{"name":"세라","action":"standing"${extra}}]}[[/inx${n}]]`;
  const reply=`${first}\n${block(1,',"wear_state":"nude"',',"location":"gym kitchen, indoor"')}\nSecond dialogue in the scene.\n${block(2,'')}\nLast line.`;
  // A newer reply follows: tapping this older slot must not move the chat's state back.
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',message:[{role:'char',chatId:'m',data:reply},{role:'user',chatId:'u',data:'계속'},{role:'char',chatId:'n',data:'A later reply.'}]}]});
  // After the chat is in place: the roster lives in the character.
  await f.api.upsertCharacter('c',{name:'세라',gender:'girl',appearance:'1girl, red hair',attire:'office suit',bottoms:'pencil skirt'});
  const tapped=await f.api.generateInlineWait({character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0,session_id:'session',wait_id:'b2'});
  assert.equal(tapped.accepted,true);
  await f.wait(tapped.job_id,j=>j.state==='done'||j.state==='error');
  const caption=JSON.stringify(f.host.naiRequests.filter(r=>r.kind==='generate').at(-1)?.body.parameters?.v4_prompt?.caption?.char_captions);
  assert.match(caption,/pussy/,'block 1 left her nude; block 2 says nothing, so it stays nude');
  assert.match(String(f.host.naiRequests.filter(r=>r.kind==='generate').at(-1)?.body.input),/gym kitchen/,'and in block 1\'s place');
  const note=JSON.parse((await f.chat()).localLore?.find(e=>e.comment==='omni.nexus.note')?.content ?? '{"note":{}}').note;
  assert.equal(note.location,undefined,'an older reply\'s slot never moves the chat\'s place');assert.equal(note.wear,undefined,'nor its outfits');
});

test('the last of a run of pink slots skips the chat\'s preview (its bake writes it next), but 옴니 뷰어 is still handed it',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,stream_inline_autogen:false,llm_json_retry:false});
  const block=n=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait","characters":[]}[[/inx${n}]]`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',message:[{role:'char',chatId:'m',data:`First narrative paragraph long enough for generating images.\n${block(1)}\nLast line.`}]}]});
  const previews=[],viewer=[],spinner=globalThis.__OMNI_SPINNER_PREVIEW__;
  globalThis.__OMNI_SPINNER_PREVIEW__=async row=>previews.push(row);globalThis.__OMNI_VIEWER_PREVIEW__=row=>viewer.push(row);
  try {
    const tapped=await f.api.generateInlineWait({character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0,session_id:'session',wait_id:'b1',inline_wait_preview:false});
    assert.equal(tapped.accepted,true);
    await f.wait(tapped.job_id,j=>j.state==='done'||j.state==='error');
    assert.equal(viewer.length,1,'the viewer has it the moment it is drawn (it showed 그리는 중 until the reply was read again)');
    assert.match(viewer[0].url,/^data:image\//);
    assert.equal(previews.length,0,'the chat\'s preview still skipped: its bake writes it next');
  } finally {globalThis.__OMNI_SPINNER_PREVIEW__=spinner;delete globalThis.__OMNI_VIEWER_PREVIEW__;}
});

test('a paid streaming picture survives a lost bake and is only reused for its own reply',async()=>{
  const f=await fixture();
  const raw='{"place":"garden","composition":"flowers","characters":[]}';
  const reply=body+'\n@@inx1@@'+raw+'@@/inx1@@';
  const chat=await f.chat();chat.message[0].data=reply;
  const save=risuai.setChatToIndex;
  await save(0,0,chat);
  const job=await f.api.createJob({...f.request,stream_line_start:2,stream_line_end:2,inline_block:1,inline_body:raw,
    inline_tagged:{scenes:[{place:'garden',shots:[{line:2,characters:[],composition:'flowers'}]}]}});
  const pending=await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
  const original=pending.result.cards[0].id;
  chat.isStreaming=false;chat.message[0].chatId='finished';
  await save(0,0,chat);
  risuai.setChatToIndex=async()=>{};
  try {
    await f.commit(job.job_id,{output_message_id:'finished'});
    await f.wait(job.job_id,j=>['done','error'].includes(j.state));
  } finally {risuai.setChatToIndex=save;}
  assert.equal((await f.chat()).message[0].data,reply);
  chat.message.push({role:'char',chatId:'other',data:reply});
  await save(0,0,chat);
  const tap=async(index,id)=>{
    const created=await f.api.generateInlineWait({...f.request,defer_attachment:false,wait_id:'b1',message_index:index,host_message_id:id});
    assert.equal(created.ok,true,JSON.stringify(created));
    return f.wait(created.job_id,j=>j.state==='done');
  };
  await tap(1,'other');
  assert.ok(!(await f.chat()).message[1].data.includes(original));
  await tap(0,'finished');
  assert.ok((await f.chat()).message[0].data.includes(original));
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,2);
});

test('inline reply follows ID changes at completion, after first bake and before final bake',{timeout:15000},async()=>{
  const f=await fixture();f.api.getConfig().card.stream_inline_tags=true;
  const raw=n=>JSON.stringify({place:'garden '+n,characters:[]});
  const reply=body.split('\n').map((line,i)=>line+'\n@@inx'+(i+1)+'@@'+raw(i+1)+'@@/inx'+(i+1)+'@@').join('\n');
  const initial=await f.chat();initial.message[0].data=reply;await risuai.setChatToIndex(0,0,initial);
  const start=n=>f.api.createJob({...f.request,assistant_text:body.split('\n').slice(0,n).join('\n'),stream_line_start:n,stream_line_end:n,
    inline_block:n,inline_body:raw(n),inline_tagged:{scenes:[{place:'garden',shots:[{aspect:'portrait',characters:[],line:n}]}]}});
  const first=await start(1);await f.wait(first.job_id,j=>j.progress.phase==='waiting_output');
  const gate=f.host.pauseGeneration(),second=await start(2);
  await gate.started;
  const chat=await f.chat();chat.isStreaming=false;chat.message[0].chatId='completed';
  await risuai.setChatToIndex(0,0,chat);
  const save=risuai.setChatToIndex;
  let writes=0;
  risuai.setChatToIndex=async(ci,ti,next)=>{
    if(++writes===1)next.message[0].chatId='after-first';
    return save(ci,ti,next);
  };
  try {
    const result=await f.commit(first.job_id,{job_ids:[first.job_id,second.job_id],output_message_id:'completed'});
    assert.equal(result.ok,true,JSON.stringify(result));
    assert.equal(f.api.streamJob(second.job_id).request.host_message_id,'after-first');
    const partial=await f.chat();
    assert.match(partial.message[0].data,/\[\[@inray::/);
    assert.match(partial.message[0].data,/@@inx2@@/);
    partial.message[0].chatId='before-last';
    partial.message.push({chatId:'other',role:'char',data:reply});
    await save(0,0,partial);
    gate.release();
    for(const id of [first.job_id,second.job_id])await f.wait(id,j=>j.state==='done');
    const saved=await f.chat();
    assert.equal(saved.message[0].data.match(/\[\[@inray::/g)?.length,2);
    assert.doesNotMatch(saved.message[0].data,/@@inx/);
    assert.equal(saved.message[1].data,reply);
    assert.equal(writes,2);
  } finally {gate.release();risuai.setChatToIndex=save;}
});

test('streaming tags bake by message id: an edited reply or a shifted index still bakes, and a lost slot holds back only itself',{timeout:15000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true});
  const lines=['First narrative paragraph long enough for generating images.','Second dialogue in the scene.','Third line of the reply here.','Fourth line closes it.'];
  const block=n=>`[[inx${n}]]{"place":"garden, outdoor","aspect":"portrait","characters":[]}[[/inx${n}]]`;
  const reply=lines.map((line,i)=>`${line}\n${block(i+1)}`).join('\n');
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
  const tagged=line=>({new_characters:[],scenes:[{place:'garden, outdoor',shots:[{aspect:'portrait',characters:[],line,paragraph:0}]}]});
  const job=n=>f.api.createJob({...f.request,assistant_text:lines.slice(0,n).join('\n'),stream_line_start:n,stream_line_end:n,inline_block:n,inline_tagged:tagged(n)});
  const ids=[];
  for(const n of [1,2]){const r=await job(n);ids.push(r.job_id);await f.wait(r.job_id,j=>j.progress.phase==='waiting_output');}
  const gate=f.host.pauseGeneration();
  for(const n of [3,4]){const r=await job(n);assert.equal(r.accepted,true);ids.push(r.job_id);}
  await gate.started;
  // After the reply: its text was edited and a message appeared before it. Neither moves a block.
  const chat=await f.chat();chat.isStreaming=false;
  chat.message[0].data=chat.message[0].data.replace('Second dialogue','Second (edited) dialogue');
  chat.message.unshift({role:'user',chatId:'u',data:'hello'});await risuai.setChatToIndex(0,0,chat);
  const result=await f.api.commitStreamOutput({...f.request,job_id:ids[0],job_ids:ids,assistant_text:reply,content_hash:'final',message_index:0});
  assert.equal(result.ok,true,'the reply text is not compared, and the message is found by its id');
  const images=t=>(t.match(/\[\[@inray::[^\]]+\]\]/g) || []).length;
  let saved=(await f.chat()).message[1].data;
  assert.equal(images(saved),2,'images finished before the reply ended bake in the first write');
  assert.match(saved,new RegExp(`^${lines[0]}\\n\\[\\[@inray::[^\\]]+\\]\\]\\nSecond \\(edited\\)`),'each in place of its own block');
  assert.ok(saved.includes(block(3)) && saved.includes(block(4)),'the two still drawing stay their blocks: the pink slot, their previews painted over it');
  assert.doesNotMatch(saved,/inrayspinner/,'no block becomes a purple spinner');
  // A slot that is gone before the last write (the user deleted it) leaves only its own image out.
  const now=await f.chat();now.message[1].data=now.message[1].data.replace(block(3),'');
  await risuai.setChatToIndex(0,0,now);
  gate.release();
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  saved=(await f.chat()).message[1].data;
  assert.equal(images(saved),3,'the image without a place is left out alone');
  assert.match(saved,new RegExp(`Fourth line closes it.\\n\\[\\[@inray::`),'the last one where its block was');
  assert.doesNotMatch(saved,/\[\[\/?inx/);assert.match(saved,/Second \(edited\) dialogue/);
  assert.equal((await f.chat()).message[0].data,'hello');
  assert.equal((await f.api.getJob(ids[3])).progress.line_group.unplaced,1,'the toast can say one image had no place');
});

test('a rotated inline ID cannot retarget another reply, duplicate body, user or chat',async()=>{
  const f=await fixture();
  const savedBody=body+'\n@@inx2@@{"place":"room"}@@/inx2@@';
  for(const mode of ['different','duplicate','user','other chat']) {
    const chat=await f.chat();
    chat.id=mode==='other chat'?'other':'chat';
    chat.message=[{role:mode==='user'?'user':'char',chatId:'new',data:mode==='different'?savedBody+' edited':savedBody}];
    if(mode==='duplicate')chat.message.push({...chat.message[0],chatId:'another'});
    await risuai.setChatToIndex(0,0,chat);
    const target={charIndex:0,chatIndex:0,messageIndex:0,hostMessageId:'original',
      inlineReply:{chatId:'chat',savedBody,bind:()=>assert.fail('unexpected rebind: '+mode)}};
    assert.equal(await f.api.rewriteMessageById(target,()=>assert.fail('unsafe change')),false,mode);
  }
});

test('a streaming-tag write that crosses another save reads again and keeps both',async()=>{
  const f=await fixture(),get=risuai.getChatFromIndex;let cross=true;
  risuai.getChatFromIndex=async(...args)=>{
    const chat=await get(...args);
    if(cross){cross=false;const other=await get(...args);other.message[0].data+='\nOTHER';await risuai.setChatToIndex(args[0],args[1],other);}
    return chat;
  };
  try {assert.equal(await f.api.rewriteMessageById({charIndex:0,chatIndex:0,messageIndex:5,hostMessageId:'m'},body=>body.replace('First','FIRST')),true);}
  finally {risuai.getChatFromIndex=get;}
  const body=(await f.chat()).message[0].data;
  assert.match(body,/FIRST/);assert.match(body,/OTHER$/,'the other save is kept, not overwritten');
});

test('streaming tag rules reach only the chat model: after the first message, once, never on our own tagger calls',async()=>{
  const f=await fixture();const card=f.api.getConfig().card;
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const chat=[{role:'system',content:'main prompt'},{role:'user',content:'hi'},{role:'assistant',content:'hello'},{role:'user',content:'go'}];
  assert.equal(await replacer(chat,'model'),chat,'switched off: the request is untouched');
  card.stream_inline_tags=true;
  const rules=await f.api.inlineTagRules();
  assert.ok(rules.startsWith(f.api.INLINE_RULES_MARK));assert.match(rules,/\[\[inx1\]\]\{\.\.\.\}\[\[\/inx1\]\]/);assert.match(rules,/between 1 and 1 blocks|exactly 1 blocks/);
  assert.match(rules,/Always close every block with its own closing tag[^\n]*\[\[\/inxN\]\] is discarded/,'models drop [[/inxN]] now and then: the rules insist on it');
  assert.doesNotMatch(rules,/Matched Lorebook|Characters in this message" packs|LINE: `line` is the matching/,'no lore or reference-pack how-to: Risu already sends lore and descriptions');
  assert.equal(await f.api.inlineTagRules(),rules,'same settings, same text: the cached prefix holds');
  const sent=await replacer(chat,'model');
  const state=m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK);
  assert.deepEqual(sent.map(m=>m.content===rules?'RULES':state(m)?'STATE':m.content),['main prompt','RULES','hi','hello','STATE','go'],'the open chat\'s state too, from the first request (it once never got there)');
  assert.equal((await replacer(sent,'model')).length,sent.length,'a retry or fallback model gets the rules once');
  assert.equal(await replacer(chat,'submodel'),chat,'memory, translation and other model calls are not replies');
  const own=[{role:'system',content:'# Image tagging\nTurn ONE labeled chat message into tags.'},{role:'user',content:'L1| text'}];
  const release=f.api.markOwnLlmRequest(own);
  assert.equal(await replacer(own,'model'),own,'our tagger borrowing the main model is left alone');
  release();assert.notEqual(await replacer(own,'model'),own);
  assert.deepEqual(f.api.placeInlineTagPrompts(chat,rules,'# state').map(m=>m.content===rules?'RULES':m.content),['main prompt','RULES','hi','hello','<OmniNexus type="state">\n# state\n</OmniNexus>','go'],'the chat state goes last, before the newest user turn');
});

test('inline Full and Lite keep image instructions and chat data in separate OmniNexus blocks',async()=>{
  const {api}=await fixture();
  const card=api.getConfig().card;
  const chat=[{role:'system',content:'main'},{role:'user',content:'go'}];
  const legacy=[{role:'system',content:'# Omni Nexus · image shots in your reply\nold rules'},...chat];
  for(const lite of [false,true]){
    card.lite_mode=lite;
    const rules=await api.inlineTagRules('CUSTOM NOTE');
    assert.match(rules,/^<OmniNexus type="rules">\n[\s\S]*CUSTOM NOTE[\s\S]*\n<\/OmniNexus>$/);
    assert.doesNotMatch(rules,/# Omni Nexus · image shots/);
    assert.equal(api.placeInlineTagPrompts(chat,rules,'').length,3,'no empty state block');
    const assets=api.assetMetaText('Mira: black hair');
    const sent=api.placeInlineTagPrompts(chat,rules,assets);
    assert.equal(sent[2].content,'<OmniNexus type="state">\n'+assets+'\n</OmniNexus>');
    assert.equal(api.placeInlineTagPrompts(sent,rules,assets),sent);
    assert.equal(api.placeInlineTagPrompts(legacy,rules,assets),legacy);
  }
});

test('asset looks for unregistered people ride in the chat state, within the budget, and never when switched off',async t=>{
  const f=await fixture();const card=f.api.getConfig().card;card.stream_inline_tags=true;
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const source=f.api.inlineAssetMetaSource,collect=source.collect,seen=[];
  const chat=[{role:'system',content:'main prompt'},{role:'user',content:'민수를 불렀다'}];
  const looks=m=>String(m.content).includes(f.api.INLINE_ASSET_META_MARK);
  try {
    source.collect=async request=>{seen.push(request.assistant_text);return '## NovelAI character asset tags\n민수: boy, black hair, short hair, blue eyes';};
    const sent=await replacer(chat,'model');
    const meta=sent.find(looks);
    assert.ok(meta,'the block is in the request');
    assert.match(meta.content,/^<OmniNexus type="state">\n[\s\S]*민수: boy[^\n]*\n<\/OmniNexus>$/);
    assert.doesNotMatch(meta.content,/# Omni Nexus · image state/);
    assert.equal(meta.content.match(/<\/OmniNexus>/g)?.length,1);
    assert.match(meta.content,/민수: boy, black hair/);
    assert.ok(sent.indexOf(meta)<sent.length-1 && sent.at(-1).content==='민수를 불렀다','it sits before the newest user turn');
    assert.match(seen[0],/민수를 불렀다/,"the user's own message picks the assets");
    // A read that runs over the budget sends this bot's last block and does not hold the request.
    const schedule=globalThis.setTimeout;
    let expired=false;
    t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>ms===30000
      ? schedule(()=>{expired=true;fn(...args);},150) : schedule(fn,ms,...args));
    source.collect=()=>new Promise(()=>{});
    const started=Date.now(),late=await replacer([{role:'system',content:'main prompt'},{role:'user',content:'다른 말'}],'model');
    assert.ok(expired && Date.now()-started<4500,'uses the 30s shared budget, accelerated for this test');
    assert.match(late.find(looks)?.content||'',/민수: boy/,'the last block stands in');
    card.stream_inline_asset_meta=false;seen.length=0;source.collect=async request=>{seen.push(request);return 'X';};
    assert.equal((await replacer(chat,'model')).some(looks),false,'off: no asset looks');
    assert.equal(seen.length,0,'off: no asset is read either');
  } finally {source.collect=collect;}
});

test('the request hook notes which of our lorebook instructions reached the chat model, switch on or off',async()=>{
  const f=await fixture();f.api.getConfig().card.stream_inline_tags=false;
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();const cues=()=>globalThis.__OMNI_INLINE_TAGS__.cues();
  assert.equal(cues(),null,'nothing seen yet');
  await replacer([{role:'system',content:'main'},{role:'system',content:'<OmniTTS>\nx\n</OmniTTS>\n<OmniBGM>\ny\n</OmniBGM>'},{role:'user',content:'go'}],'model');
  assert.deepEqual({...cues(),at:0},{at:0,tts:true,bgm:true,sfx:false},'the effect instruction was cut: the settings can say so');
  await replacer([{role:'system',content:[{type:'text',text:'<OmniSFX>\nz\n</OmniSFX>'}]},{role:'user',content:'go'}],'model');
  assert.equal(cues().sfx,true,'array content counts too');
  await replacer([{role:'user',content:'translate'}],'submodel');
  assert.equal(cues().sfx,true,'other model calls are not the chat reply');
});

test('a chat request that comes before the settings load waits for them, instead of reading the switch as off',async()=>{
  const f=await fixture();
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  let loads=0;
  // Stands in for the bridge's lazy boot: only after it does the saved switch exist.
  await f.api.installInlineTags({ready:async()=>{loads++;const c=f.api.getConfig();c.card.stream_inline_tags=true;f.api.setConfig(c);}});
  const chat=[{role:'system',content:'main prompt'},{role:'user',content:'go'}];
  const sent=await replacer(chat,'model');
  assert.equal(loads,1);assert.equal(sent.length,4,'the rules and the chat state went out on the first request');
  assert.equal(f.api.inlineTagStatus().last.startsWith('inserted'),true);
});

test('the chat model hears only of this chat\'s people (the bot\'s own too), so a new chat is not the old story\'s cast again',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,stream_roster_all:false});
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const sid='risu_'+sessionIdHash('c|chat'),looks={appearance:'1girl, blue hair',attire:'school uniform'};
  await f.api.upsertCharacter('c',{name:'하나',...looks});
  await f.api.ensureInrayDisplayModule();
  for(const name of ['유리','소라','미오','레이'])await f.api.upsertCharacter('__global__',{name,...looks});
  await f.api.upsertCharacter('c',{name:'레이',...looks});
  const listed=async(...message)=>{
    const character=await risuai.getCharacterFromIndex(0);await risuai.setCharacterToIndex(0,{...character,chats:[{...character.chats[0],message}]});
    const sent=await replacer([{role:'system',content:'main'},{role:'user',content:message.at(-1)?.role==='user'?message.at(-1).data:'go'}],'model');
    return [...(sent.find(m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK))?.content ?? '').matchAll(/^- (\S+)/gm)].map(m=>m[1]).sort();
  };
  const row=(role,data)=>({role,chatId:'m'+data,data});
  assert.deepEqual(await listed(row('user','안녕')),[],'a new chat: nobody yet, the bot\'s own neither');
  assert.deepEqual(await listed(row('char','하나가 문을 열었다.')),['하나'],'the greeting names one: the bot\'s own, listed');
  assert.deepEqual(await listed(row('user','유리를 불렀다')),['유리','하나'],'the user names a global one; 하나 is remembered from before');
  const older=[row('char','레이가 노래했다.'),...Array.from({length:9},(_,i)=>row('char','조용한 밤 '+i))];
  assert.deepEqual(await listed(...older),['유리','하나'],'an initialized chat never rescans older replies');
  await f.api.setSessionAuthorNote(sid,{wear:{[(await f.api.listCharacters('__global__')).find(c=>c.name==='소라').id]:{name:'소라',wear:'topless'}}});
  assert.deepEqual(await listed(row('user','안녕')),['소라','유리','하나'],'drawn in this chat, though no message here names them');
  await f.api.upsertCharacter('__global__',{...(await f.api.listCharacters('__global__')).find(c=>c.name==='미오'),pov_reference:true});
  assert.deepEqual(await listed(row('user','안녕')),['소라','유리','하나'],'a legacy POV reference alone does not put someone in the chat');
});

for (const lite of [false,true]) test('streaming outfit memory keeps the last named costume across a wear-only block, Lite='+lite,async()=>{
  const f=await fixture(), {api}=f;
  Object.assign(api.getConfig().card,{lite_mode:lite,stream_inline_tags:true,costume:true,stream_fill_looks:false});
  await api.upsertCharacter('c',{name:'강서아',aliases:['Sunny'],appearance:'brown hair',
    costumes:[{name:'default',attire:'green hoodie'},{name:'winter',attire:'red winter coat'}]});
  const ids=[];
  for(const ch of [{name:'강서아',costume:'winter'},{name:'Sunny',wear_state:'top_torn'}]){
    const tagged={scenes:[{place:'park',shots:[{aspect:'portrait',line:1,paragraph:0,characters:[{action:'standing',...ch}]}]}]};
    ids.push((await api.createJob({...f.request,assistant_text:body.split('\n')[0],stream_line_start:1,stream_line_end:1,inline_block:ids.length+1,inline_tagged:tagged})).job_id);
  }
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  const images=f.host.naiRequests.filter(r=>r.kind==='generate');
  assert.equal(images.length,2);
  for(const image of images)assert.match(JSON.stringify(image.body),/red winter coat/);
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  const note=await api.getSessionAuthorNote('risu_'+sessionIdHash('c|chat'));
  assert.equal(note.wear[0].wear,'top_torn');
  assert.equal(note.costumes[0].costume,'winter');
  const next=await api.inlineTagState({sessionId:'session',characterId:'c',chatId:'chat',recent:['강서아']});
  assert.match(next,lite?/\|winter\[1\]\|/:/wearing winter\[1\]/);
});

for(const lite of [false,true]) test('disabled outfit and appearance memories stay private until re-enabled, Lite='+lite,async()=>{
  const {api,request}=await fixture();
  Object.assign(api.getConfig().card,{lite_mode:lite,costume:true,state_memory:true,lite_state_memory:true,stream_roster_all:true});
  const sid='risu_'+sessionIdHash('c|chat');
  const scope={sessionId:'session',characterId:'c',chatId:'chat',recent:[]};
  const person=await api.upsertCharacter('c',{name:'Sera',appearance:'brown hair',
    costumes:[{name:'default',attire:'shirt'},{name:'winter',attire:'coat'}]});
  await api.setSessionAuthorNote(sid,{prefix:'keep my note',character_state:{id:person.id,name:'Sera',text:'silver ribbon'},
    wear:{[person.id]:{name:'Sera',wear:'top_torn'}},costumes:{[person.id]:{name:'Sera',scope:'c',costume:'winter'}}});
  const before=await api.getSessionAuthorNote(sid);
  await api.upsertCharacter('c',{...person,disabled:true});
  const joined=messages=>messages.map(m=>m.content).join('\n');
  for(const text of [await api.inlineTagState(scope),joined(await api.buildTaggerMessages(request)),
    joined(await api.buildCharacterLooksMessages(request,'tags'))]){
    assert.match(text,/keep my note/);
    assert.doesNotMatch(text,/\bSera\b|silver ribbon|costume=winter/);
  }
  assert.deepEqual(await api.getSessionAuthorNote(sid),before);
  await api.upsertCharacter('c',{...person,disabled:false});
  const restored=await api.inlineTagState(scope);
  assert.match(restored,/Sera.*winter\[1\].*top_torn/);
  assert.match(restored,/Sera \| silver ribbon/);
});

test('disabled global memories do not dress a local character with the same id',async()=>{
  const {api,request}=await fixture();
  Object.assign(api.getConfig().card,{lite_mode:false,costume:true,state_memory:true,stream_roster_all:true});
  await api.ensureInrayDisplayModule();
  const global=await api.upsertCharacter('__global__',{id:'p1',name:'Sera',appearance:'brown hair',disabled:true});
  const sid='risu_'+sessionIdHash('c|chat');
  await api.setSessionAuthorNote(sid,{character_state:{id:global.id,name:'Sera',text:'silver ribbon'},
    wear:{[global.id]:{name:'Sera',wear:'top_torn'}},costumes:{[global.id]:{name:'Sera',scope:'__global__',costume:'winter'}}});
  const scope={sessionId:'session',characterId:'c',chatId:'chat',recent:['Sera']};
  assert.doesNotMatch(await api.inlineTagState(scope),/Sera/);
  await api.upsertCharacter('c',{id:global.id,name:'Sera',appearance:'black hair',attire:'blue coat'});
  const messages=await api.buildTaggerMessages({...request,assistant_text:'Sera arrived.'});
  for(const text of [await api.inlineTagState(scope),messages.map(m=>m.content).join('\n')]){
    assert.match(text,/Sera/);
    assert.doesNotMatch(text,/wear_state=top_torn|Sera: top_torn|silver ribbon|costume=winter/);
  }
});

test('prompts use only saved aliases while asset lookup and outfit memory still match mixed spellings',async()=>{
  const f=await fixture(), {api}=f;
  const card=api.getConfig().card;
  Object.assign(card,{lite_mode:false,stream_roster_all:true,char_appearance:true,costume:true});
  const person={name:'강서아',surname:'강',given_name:'서아',surname_variants:['Kang'],given_name_variants:['Seoa'],aliases:['강서아','서아','Sunny']};
  await api.upsertCharacter('c',person);
  const inline=()=>api.inlineTagState({sessionId:'session',characterId:'c',chatId:'chat',recent:['강서아가 왔다.']});
  const request={...f.request,assistant_text:'강서아가 왔다.'};
  const post=async()=> (await api.buildTaggerMessages(request)).map(m=>m.content).join('\n');
  assert.match(await inline(),/- 강서아 \(also: 서아, Sunny\) — looks missing/);
  assert.match(await post(),/- 강서아 \(aliases: 서아, Sunny\) → empty appearance/);
  const looks=await api.buildCharacterLooksMessages({...request,assistant_text:'도착했다.'},'tags',['강Seoa']);
  assert.match(looks.map(m=>m.content).join('\n'),/- 강서아 \(aliases: 서아, Sunny\)/);
  const [row]=await api.listCharacters('c');
  await api.upsertCharacter('c',{...row,appearance:'brown eyes',costumes:[{name:'default',attire:'shirt'},{name:'winter',attire:'coat'}]});
  const roster=await api.listCharacters('c'), id='risu_'+sessionIdHash('c|chat');
  await api.persistSessionOutfits(id,[{characters:[{name:'강Seoa',costume:'winter',wear_state:'top_torn'}]}],roster,api.sessionOutfitRevision(id));
  assert.match(await inline(),/- 강서아 \(also: 서아, Sunny\) — looks saved .*wearing winter\[1\] \| wear_state=top_torn/);
  card.lite_mode=true;
  for (const text of [await inline(),await post()]) {
    assert.match(text,/강서아\|서아, Sunny\|winter\[1\]\|[^\n]*\|top_torn/);
    assert.doesNotMatch(text,/Seoa|Kang|서아\s*강/);
  }
  assert.deepEqual(await api.listCharacters('c'),roster);
});

test('the chat model gets this chat\'s people, most recently named first, with their costumes; the order is kept in the note once a reply is done',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,costume:true});
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const sid='risu_'+sessionIdHash('c|chat');
  const names=['하나','민아','민지','채원','예원','해린',...Array.from({length:20},(_,i)=>'단역'+String.fromCharCode(0xAC00+i*28))];
  for(const name of names)await f.api.upsertCharacter('c',{name,appearance:'1girl, blue hair',attire:'school uniform'});
  const hana=(await f.api.loadTaggerRoster({sessionId:sid,unifiedSessionId:sid,characterId:'c'})).find(c=>c.name==='하나');
  await f.api.upsertCharacter('c',{id:hana.id,name:'하나',costumes:[...hana.costumes,{name:'swim',note:'수영복',attire:'swimsuit',accessories:'towel, bag'}]});
  const say=async(...replies)=>{
    const message=replies.flatMap((data,i)=>[{role:'user',chatId:'u'+i,data:'계속'},{role:'char',chatId:'r'+i,data}]);
    const character=await risuai.getCharacterFromIndex(0);await risuai.setCharacterToIndex(0,{...character,chats:[{...character.chats[0],message}]});
    const sent=await replacer([{role:'system',content:'main'},{role:'user',content:'go'}],'model');
    const state=sent.find(m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK))?.content ?? '';
    return {state,order:[...state.matchAll(/^- (\S+)/gm)].map(m=>m[1])};
  };
  const note=async()=>JSON.parse((await f.chat()).localLore?.find(e=>e.comment==='omni.nexus.note')?.content ?? '{"note":{}}').note;
  // Older replies are not read: only the last two.
  // (Everyone is of this chat: the first reply names them all.)
  let {state,order}=await say(`${names.join(', ')}이 모였다.`,'예원이 노래했다.','하나가 민아를 불렀다.','조용한 밤이었다.');
  assert.deepEqual(order.slice(0,2),['하나','민아'],'named in the last two replies: first');
  assert.equal(order[2],'예원','the first scan picks up older names after the two newest replies');
  assert.equal(order.length,20,'twenty at most');
  assert.ok(!order.includes(names.at(-1)),'the rest wait their turn');
  assert.match(state,/- 하나 — looks saved \| costumes: default\[0\][^;]*; swim\[1\] 수영복 props:towel,bag\n/,'costume names, notes and equipment choices');
  // The default worn, clothed, goes without saying: the heading says it once, a line only when it is otherwise.
  assert.match(state,/Unless a line says otherwise: costume default\[0\], wear_state=clothed\.\n/);
  assert.match(state,/\n- 민아 — looks saved\n/,'one costume, the default, clothed: the name alone');
  assert.doesNotMatch(state,/wearing default\[0\]|wear_state=clothed \|/);
  assert.doesNotMatch(state,/blue hair|school uniform/,'saved looks stay with the generator');
  assert.equal((await note()).recent_cast,undefined,'nothing written while the reply could still be streaming');
  // Later: 민지 and 채원 in the last two; 하나 and 민아 stay right behind them without being read again.
  ({order}=await say('민지와 채원이 들어왔다.','채원이 웃었다.'));
  assert.deepEqual(order.slice(0,4),['채원','민지','하나','민아'],'the newest reply first, then the remembered order');
  await f.api.persistSessionLocation(sid,'');
  const kept=(await note()).recent_cast;
  assert.equal(kept.length,names.length);
  const roster=await f.api.loadTaggerRoster({sessionId:sid,unifiedSessionId:sid,characterId:'c'});
  assert.deepEqual(kept.slice(0,4).map(id=>roster.find(c=>c.id===id)?.name),['채원','민지','하나','민아'],'saved in this chat\'s note once a reply is done');
  assert.equal(f.api.inlineTagStatus().last.startsWith('inserted'),true);
  // This chat's outfits: whoever a line above dresses is not said again, the rest only when not clothed in the default.
  f.api.getConfig().card.underwear_enabled = true;
  await f.api.upsertCharacter('c',{id:hana.id,name:'하나',underwear_top:'red bra',underwear_bottom:'white panties'});
  const wear={[hana.id]:{name:'하나',wear:'nude',underwear:'top'}};
  for(const c of roster.filter(c=>!order.includes(c.name)))wear[c.id]={name:c.name,wear:'topless'};
  await f.api.setSessionAuthorNote(sid,{wear,costumes:{[hana.id]:{name:'하나',scope:'',costume:'swim'}}});
  ({state}=await say('하나가 웃었다.','민아가 손을 흔들었다.'));
  const [lines,outfits='']=state.split("# Reference: this chat's outfits (people not in the list above)\n");
  assert.match(lines,/\n- 하나 — looks saved \| costumes: [^\n]*swim\[1\] 수영복 props:towel,bag \| UW:both\/top \| wearing swim\[1\] \| wear_state=half\n/,'her line says what she wears now (a saved nude is half off, both halves)');
  assert.doesNotMatch(state,/white panties|red bra/);
  assert.equal(state.match(/UW:registered/g)?.length,1);
  assert.doesNotMatch(outfits,/- 하나:/,'said once, on her line');
  const listed=[...lines.matchAll(/^- (\S+)/gm)].map(m=>m[1]),rest=roster.filter(c=>wear[c.id]&&!listed.includes(c.name));
  assert.ok(rest.length>0,'some beyond the twenty listed');
  assert.deepEqual(outfits.split('\n').filter(l=>l.startsWith('- ')),rest.map(c=>`- ${c.name}: topless`),'only they, each on one line');
  assert.match(outfits,/\nAnyone in neither list is clothed, in their default costume\./);
});

test('⚛️ omni 스트리밍태그 draws blocks as slots, never hides the story after an unclosed one, and keeps them out of requests',async()=>{
  const f=await fixture();
  await risuai.setDatabase({modules:[],enabledModules:[]});
  assert.equal(await f.api.ensureInlineTagModule(false),true);assert.equal((await risuai.getDatabase()).modules.length,0,'never used: nothing installed');
  await f.api.ensureInlineTagModule(true);
  let db=await risuai.getDatabase();const module=db.modules.find(m=>m.id==='omni-inline-tags');
  assert.equal(module.name,'⚛️ omni 스트리밍태그');assert.ok(db.enabledModules.includes('omni-inline-tags'));assert.deepEqual(module.lorebook,[],'rules go by beforeRequest: a lorebook entry this size would be cut by the 800-token budget');
  const display=text=>{for(const r of module.regex.filter(r=>r.type==='editdisplay').sort((a,b)=>Number(/order (-?\d+)/.exec(b.flag)[1])-Number(/order (-?\d+)/.exec(a.flag)[1])))text=text.replace(new RegExp(r.in,r.flag.replace(/<[^>]*>/g,'')),r.out);return text;};
  const wide=display('앞\n[[inx2]]{"aspect":"landscape","characters":[]}[[/inx2]]\n뒤');
  assert.match(wide,/data-inx-slot="2"/);assert.match(wide,/viewBox="0 0 1216 832"/);assert.doesNotMatch(wide,/inx2\]\]|"aspect"/);
  assert.match(display('[[inx1]]{"characters":[]}[[/inx1]]'),/viewBox="0 0 832 1216"/,'portrait unless the block says otherwise');
  // An unclosed block once hid everything after it to the end of the message: a forgotten [[/inxN]] took the story off the screen.
  assert.equal(display('본문\n[[inx3]]{"place":"room"}\n뒤 이야기가 이어진다.'),'본문\n[[inx3]]{"place":"room"}\n뒤 이야기가 이어진다.','an unclosed block hides nothing after it');
  assert.ok(!module.regex.some(r=>r.comment==='omni-inline-shot-display-open'),'the hide-to-the-end rule is gone');
  assert.equal(display('<Thoughts>\n생각 [[inx1]]{"characters":[]}[[/inx1]]\n</Thoughts>\n본문'),'<Thoughts>\n생각 \n</Thoughts>\n본문','a draft in the thoughts is never drawn');
  assert.equal(display('<think>생각 중 [[inx1]]{"characters":[]}[[/inx1]] 더'),'<think>생각 중  더','nor while the thoughts are still streaming');
  assert.match(display('<Thoughts>a</Thoughts>\n본문\n[[inx1]]{"characters":[]}[[/inx1]]'),/data-inx-slot="1"/,'a story block after the thoughts is a slot');
  assert.match(display('본문 [[inx3]]{"place":"x"}[[/inx4]] 뒤'),/뒤/,'a misnumbered block never hides the story after it');
  const request=module.regex.find(r=>r.type==='editprocess');
  assert.equal('앞\n[[inx1]]{"a":1}[[/inx1]]\n뒤'.replace(new RegExp(request.in,request.flag.replace(/<[^>]*>/g,'')),request.out),'앞\n뒤');
  await f.api.ensureInlineTagModule(false);db=await risuai.getDatabase();
  assert.ok(!db.enabledModules.includes('omni-inline-tags'));assert.ok(db.modules.some(m=>m.id==='omni-inline-tags'),'off keeps it installed, disabled');
});

test('이미지 바로 생성 off: blocks stay as written and are the pink slots; a double-tapped one draws there, a failed one waits again; never while streaming or already drawing',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,stream_inline_autogen:false,llm_json_retry:false});
  const first='First narrative paragraph long enough for generating images.';
  const shot='{"place":"garden","aspect":"landscape","characters":[]}',broken='unreadable';
  const reply=`${first}\n[[inx1]]${shot}[[/inx1]]\nSecond dialogue in the scene.\n[[inx2]]${broken}[[/inx2]]\nLast line.`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',message:[{role:'char',chatId:'m',data:reply}]}]});
  const target={character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0};
  const tagged={new_characters:[],scenes:[{place:'garden',shots:[{aspect:'landscape',characters:[],line:1,paragraph:0}]}]};
  // The reply's end renames nothing any more (that write could land late or not at all in Risu).
  const parked=await f.api.parkInlineShots({...target,assistant_text:reply+' changed',blocks:[{n:1,line:1,tagged},{n:2,line:2,tagged:null}]});
  assert.equal(parked.ok,true);assert.deepEqual(parked.wait_ids,['b1','b2']);
  let saved=(await f.chat()).message[0].data;
  assert.equal(saved,reply,'nothing is written: each block, as the model wrote it, is the slot');
  assert.equal(await f.api.inlineWaitCount(),0,'nothing goes to plugin storage');
  assert.equal(f.host.naiRequests.length,0);assert.equal(f.host.llmRequests.length,0,'parking costs nothing');
  await f.api.ensureInlineTagModule(true,100,true);
  const display=(await risuai.getDatabase()).modules.find(m=>m.id==='omni-inline-tags').regex;
  const order=r=>Number(/<order (-?\d+)/.exec(r.flag)?.[1]??0);
  const draw=text=>{for(const r of display.filter(r=>r.type==='editdisplay'&&/^omni-inline-shot-display/.test(r.comment)).sort((a,b)=>order(b)-order(a)))text=text.replace(new RegExp(r.in,r.flag.replace(/<[^>]*>/g,'')),r.out);return text;};
  assert.match(draw(saved),/data-inray-wait="b1" data-inx-slot="1"[^]*viewBox="0 0 1216 832"/,'drawn as the pink waiting frame, double-tappable as b1, sized by its aspect');
  assert.match(draw(saved),/data-inray-wait="b2" data-inx-slot="2"[^]*viewBox="0 0 832 1216"/);
  assert.match(draw(saved),/stroke="#ec4899"/);assert.doesNotMatch(draw(saved),/inx\d\]\]|"place"/,'no JSON shows');
  const request=display.find(r=>r.comment==='omni-inline-shot-request');
  assert.equal(saved.replace(new RegExp(request.in,request.flag.replace(/<[^>]*>/g,'')),request.out),`${first}\nSecond dialogue in the scene.\nLast line.`,'and no request carries it');
  const tap=async id=>f.api.generateInlineWait({...target,session_id:'session',wait_id:id});
  // Never while the reply is still being written, nor while this block's own streaming job draws it.
  const live=await risuai.getChatFromIndex(0,0);await risuai.setChatToIndex(0,0,{...live,isStreaming:true});
  assert.equal((await tap('b1')).error?.code,'busy','not during streaming');
  await risuai.setChatToIndex(0,0,{...live,isStreaming:false});
  f.api.registerStreamJob('drawing',{defer_attachment:true,stream_id:'s2',host_message_id:'m',inline_block:1,character_id:'c',chat_id:'chat',session_id:'session',stream_line_start:1,stream_line_end:1});
  assert.equal((await tap('b1')).error?.code,'busy','not while its streaming job runs');
  f.api.closeStreamJob('drawing');
  assert.equal(f.host.naiRequests.length,0,'refused taps spend nothing');
  // The bake write holds scroll on the tapped slot itself.
  f.api.getConfig().card.scroll_hold=true;const holds=[];
  globalThis.__INLAY_SCROLL_HOLD__=async(work,options)=>{holds.push(options);await work();};
  const job=await tap('b1');assert.equal(job.accepted,true);
  await f.wait(job.job_id,j=>j.state==='done');
  delete globalThis.__INLAY_SCROLL_HOLD__;
  const held=holds.find(o=>o?.slot);
  assert.ok(held,'the tapped slot is the scroll anchor');
  assert.equal(held.slot.waitId,'b1');assert.equal(held.slot.index,0);assert.match(held.slot.cardId,/^[a-zA-Z0-9_-]+$/);
  saved=(await f.chat()).message[0].data;
  assert.match(saved,new RegExp(`^${first}\\n\\[\\[@inray::[^\\]]+\\]\\]\\nSecond dialogue`),'the image sits where the block was, in one write: no spinner was ever written');
  assert.doesNotMatch(saved,/inrayspinner/);
  assert.ok(saved.includes(`[[inx2]]${broken}[[/inx2]]`),'the other block is untouched');
  assert.equal(f.host.llmRequests.length,0,'the block\'s own JSON is the shot: no tagger');
  assert.equal((await tap('b1')).ok,false,'a block already drawn cannot be generated twice');
  // A broken block: fixed first, then the tagger; both failing gives the block back as it was.
  f.host.setLlmReply('not json');
  const retry=await tap('b2');await f.wait(retry.job_id,j=>j.state==='error');
  for(let i=0;i<100 && !(await f.chat()).message[0].data.includes('[[inx2]]');i++)await sleep();
  saved=(await f.chat()).message[0].data;
  assert.ok(saved.includes(`[[inx2]]${broken}[[/inx2]]`),'a failed block waits again, its JSON exactly as written');
  assert.doesNotMatch(saved,new RegExp(`inrayspinner::${retry.job_id}`));
  const asked=f.host.llmRequests.map(r=>r.messages.map(m=>m.content).join('\n')).join('\n');
  assert.match(asked,/broken_block/,'the broken JSON is sent to be fixed');assert.match(asked,/ONLY from L2 through L2/,'then the tagger draws its own line');
  // Generation fails: the block was never written while it was drawn, so nothing changes.
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{place:'garden',shots:[{line:2,composition:'flowers'}]}]}));
  const nativeFetch=risuai.nativeFetch;
  risuai.nativeFetch=async(url,opts)=>String(url).includes('generate-image')?new Response('down',{status:500}):nativeFetch(url,opts);
  try {
    const untouched=(await f.chat()).message[0].data;
    const failed=await tap('b2');await f.wait(failed.job_id,j=>j.state==='error');
    for(let i=0;i<200 && (await f.chat()).message[0].data.includes(`inrayspinner::${failed.job_id}`);i++)await sleep();
    saved=(await f.chat()).message[0].data;
    assert.ok(saved.includes(`[[inx2]]${broken}[[/inx2]]`),'the block waits again after a failed generation');
    assert.equal(saved,untouched,'a failed run writes nothing at all');
    assert.doesNotMatch(saved,new RegExp(`inrayspinner::${failed.job_id}`));
  } finally {risuai.nativeFetch=nativeFetch;}
});

test('an older stored waiting slot ([[@inraywait]]) still generates from its saved shot',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,stream_inline_autogen:false});
  const first='First narrative paragraph long enough for generating images.';
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',message:[{role:'char',chatId:'m',data:`${first}\n[[@inraywait::wold1::832::1216]]\nLast line.`}]}]});
  await f.api.putInlineWaits([{id:'wold1',tagged:{new_characters:[],scenes:[{place:'hall',shots:[{characters:[],line:1,paragraph:0}]}]},line:1,characterId:'c',chatId:'chat',hostMessageId:'m',createdAt:1}]);
  const job=await f.api.generateInlineWait({character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0,session_id:'session',wait_id:'wold1'});
  assert.equal(job.accepted,true);await f.wait(job.job_id,j=>j.state==='done');
  assert.match((await f.chat()).message[0].data,new RegExp(`^${first}\\n\\[\\[@inray::`),'the image replaces the old slot token');
  assert.equal(f.host.llmRequests.length,0);assert.equal(await f.api.getInlineWait('wold1'),undefined);
});

test('an inline comic with no prose or top-level cast uses its existing cuts without LLM calls',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{comic_gen:'on',comic_gen_ratio:100,comic_llm_batch:'per_shot',stream_fill_looks:false});
  const page={shot_index:4,cuts:[{base:'garden',characters:[{name:'A'}]},{base:'sky',cut_kind:'background'}]};
  const raw=JSON.stringify({kind:'comic',place:'garden',comic_page:page});
  const reply='@@inx4@@'+raw+'@@/inx4@@';
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
  const job=await f.api.createJob({...f.request,assistant_text:'',stream_line_start:1,stream_line_end:1,inline_block:4,
    inline_tagged:{scenes:[{place:'garden',shots:[{kind:'comic',comic_page:page,line:1}]}]},inline_body:raw});
  assert.equal(job.accepted,true);
  await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,0);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1);
  await f.commit(job.job_id);
  await f.wait(job.job_id,j=>j.state==='done');
  assert.match((await f.chat()).message[0].data,/\[\[@inray::/);
});

test('a broken block is fixed from its own JSON with the shape; one that ends without an image stays in place as its block with its JSON',{timeout:15000},async()=>{
  // (외형 없는 인물은 보조 모델로 채우고 생성 off: A and C have no looks, and this test counts the repair's own requests.)
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,llm_json_retry:false,stream_fill_looks:false});
  const lines=['First narrative paragraph long enough for generating images.','Second dialogue in the scene.','Third line of the reply here.'];
  const brokenA='{"place":"garden","aspect":"portrait","characters":[{"name":"A","action":"waving"}',brokenC='unreadable';
  const good='{"place":"hall","aspect":"portrait","characters":[]}';
  const reply=`${lines[0]}\n[[inx1]]${brokenA}[[/inx1]]\n${lines[1]}\n[[inx2]]${good}[[/inx2]]\n${lines[2]}\n[[inx3]]${brokenC}[[/inx3]]\nLast line.`;
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:reply}]}]});
  const job=(n,extra)=>f.api.createJob({...f.request,assistant_text:lines.slice(0,n).join('\n'),stream_line_start:n,stream_line_end:n,inline_block:n,...extra});
  const asked=from=>f.host.llmRequests.slice(from).map(r=>r.messages.map(m=>m.content).join('\n')).join('\n');
  f.host.setLlmReply('{"place":"garden","aspect":"portrait","characters":[{"name":"A","action":"waving"}]}');
  const a=await job(1,{inline_raw:brokenA,inline_body:brokenA});
  await f.wait(a.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,0,'missing brackets are fixed without a repair request or tagger');
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1,'the fixed shot is drawn');
  f.host.setLlmReply('still not json');
  const c=await job(3,{inline_raw:brokenC,inline_body:brokenC});
  await f.wait(c.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,1);
  assert.match(asked(0),/broken_block/);
  assert.match(asked(0),/"characters":\[\{"name":"하린"/);
  assert.doesNotMatch(asked(0),/ONLY from L/);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1,'an unfixable block spends nothing');
  const nativeFetch=risuai.nativeFetch;
  risuai.nativeFetch=async(url,opts)=>String(url).includes('generate-image')?new Response('down',{status:500}):nativeFetch(url,opts);
  let saved;
  try {
    const b=await job(2,{inline_body:good,inline_tagged:{new_characters:[],scenes:[{place:'hall',shots:[{aspect:'portrait',characters:[],line:2,paragraph:0}]}]}});
    await f.commit(a.job_id,{job_ids:[a.job_id,b.job_id,c.job_id]});
    for(const id of [a.job_id,b.job_id,c.job_id])await f.wait(id,j=>j.state==='done' || j.state==='error');
    // Done: one image, no spinner left without one, block 1 gone, blocks 2 and 3 back.
    const settled=t=>/\[\[@inray::/.test(t) && !/\[\[@inrayspinner::[^\]]+\]\](?!\[\[@inray::)/.test(t) && !t.includes('[[inx1]]') && t.includes('[[inx2]]') && t.includes('[[inx3]]');
    for(let i=0;i<200 && !settled(saved=(await f.chat()).message[0].data);i++)await sleep();
  } finally {risuai.nativeFetch=nativeFetch;}
  assert.equal(saved,`${lines[0]}\n${saved.match(/\[\[@inray::[^\]]+\]\]/)[0]}\n${lines[1]}\n[[inx2]]${good}[[/inx2]]\n${lines[2]}\n[[inx3]]${brokenC}[[/inx3]]\nLast line.`,
    'the fixed block has its image; the failed one and the unfixable one stay in their places as the blocks the model wrote');
  assert.equal(await f.api.inlineWaitCount(),0,'nothing goes to plugin storage');
  // The reply is over: a double tap fixes the unfixable one again first, reading it from the message.
  const ended=await risuai.getChatFromIndex(0,0);await risuai.setChatToIndex(0,0,{...ended,isStreaming:false});
  const before=f.host.llmRequests.length;
  f.host.setLlmReply('{"place":"roof","characters":[{"name":"C"}]}');
  const tap=await f.api.generateInlineWait({character_id:'c',chat_id:'chat',char_index:0,chat_index:0,host_message_id:'m',message_index:0,session_id:'session',wait_id:'b3'});
  assert.equal(tap.accepted,true);await f.wait(tap.job_id,j=>j.state==='done');
  assert.equal(f.host.llmRequests.length,before+1);assert.match(asked(before),/broken_block/);assert.doesNotMatch(asked(before),/ONLY from L/);
  saved=(await f.chat()).message[0].data;
  assert.match(saved,new RegExp(`${lines[2]}\\n\\[\\[@inray::[^\\]]+\\]\\]\\nLast line\\.$`));
  assert.ok(saved.includes(`[[inx2]]${good}[[/inx2]]`),'the other waiting block is untouched');
});

test('zero-shot line batches wait for output without NAI, spinners, errors or JSON retries',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{image_min:5,image_max:5,stream_lines_image_min:0,stream_lines_image_max:1,llm_json_retry:true,preprocessing:true});
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[]}));
  const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
  await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,2,'one preprocess and one main tagging call, without JSON retry');assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,0);
  const previous=(await f.chat()).message[0].data;
  assert.match(f.host.llmRequests[0].messages[0].content,/select 0-1 distinct visual moments/);
  assert.match(f.host.llmRequests[1].messages.map(m=>m.content).join('\n'),/scenes: \[\]/);
  assert.equal((await f.commit(created.job_id)).ok,true);await assertRuntimeReleased(f,created.job_id);
  const done=await f.api.getJob(created.job_id);assert.equal(done.state,'done');assert.equal(done.result.shot_count,0);
  assert.equal((await f.chat()).message[0].data,previous);
});

test('compact illustrations without scenes draw once without JSON retry',async()=>{
  for(const raw of ['{}','{"unknown":"x"}','{"characters":[]}',"{place:'garden',}"]) {
    const f=await fixture();
    Object.assign(f.api.getConfig().card,{stream_lines_image_min:0,stream_lines_image_max:1,llm_json_retry:true});
    f.host.setLlmReply(raw);
    const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
    await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
    assert.equal(f.host.llmRequests.length,1);
    assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1);
    assert.equal((await f.commit(created.job_id)).ok,true);
    await assertRuntimeReleased(f,created.job_id);
  }
});

test('zero-shot allowance does not accept malformed JSON or change normal generation',async()=>{
  for(const mode of ['unreadable','positive-min','normal']) {
    const f=await fixture();Object.assign(f.api.getConfig().card,{stream_lines_image_min:mode==='positive-min'?1:0,stream_lines_image_max:1,llm_json_retry:false});
    f.host.setLlmReply(mode==='unreadable'?'not json':JSON.stringify({scenes:[]}));
    const created=await f.api.createJob({...f.request,...(mode==='normal'?{}:{stream_line_start:1,stream_line_end:2})});
    const failed=await f.wait(created.job_id,j=>j.state==='error');assert.ok(failed.error);
    assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,0);await assertRuntimeReleased(f,created.job_id);
  }
});

test('an empty line batch can commit alongside a sibling with an image',async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:4},(_,i)=>`Narrative paragraph long enough for the scene ${i+1}.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const request=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),stream_line_start:start,stream_line_end:end});
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[]}));
  const first=await f.api.createJob(request(1,2));await f.wait(first.job_id,j=>j.progress.phase==='waiting_output');
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:4,composition:'scene'}]}]}));
  const second=await f.api.createJob(request(3,4));await f.wait(second.job_id,j=>j.progress.phase==='waiting_output');
  const result=await f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,second.job_id],assistant_text:text,content_hash:'final'});
  assert.equal(result.ok,true);await assertRuntimeReleased(f,first.job_id);await assertRuntimeReleased(f,second.job_id);
  assert.equal(((await f.chat()).message[0].data.match(/\[\[@inray::/g)||[]).length,1);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1);
});

test('sibling line batches generate ahead without chat writes and preserve both images on group commit',async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:25},(_,i)=>`Narrative line ${i+1} in the same scene.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const batch=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),content_hash:'batch-'+end,stream_line_start:start,stream_line_end:end});
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:4,composition:'first batch'}]}]}));
  const first=await f.api.createJob(batch(1,10));
  await f.wait(first.job_id,j=>j.progress.phase==='waiting_output');
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:14,composition:'second batch'}]}]}));
  const second=await f.api.createJob(batch(11,20));
  assert.equal(second.accepted,true);
  await f.wait(second.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal((await f.chat()).message[0].data,text,'neither spinner nor image touches a streaming reply');
  const prompt=f.host.llmRequests.at(-1).messages;
  // A batch: the reply so far, then what changes with the batch, its own lines named last (so the next batch begins
  // as this one did, up to the reply's last line: a model that reads cheaply what it read before, reads it so).
  const reply=prompt.findLast(m=>m.role==='user' && /L1\|Narrative line 1/.test(m.content));
  assert.match(reply.content,/L20\|Narrative line 20/);
  assert.match(prompt.at(-1).content,/^STREAM LINE BATCH: choose shots ONLY from L11 through L20/);
  assert.ok(prompt.indexOf(reply)<prompt.findIndex(m=>m.content.includes('prev_location:')),'the place before follows the reply');
  const earlier=f.host.llmRequests.at(-2).messages,at=earlier.findIndex(m=>/L1\|Narrative line 1/.test(m.content));
  assert.equal(at,prompt.indexOf(reply),'the batch before had the reply at the same turn');
  assert.deepEqual(earlier.slice(0,at),prompt.slice(0,at),'and every turn before it to the letter');
  assert.ok(reply.content.startsWith(earlier[at].content),'this batch\'s reply begins as the last batch\'s whole reply');
  assert.match(prompt.map(m=>m.content).join('\n'),/L11.*L20/);
  assert.equal((await f.api.createJob(batch(11,20))).busy,true,'duplicate ranges cannot be paid twice');
  assert.equal((await f.api.createJob({...batch(21,25),stream_id:'other-stream'})).busy,true);
  chat.isStreaming=false;await risuai.setChatToIndex(0,0,chat);
  const setChat=risuai.setChatToIndex,writes=[];
  risuai.setChatToIndex=async(...args)=>{if((await f.chat()).message[0].data!==args[2].message[0].data)writes.push(args[2].message[0].data);return setChat(...args);};
  const result=await f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,second.job_id],assistant_text:text,content_hash:'final',message_index:0});
  assert.equal(result.ok,true);
  for(const id of [first.job_id,second.job_id]) {await f.wait(id,j=>j.state==='done');await assertRuntimeReleased(f,id);}
  const body=(await f.chat()).message[0].data;
  assert.equal((body.match(/\[\[@inray::/g)||[]).length,2);
  assert.ok(body.indexOf('::inxshot_')<body.indexOf('Narrative line 4'));
  assert.equal(analysisBody(body),text);
  assert.equal(writes.length,1,'all images already generated: only one initial message write');
  risuai.setChatToIndex=setChat;
});

test('a slow tagger does not block insertion of a completed sibling',async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:4},(_,i)=>`A sufficiently long narrative paragraph ${i+1}.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const request=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),content_hash:'partial-'+end,stream_line_start:start,stream_line_end:end});
  const nativeFetch=risuai.nativeFetch;let release,blocked=false;
  const gate=new Promise(r=>release=r);
  // The slow tagger is the first job's, whichever of the two asks first: its request holds two lines, the sibling's four.
  const sent=options=>{const body=options?.body;return typeof body==='string'?body:body?new TextDecoder().decode(body):'';};
  risuai.nativeFetch=async(url,options)=>{
    if(String(url).includes('completions') && !blocked && !sent(options).includes('narrative paragraph 3')){blocked=true;await gate;}
    return nativeFetch(url,options);
  };
  try {
    const first=await f.api.createJob(request(1,2));
    f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:4,composition:'later scene'}]}]}));
    const second=await f.api.createJob(request(3,4));
    await f.wait(second.job_id,j=>j.progress.phase==='waiting_output');
    const writes=[],setChat=risuai.setChatToIndex;
    risuai.setChatToIndex=async(...args)=>{if((await f.chat()).message[0].data!==args[2].message[0].data)writes.push(args[2].message[0].data);return setChat(...args);};
    const committing=f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,second.job_id],assistant_text:text,content_hash:'final',message_index:0});
    for(let n=0;n<100 && !writes.length;n++)await sleep();
    assert.equal(writes.length,1,'insert the ready sibling before the slow tagger finishes');
    assert.equal((writes[0].match(/@inray::/g)||[]).length,1);
    f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:1,composition:'earlier scene'}]}]}));
    release();assert.equal((await committing).ok,true);
    await f.wait(first.job_id,j=>j.state==='done');await assertRuntimeReleased(f,first.job_id);
    await f.wait(second.job_id,j=>j.state==='done');await assertRuntimeReleased(f,second.job_id);
    assert.ok(writes.length<=3,'ready insertion, remaining tag plans, and final images only');
    assert.match(writes[0],/@inray::/,'already completed images are in the first insertion');
    risuai.setChatToIndex=setChat;
    const final=(await f.chat()).message[0].data;
    assert.equal((final.match(/\[\[@inray::/g)||[]).length,2);assert.equal(analysisBody(final),text);
  } finally {release();risuai.nativeFetch=nativeFetch;}
});

test('out-of-range tagging fails before paid generation and does not prevent a valid sibling from attaching',async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:4},(_,i)=>`A sufficiently long narrative paragraph ${i+1}.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const request=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),content_hash:'partial-'+end,stream_line_start:start,stream_line_end:end});
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:1,composition:'allowed first scene'}]}]}));
  const first=await f.api.createJob(request(1,2));await f.wait(first.job_id,j=>j.progress.phase==='waiting_output');
  const count=f.host.naiRequests.filter(r=>r.kind==='generate').length;
  const failed=await f.api.createJob(request(3,4));
  const failure=await f.wait(failed.job_id,j=>j.state==='error');await assertRuntimeReleased(f,failed.job_id);
  assert.match(failure.error,/L3~L4/);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,count);
  assert.equal((await f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,failed.job_id],assistant_text:text,content_hash:'final',message_index:0})).ok,true);
  await f.wait(first.job_id,j=>j.state==='done');await assertRuntimeReleased(f,first.job_id);
  assert.equal(((await f.chat()).message[0].data.match(/\[\[@inray::/g)||[]).length,1);
});

test('line images update base64 previews without further message writes until all sibling images finish',{timeout:12000},async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:4},(_,i)=>`Narrative scene paragraph number ${i+1}, long enough to depict.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  Object.assign(f.api.getConfig().card,{stream_lines_image_min:2,stream_lines_image_max:2});
  const request=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),stream_line_start:start,stream_line_end:end});
  const fetch=risuai.nativeFetch,setChat=risuai.setChatToIndex,preview=globalThis.__OMNI_SPINNER_PREVIEW__;
  let releaseSecond,releaseFourth,enterSecond,enterFourth,calls=0;
  const secondGate=new Promise(r=>releaseSecond=r),fourthGate=new Promise(r=>releaseFourth=r);
  const secondStarted=new Promise(r=>enterSecond=r),fourthStarted=new Promise(r=>enterFourth=r),writes=[],previews=[];
  risuai.nativeFetch=async(url,...args)=>{
    if(String(url).includes('generate-image')){calls++;if(calls===2){enterSecond();await secondGate;}if(calls===4){enterFourth();await fourthGate;}}
    return fetch(url,...args);
  };
  risuai.setChatToIndex=async(...args)=>{if((await f.chat()).message[0].data!==args[2].message[0].data)writes.push(args[2].message[0].data);return setChat(...args);};
  globalThis.__OMNI_SPINNER_PREVIEW__=async row=>previews.push(row);
  // 옴니 뷰어 is handed each picture as the chat is, with its message.
  const viewer=[];globalThis.__OMNI_VIEWER_PREVIEW__=row=>viewer.push(row);
  try {
    f.host.setLlmReply(JSON.stringify({scenes:[{shots:[{line:1,composition:'one'},{line:2,composition:'two'}]}]}));
    const first=await f.api.createJob(request(1,2));await secondStarted;
    await f.wait(first.job_id,j=>j.progress.shot_done===1);
    f.host.setLlmReply(JSON.stringify({scenes:[{shots:[{line:3,composition:'three'},{line:4,composition:'four'}]}]}));
    const second=await f.api.createJob(request(3,4));await f.wait(second.job_id,j=>j.state==='generating');
    assert.equal(writes.length,0,'no insertion while output is streaming');
    assert.equal((await f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,second.job_id],assistant_text:text,content_hash:'final'})).ok,true);
    assert.equal(writes.length,1);assert.equal((writes[0].match(/@inray::/g)||[]).length,1);assert.equal((writes[0].match(/\[\[@inrayspinner::[^\]]+\]\](?!\[\[@inray::)/g)||[]).length,3);
    releaseSecond();await fourthStarted;
    await f.wait(first.job_id,j=>j.progress.shot_done===2);await f.wait(second.job_id,j=>j.progress.shot_done===1);
    assert.equal(writes.length,1,'intermediate completions never save the message body');
    assert.ok(previews.filter(row=>!row.deferPaint).length>=2);
    assert.ok(previews.every(row=>/^data:image\/\w+;base64,/.test(row.url)));
    assert.deepEqual(viewer.map(row=>row.url),previews.map(row=>row.url));assert.ok(viewer.every(row=>row.messageIndex===f.request.message_index));
    releaseFourth();for(const id of [first.job_id,second.job_id]){await f.wait(id,j=>j.state==='done');await assertRuntimeReleased(f,id);}
    assert.equal(writes.length,2);assert.equal((writes[1].match(/@inray::/g)||[]).length,4);assert.doesNotMatch(writes[1],/\[\[@inrayspinner::[^\]]+\]\](?!\[\[@inray::)/);
    assert.equal(analysisBody(writes[1]),text);
  } finally {releaseSecond();releaseFourth();risuai.nativeFetch=fetch;risuai.setChatToIndex=setChat;globalThis.__OMNI_SPINNER_PREVIEW__=preview;delete globalThis.__OMNI_VIEWER_PREVIEW__;}
});

test('96 lines at size 20 insert ready slots, remaining plans, then final assets in exactly three writes',{timeout:12000},async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:96},(_,i)=>`Narrative line ${i+1}, long enough to depict.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const fetch=risuai.nativeFetch,setChat=risuai.setChatToIndex,preview=globalThis.__OMNI_SPINNER_PREVIEW__;
  const images=f.host.pauseGeneration();let releaseTags,calls=0;
  const tags=new Promise(r=>releaseTags=r),writes=[],previews=[],ids=[];
  risuai.nativeFetch=async(url,...args)=>{
    if(String(url).includes('completions')) {
      const index=++calls,response=await fetch(url,...args);
      if(index>2)await tags;
      return response;
    }
    return fetch(url,...args);
  };
  risuai.setChatToIndex=async(...args)=>{if((await f.chat()).message[0].data!==args[2].message[0].data)writes.push(args[2].message[0].data);return setChat(...args);};
  globalThis.__OMNI_SPINNER_PREVIEW__=async row=>previews.push(row);
  try {
    for(const [start,end] of [[1,20],[21,40],[41,60],[61,80],[81,96]]) {
      f.host.setLlmReply(JSON.stringify({scenes:[{shots:[{line:end,composition:'scene '+end}]}]}));
      const created=await f.api.createJob({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),stream_line_start:start,stream_line_end:end});
      assert.equal(created.accepted,true);ids.push(created.job_id);
      if(ids.length<=2)await f.wait(created.job_id,j=>j.state==='generating');
      else for(let n=0;n<100 && calls<ids.length;n++)await sleep();
    }
    await images.started;assert.equal(writes.length,0);
    // Host postprocessing changes wording before output commits; paid L ranges remain usable.
    const finalText=text.replace('Narrative line 1,','Final narrative line one,');
    const finalChat=await f.chat();finalChat.isStreaming=false;finalChat.message[0].data=finalText;
    await setChat(0,0,finalChat);
    const committing=f.api.commitStreamOutput({...f.request,job_ids:ids,assistant_text:finalText,content_hash:'final'});
    for(let n=0;n<100 && !writes.length;n++)await sleep();
    assert.equal(writes.length,1);assert.equal((writes[0].match(/@inrayspinner::/g)||[]).length,2);
    releaseTags();assert.equal((await committing).ok,true);
    assert.equal(writes.length,2);assert.equal((writes[1].match(/@inrayspinner::/g)||[]).length,5);
    assert.equal(analysisBody(writes[1]),finalText);
    images.release();
    for(const id of ids){await f.wait(id,j=>j.state==='done');await assertRuntimeReleased(f,id);}
    assert.equal(writes.length,3,'five image completions share one final message save');
    assert.equal((writes[2].match(/@inray::/g)||[]).length,5);
    assert.doesNotMatch(writes[2],/\[\[@inrayspinner::[^\]]+\]\](?!\[\[@inray::)/);
    assert.equal(analysisBody(writes[2]),finalText);
    assert.equal(calls,5,'no retagging after the final body rewrite');
    assert.equal(previews.length,5);assert.ok(previews.every(row=>/^data:image\/\w+;base64,/.test(row.url)));
    assert.equal(f.host.naiRequests.filter(row=>row.kind==='generate').length,5);
  } finally {releaseTags();images.release();risuai.nativeFetch=fetch;risuai.setChatToIndex=setChat;globalThis.__OMNI_SPINNER_PREVIEW__=preview;}
});

test('line group keeps paid images and removes pending slots after a later NAI failure',{timeout:12000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_lines_image_min:2,stream_lines_image_max:2});
  f.host.setLlmReply(JSON.stringify({scenes:[{shots:[{line:1,composition:'one'},{line:2,composition:'two'}]}]}));
  const fetch=risuai.nativeFetch;let calls=0,release,entered;
  const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  risuai.nativeFetch=async(url,...args)=>{
    if(String(url).includes('generate-image')&&++calls===2){entered();await gate;throw Error('NAI fixture failure');}
    return fetch(url,...args);
  };
  try {
    const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});await started;
    await f.wait(created.job_id,j=>j.progress.shot_done===1);
    assert.equal((await f.commit(created.job_id)).ok,true);
    assert.equal(((await f.chat()).message[0].data.match(/@inray::/g)||[]).length,1);
    release();await f.wait(created.job_id,j=>j.state==='error');await assertRuntimeReleased(f,created.job_id);
    const final=(await f.chat()).message[0].data;
    assert.equal((final.match(/@inray::/g)||[]).length,1);
    assert.doesNotMatch(final,/\[\[@inrayspinner::[^\]]+\]\](?!\[\[@inray::)/);
    assert.equal((await f.api.getJob(created.job_id)).progress.line_group.failed,1);
  } finally {release();risuai.nativeFetch=fetch;}
});

test('line commit rechecks changed host text after waiting for a slow tagger',{timeout:12000},async()=>{
  const f=await fixture(),fetch=risuai.nativeFetch;let release,entered;
  const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  risuai.nativeFetch=async(url,...args)=>{if(String(url).includes('completions')){entered();await gate;}return fetch(url,...args);};
  try {
    const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});await started;
    const committing=f.commit(created.job_id);await sleep();
    const chat=await f.chat();chat.message[0].data='User replaced this reply while the tagger was pending.';await risuai.setChatToIndex(0,0,chat);
    release();assert.equal((await committing).error.code,'message_changed');
    await f.wait(created.job_id,j=>j.state==='cancelled');await assertRuntimeReleased(f,created.job_id);
    assert.equal((await f.chat()).message[0].data,chat.message[0].data);
  } finally {release();risuai.nativeFetch=fetch;}
});

test('sibling NAI requests share a key slot while tagging proceeds, and cancelled queued batches spend nothing',async()=>{
  const f=await fixture(),chat=await f.chat();
  const text=Array.from({length:6},(_,i)=>`A sufficiently long narrative paragraph ${i+1}.`).join('\n');
  chat.message[0].data=text;await risuai.setChatToIndex(0,0,chat);
  const request=(start,end)=>({...f.request,assistant_text:text.split('\n').slice(0,end).join('\n'),content_hash:'partial-'+end,stream_line_start:start,stream_line_end:end});
  const gate=f.host.pauseGeneration();
  const first=await f.api.createJob(request(1,2));await gate.started;
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:4,composition:'later scene'}]}]}));
  const second=await f.api.createJob(request(3,4));
  await f.wait(second.job_id,j=>j.state==='generating');
  assert.equal(f.host.llmRequests.length,2);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1);
  await f.commit(second.job_id,{cancel:true});
  await f.wait(second.job_id,j=>j.state==='cancelled');await assertRuntimeReleased(f,second.job_id);
  f.host.setLlmReply(JSON.stringify({new_characters:[],scenes:[{shots:[{line:6,composition:'third scene'}]}]}));
  const third=await f.api.createJob(request(5,6));await f.wait(third.job_id,j=>j.state==='generating');
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1,'cancelling a queued job cannot let the next one bypass a running request');
  assert.equal((await f.api.getJob(second.job_id)).error?.code,'not_found','another active write prunes the cancelled storage row');
  gate.release();
  await f.wait(first.job_id,j=>j.progress.phase==='waiting_output');
  await f.wait(third.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,2);
  const committed=await f.api.commitStreamOutput({...f.request,job_ids:[first.job_id,second.job_id,third.job_id],assistant_text:text,content_hash:'final',message_index:0});
  assert.equal(committed.ok,true);assert.deepEqual(committed.job_ids,[first.job_id,third.job_id]);
  await assertRuntimeReleased(f,first.job_id);await assertRuntimeReleased(f,third.job_id);
  assert.equal(((await f.chat()).message[0].data.match(/\[\[@inray::/g)||[]).length,2);
});

test('manual generation sends saved prose with unclosed thought tags to the tagger',async()=>{
  const f=await fixture(),chat=await f.chat();
  chat.isStreaming=false;
  chat.message[0].data='<Thoughts><think>\n'+body;
  await risuai.setChatToIndex(0,0,chat);
  const created=await f.api.createJob({...f.request,defer_attachment:false,stream_id:undefined,force:true});
  const job=await f.wait(created.job_id,j=>j.state==='done');
  assert.equal(job.state,'done');
  assert.match(f.host.llmRequests.at(-1).messages.at(-1).content,/L1\|First narrative/);
  assert.match(f.host.llmRequests.at(-1).messages.at(-1).content,/L2\|Second dialogue/);
  assert.doesNotMatch(f.host.llmRequests.at(-1).messages.at(-1).content,/<Thoughts>|<think>/);
  assert.match((await f.chat()).message[0].data,/\[\[@inray::/);
  await assertRuntimeReleased(f,created.job_id);
});

test('preprocessing resolves legacy limits and preserves original input for final tagging',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{preprocessing:true,image_min:2,image_max:4});
  await f.api.setPrompt('preprocess','Select {{getglobalvar::toggle_Card.Image.Min}}–{{getglobalvar::toggle_Card.Image.Max}} moments. SAVED CUSTOM RULE');
  const created=await f.api.createJob(f.request);
  await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(f.host.llmRequests.length,2);
  const [pre,main]=f.host.llmRequests.map(r=>r.messages);
  assert.match(pre[0].content,/Select 2–4 moments/);
  assert.match(pre[0].content,/SAVED CUSTOM RULE/);
  assert.doesNotMatch(pre[0].content,/\{\{|getglobalvar/);
  assert.match(pre.at(-1).content,/L1\|First narrative/);
  assert.equal(main.at(-1).content,pre.at(-1).content);
  assert.match(main.at(-2).content,/Preprocess reference/);
  assert.match(main.at(-2).content,/Verify it against the original/);
  assert.equal(await f.api.getPrompt('preprocess'),'Select {{getglobalvar::toggle_Card.Image.Min}}–{{getglobalvar::toggle_Card.Image.Max}} moments. SAVED CUSTOM RULE');
  await f.commit(created.job_id);await f.wait(created.job_id,j=>j.state==='done');
  await assertRuntimeReleased(f,created.job_id);
});

test('tagger retries one HTTP 429 or empty-choice response and then succeeds',async()=>{
  for(const failure of ['rate-limit','empty-choice']) {
    const f=await fixture(),nativeFetch=risuai.nativeFetch;
    Object.assign(f.api.getConfig().card,{preprocessing:false,llm_json_retry:true});
    let failed=false,taggerCalls=0;
    risuai.nativeFetch=async(url,options)=>{
      if(String(url).includes('completions')) {
        taggerCalls++;
        if(!failed) {
          failed=true;
          return failure==='rate-limit'
            ? {status:429,json:async()=>({error:{message:'rate limit'}})}
            : {status:200,json:async()=>({choices:[]})};
        }
      }
      return nativeFetch(url,options);
    };
    try {
      const created=await f.api.createJob(f.request);
      await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
      assert.equal(taggerCalls,2,failure);
      assert.ok(f.host.llmRequests.length>=1);
      await f.commit(created.job_id);await f.wait(created.job_id,j=>j.state==='done');
      await assertRuntimeReleased(f,created.job_id);
    } finally { risuai.nativeFetch=nativeFetch; }
  }
});

test('failed jobs do not accumulate runtime metadata across repeated generations',async()=>{
  const f=await fixture();
  f.host.setLlmReply(JSON.stringify({new_characters:[{name:'New',appearance:'black hair'}],scenes:[{shots:[{line:1,characters:['New'],composition:'garden'}]}]}));
  for(let i=0;i<5;i++) {
    const created=await f.api.createJob({session_id:'missing-owner',force:true,assistant_text:body,content_hash:'failure-'+i});
    assert.equal(created.accepted,true);
    await f.wait(created.job_id,j=>j.state==='error');
    await assertRuntimeReleased(f,created.job_id);
  }
  assert.equal(f.api.jobRunMeta.size,0);assert.equal(f.api.jobEpochByKey.size,0);
});

test('stream metadata survives paid image waiting and is released only after committed attachment',async()=>{
  const f=await fixture(),created=await f.api.createJob(f.request);
  await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  assert.ok(f.api.jobRunMeta.has(created.job_id));
  const meta=f.api.jobRunMeta.get(created.job_id);
  assert.equal(meta.hostMessageId,'m');
  assert.equal(meta.sourcePreview,'','stable IDs do not retain prose for fuzzy matching');
  assert.equal(meta.saveAssistantPreview,'','save preview is only populated when retargeted/committed');
  const retarget={session_id:'session',character_id:'c',chat_id:'chat',message_index:0,role:'char',to_hash:'retargeted',assistant_text:'A completely different final paragraph.'};
  assert.equal((await f.api.retargetJobSaveHash({...retarget,host_message_id:'other'})).retargeted,false);
  assert.equal((await f.api.retargetJobSaveHash({...retarget,host_message_id:'m'})).retargeted,true);
  assert.ok(f.api.streamJob(created.job_id));
  assert.equal((await f.commit(created.job_id)).ok,true);
  await f.wait(created.job_id,j=>j.state==='done');
  await assertRuntimeReleased(f,created.job_id);
  assert.match((await f.chat()).message[0].data,/@inray::/);
});

test('cancelled paid work releases runtime metadata after preserving its image',async()=>{
  const f=await fixture(),gate=f.host.pauseGeneration();
  const created=await f.api.createJob(f.request);await gate.started;
  await f.commit(created.job_id,{cancel:true});
  assert.ok(f.api.jobRunMeta.has(created.job_id),'in-flight paid request still needs its metadata');
  gate.release();await f.wait(created.job_id,j=>j.state==='cancelled');
  await assertRuntimeReleased(f,created.job_id);
  assert.ok(f.api.storeSize('images')>0);assert.doesNotMatch((await f.chat()).message[0].data,/@inray/);
});

test('cleanup failure still releases old metadata without deleting a replacement owner',{timeout:12000},async()=>{
  const f=await fixture();let entered,release;
  const started=new Promise(r=>entered=r),gate=new Promise(r=>release=r);
  globalThis.__OMNI_CLEAR_SPINNER_PREVIEW__=async id=>{
    if((await f.api.getJob(id)).state==='done') {entered();await gate;throw Error('preview cleanup failed');}
  };
  try {
    const created=await f.api.createJob(f.request);
    await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
    await f.commit(created.job_id);await started;
    const old=f.api.jobRunMeta.get(created.job_id);
    assert.ok(old,'postprocessing still owns the old metadata');
    const replacement={jobId:'newer-job',epoch:old.epoch+1};
    f.api.jobEpochByKey.set(old.key,replacement);
    release();await assertRuntimeReleased(f,created.job_id);
    assert.deepEqual(f.api.jobEpochByKey.get(old.key),replacement);
    assert.match((await f.chat()).message[0].data,/@inray::/);
  } finally {release();delete globalThis.__OMNI_CLEAR_SPINNER_PREVIEW__;}
});

for (const mode of ['manual','automatic','stream']) test(`${mode} replaces old image and spinner tokens in the single write that inserts new slots`,{timeout:12000},async()=>{
  const f=await fixture(),chat=await f.chat();
  const oldPair='[[@inrayspinner::old_0::512::768]][[@inray::old-card::inxshot_old-card.webp::512::768]]';
  const abandoned='[[@inrayspinner::abandoned_1::768::512]]';
  chat.message[0].data=oldPair+'\n'+chat.message[0].data+'\n'+abandoned;
  chat.message.push({role:'char',chatId:'other',data:'Other message '+oldPair});
  await risuai.setChatToIndex(0,0,chat);
  const original=chat.message[0].data,writes=[],write=risuai.setChatToIndex;
  let previousMessages=JSON.stringify(chat.message);
  risuai.setChatToIndex=async(...args)=>{
    // Session lore persistence can share this API without changing any message.
    const messages=JSON.stringify(args[2].message);
    if(messages!==previousMessages)writes.push(structuredClone(args[2]));
    previousMessages=messages;
    return write(...args);
  };
  const gate=f.host.pauseGeneration();
  const request={...f.request,force:mode==='manual',defer_attachment:mode==='stream'};
  const created=await f.api.createJob(request);
  try {
    assert.equal(created.accepted,true);
    await gate.started;
    if(mode==='stream') {
      assert.equal(writes.length,0,'deferred work must leave old images until commit');
      assert.equal((await f.chat()).message[0].data,original);
      assert.equal((await f.commit(created.job_id)).ok,true);
    }
    assert.equal(writes.length,1,'no separate clear-only message write');
    const inserted=writes[0].message[0].data;
    assert.doesNotMatch(inserted,/old_0|old-card|abandoned_1|\[\[@inray::/);
    // A message's own tag job writes its slot pink from the start; a deferred one keeps the spinner.
    const slot=mode==='stream'?'[[@inrayspinner::':'[[@inraywait::';
    assert.equal(inserted.split(slot).length-1,1);
    assert.ok(inserted.includes(`${slot}${created.job_id}_0::`));
    assert.ok(inserted.indexOf(slot)>inserted.indexOf('First narrative'));
    assert.ok(inserted.indexOf(slot)<inserted.indexOf('Second dialogue'));
    assert.ok(inserted.includes('<Thoughts>\nSECRET [[imgstart]]\n</Thoughts>'));
    assert.equal(writes[0].message[1].data,chat.message[1].data);
  } finally {
    gate.release();
    await f.wait(created.job_id,j=>j.state==='done');
  }
});

test('paid images finish in background with no chat writes until exact committed output; body L2 maps past thoughts', {timeout:12000},async()=>{
  const f=await fixture(),writes=[],tts=[];
  const write=risuai.setChatToIndex;risuai.setChatToIndex=async(...args)=>{writes.push(structuredClone(args[2]));return write(...args);};
  f.api.getConfig().card.tts_on=true;
  risuai.speak=()=>tts.push(true);
  const created=await f.api.createJob(f.request);assert.equal(created.accepted,true);
  const waiting=await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  assert.equal(writes.length,0);assert.equal(tts.length,0);assert.equal(f.host.naiRequests.length,1);
  assert.equal(waiting.progress.pending_inline,undefined);
  assert.equal((await f.api.createJob(f.request)).busy,true);
  const prompt=f.host.llmRequests.map(r=>JSON.stringify(r)).join('\n');
  assert.match(prompt,/L1\|First narrative/);assert.match(prompt,/L2\|Second dialogue/);
  assert.doesNotMatch(prompt,/SECRET|STATUS/);
  assert.equal((await f.commit(created.job_id,{host_message_id:'other'})).error.code,'identity_mismatch');assert.equal(writes.length,0);
  assert.equal((await f.commit(created.job_id)).ok,true);
  await f.wait(created.job_id,j=>j.state==='done');
  const result=(await f.chat()).message[0].data;
  assert.equal(tts.length,0,'image completion must not start the retired browser speech lane; independent OmniTTS owns playback');
  assert.match(result,/\[\[@inray::/);
  assert.ok(result.indexOf('[[@inrayspinner')>result.indexOf('First narrative'));
  assert.ok(result.indexOf('[[@inrayspinner')<result.indexOf('Second dialogue'));
  const count=writes.length;await f.commit(created.job_id);assert.equal(writes.length,count);
});

test('commit while image request is pending shows a spinner and fills the same slot later',{timeout:12000},async()=>{
  const f=await fixture(),gate=f.host.pauseGeneration();
  const created=await f.api.createJob(f.request);await gate.started;
  assert.doesNotMatch((await f.chat()).message[0].data,/@inrayspinner/);
  assert.equal((await f.commit(created.job_id)).ok,true);
  assert.match((await f.chat()).message[0].data,/@inrayspinner/);assert.doesNotMatch((await f.chat()).message[0].data,/@inray::/);
  gate.release();await f.wait(created.job_id,j=>j.state==='done');
  assert.match((await f.chat()).message[0].data,/@inray::/);
});

test('completion before analysis waits for L-numbers, and simultaneous starts create one job',{timeout:12000},async()=>{
  const f=await fixture();let release,entered;
  const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r),fetch=risuai.nativeFetch;
  risuai.nativeFetch=async(url,...args)=>{if(String(url).includes('/chat/completions')){entered();await gate;}return fetch(url,...args);};
  const results=await Promise.all([f.api.createJob(f.request),f.api.createJob(f.request)]);
  assert.equal(results.filter(r=>r.accepted).length,1);assert.equal(results.filter(r=>r.busy).length,1);
  const id=results.find(r=>r.accepted).job_id;
  await started;assert.equal((await f.commit(id)).ok,true);
  assert.doesNotMatch((await f.chat()).message[0].data,/@inrayspinner/);
  release();const finished=await f.wait(id,j=>j.state==='done');
  assert.match((await f.chat()).message[0].data,/@inray::/);
  assert.equal(finished.result.cards[0].content_hash,'final');
});

test('cancellation during a paid request keeps its result and never attaches it',{timeout:12000},async()=>{
  const f=await fixture(),gate=f.host.pauseGeneration();
  const created=await f.api.createJob(f.request);await gate.started;
  assert.equal((await f.commit(created.job_id,{cancel:true})).cancelled,true);
  gate.release();await f.wait(created.job_id,j=>j.state==='cancelled');
  assert.ok(f.api.storeSize('images')>0);assert.doesNotMatch((await f.chat()).message[0].data,/@inray/);
});

test('changed committed text cancels attachment and preserves paid image bytes', {timeout:12000},async()=>{
  const f=await fixture(),created=await f.api.createJob(f.request);
  await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  const before=f.api.storeSize('images');assert.ok(before>0);
  const chat=await f.chat();chat.message[0].data='Completely replaced output';await risuai.setChatToIndex(0,0,chat);
  assert.equal((await f.commit(created.job_id)).error.code,'message_changed');
  await f.wait(created.job_id,j=>j.state==='cancelled');
  assert.equal(f.api.storeSize('images'),before);assert.equal((await f.chat()).message[0].data,'Completely replaced output');
});

test('명령수정 sends this character\'s lb-xnai section and lorebook entries only when its switches are on',async()=>{
  const f=await fixture();
  const bot=await risuai.getCharacterFromIndex(0);
  await risuai.setCharacterToIndex(0,{...bot,globalLore:[
    {comment:'lb-xnai.lb.extra',key:'',content:'### 하나\nred hair, school uniform\n\n### 민아\nblue hair'},
    {comment:'하나 · 설정',key:'하나',content:'하나는 늘 교복을 입는다.'},
    {comment:'민아',key:'민아',content:'민아는 메이드다.'}]});
  f.host.setLlmReply('{}');
  const sent=async body=>{
    await f.api.commandRewriteCharacter('h1',{instruction:'교복으로',character:{id:'h1',name:'하나',appearance:'girl'},scope:'c',...body});
    return JSON.parse(f.host.llmRequests.at(-1).messages.findLast(m=>m.role==='user').content);
  };
  assert.equal((await sent({})).reference,undefined,'switches off: nothing from the lorebook');
  const both=await sent({xnai:true,lore:true});
  assert.match(both.reference.lb_xnai,/### 하나\nred hair, school uniform/);assert.doesNotMatch(both.reference.lb_xnai,/민아/);
  assert.deepEqual(both.reference.lorebook,[{title:'하나 · 설정',text:'하나는 늘 교복을 입는다.'}],'the bot\'s own lorebook, entries naming her only');
  assert.match(both.reference.note,/never copy story text/);
  assert.deepEqual(Object.keys((await sent({xnai:true})).reference).sort(),['lb_xnai','note']);
});

test('helper module toggles only itself, hides the marker only in display, and serializes with gallery/display writes',async()=>{
  const f=await fixture();
  await risuai.setDatabase({modules:[{id:'user',assets:[['keep','path','keep']]}],enabledModules:['user']});
  await Promise.all([f.api.ensureOmniHelperModule(true),f.api.ensureInrayDisplayModule(),f.api.putShotAsset('test',PNG_1X1,'session')]);
  let db=await risuai.getDatabase();
  const helper=db.modules.find(m=>m.id===f.api.OMNI_HELPER_ID);
  assert.equal(helper.name,'⚛️ omni 보조 프롬');assert.deepEqual(helper.lorebook,[],'no retired imgstart instruction');
  // The marker rule runs right after the token guard unmasks it (its <order …> is Risu's, not a RegExp flag).
  const marker=helper.regex.find(r=>r.comment==='omni-imgstart-display');
  assert.equal(marker.type,'editdisplay');assert.match(marker.flag,/<order -10006>/);
  assert.equal('before [[imgstart]] after'.replace(new RegExp(marker.in,marker.flag.replace(/<[^>]*>/g,'')),marker.out),'before  after');
  assert.deepEqual(helper.regex.map(r=>r.comment),['omni-imgstart-display','omni-position-thoughts','omni-position-landscape','omni-position-square','omni-position-portrait','omni-position-request','omni-token-guard','omni-token-unguard']);
  const render=(text,type)=>helper.regex.filter(r=>r.type===type && r.comment.startsWith('omni-position-'))
    .reduce((s,r)=>s.replace(new RegExp(r.in,r.flag.replace(/<[^>]*>/g,'')),r.out),text);
  assert.match(render('[[inx5:comic:landscape]]','editdisplay'),/data-inx-slot="5".*aspect-ratio:1216\/832/);
  assert.match(render('@@inx4:square@@','editdisplay'),/data-inx-slot="4".*aspect-ratio:1024\/1024/);
  assert.equal(render('<think>[[inx3:portrait]]</think>','editdisplay'),'<think></think>');
  assert.equal(render('hello[[inx1:fixed]]','editprocess'),'hello');
  assert.ok(db.enabledModules.includes(helper.id));assert.equal(db.modules.length,4);
  helper.lorebook.push({comment:'custom',content:'keep'});await risuai.setDatabase(db);
  await f.api.ensureOmniHelperModule(false);db=await risuai.getDatabase();
  assert.ok(!db.enabledModules.includes(helper.id));assert.ok(db.enabledModules.includes('user'));
  assert.equal(db.modules.find(m=>m.id==='user').assets[0][0],'keep');
  assert.ok(db.modules.find(m=>m.id===helper.id).lorebook.some(l=>l.comment==='custom'));
  const read=risuai.getDatabase;
  risuai.getDatabase=async()=>{const current=await read();return {...current,modules:{...current.modules,length:current.modules.length},enabledModules:{...current.enabledModules,length:current.enabledModules.length}};};
  await f.api.ensureOmniHelperModule(true);const wrapped=await read();
  assert.equal(wrapped.modules.length,4);assert.ok(wrapped.enabledModules.includes('user'));
  assert.ok(wrapped.modules.find(m=>m.id===helper.id).lorebook.some(l=>l.comment==='custom'));
});


test('image markers leave only the request: 리퀘스트 데이터 수정 strips them, the retired lore goes, user lore stays',async()=>{
  const f=await fixture();
  await risuai.setDatabase({modules:[{id:'inlay-inray-display',namespace:'inlay.inray_display',name:'old',lorebook:[{comment:'omni-display-marker-instructions',content:'Do not imitate'},{comment:'mine',content:'keep'}],regex:[]}],enabledModules:['inlay-inray-display']});
  await f.api.ensureInrayDisplayModule();
  const display=(await risuai.getDatabase()).modules.find(m=>m.id==='inlay-inray-display');
  assert.deepEqual(display.lorebook.map(l=>l.comment),['mine'],'the do-not-imitate lore is gone; nothing else is touched');
  const strip=display.regex.find(r=>r.comment==='omni-request-strip-markers');
  assert.equal(strip.type,'editprocess','request only: stored chat and display keep the markers');
  const send=text=>text.replace(new RegExp(strip.in,strip.flag.replace(/<[^>]*>/g,'')),strip.out);
  const sent=send('앞 문단\n[[@inrayspinner::job_1::832::1216]][[@inray::card::inxshot_a.png::832::1216]]\n[[@inraywait::w_2::1024::1024]]\n뒤 [[other::x]]');
  assert.equal(sent,'앞 문단\n뒤 [[other::x]]','only our markers go, and their lines with them; other modules\' [[…]] stay');
  // A reply sent back reads as if it never held a picture: 문단 / 문단, not 문단 / (blank lines) / 문단, which a model
  // copied as "leave the block's place empty" and wrote no block at all.
  const image=n=>`[[@inray::card::inxshot_${n}.png::832::1216]]`;
  const plain='첫 문단이다.\n\n둘째 문단이다.\n\n셋째 문단이다.';
  assert.equal(send(`첫 문단이다.\n\n${image('a')}\n\n둘째 문단이다.\n\n${image('b')}\n\n셋째 문단이다.`),plain,'a picture between paragraphs');
  assert.equal(send(`${image('a')}\n\n첫 문단이다.\n\n둘째 문단이다.\n\n셋째 문단이다.\n\n${image('b')}`),plain,'a picture opening or closing the reply');
  assert.equal(send(`첫 문단이다.\n\n${image('a')}\n\n${image('b')}\n\n둘째 문단이다.\n\n셋째 문단이다.`),plain,'two pictures in a row');
  assert.equal(send(`첫 문단이다.\r\n\r\n${image('a')}\r\n\r\n둘째 문단이다.`),'첫 문단이다.\r\n\r\n둘째 문단이다.','CRLF line breaks too');
  assert.equal(send(`그녀가 웃었다. ${image('a')} 그리고 말했다.`),'그녀가 웃었다. 그리고 말했다.','one in a line leaves the words apart');
  assert.equal(send(plain),plain,'a reply without pictures is sent as it is');
  assert.ok(display.regex.some(r=>r.type==='editdisplay'&&r.comment==='omni-spinner-display'),'display rules are still there');
  const writes=JSON.stringify((await risuai.getDatabase()).modules);await f.api.ensureInrayDisplayModule();
  assert.equal(JSON.stringify((await risuai.getDatabase()).modules),writes,'a second run changes nothing');
});

test('inlay automatic upscale downloads the doubled image and stores the undoubled original once',async()=>{
  const f=await fixture(), sent=[];
  f.api.getConfig().card.nai_auto_upscale=true;
  (await f.api.loadFolderData()).pictureStore='inlay';
  risuai.createInlay=async bytes=>{sent.push(Buffer.from(bytes));return '28b764cd-0acd-4210-a697-e75941c35ca8';};
  risuai.readInlay=async()=>sent[0];
  const native=risuai.nativeFetch;
  let calls=0;
  risuai.nativeFetch=async(url,opts)=>String(url).endsWith('/upscale')?(calls++,new Response(zipStore('image.png',png(2,2)))):native(url,opts);
  try {
    const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
    await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
    await f.commit(created.job_id);await assertRuntimeReleased(f,created.job_id);
    const done=await f.api.getJob(created.job_id);
    assert.equal(done.state,'done');
    assert.equal(calls,1);
    assert.equal(sent.length,1);
    assert.deepEqual([sent[0].readUInt32BE(16),sent[0].readUInt32BE(20)],[1,1]);
    assert.match(f.api.recentPictureFiles()[0].label,/2×2.*PNG/);
    assert.match(done.result.message,/다운로드/);
  } finally { f.api.clearPictureFiles(); }
});

test('automatic upscale previews raw pixels before upscale and bakes only the doubled result',async()=>{
  const f=await fixture();f.api.getConfig().card.nai_auto_upscale=true;
  const nativeFetch=risuai.nativeFetch;let release;const gate=new Promise(r=>release=r);let calls=0,previewed=false;
  globalThis.__OMNI_SPINNER_PREVIEW__=async args=>{assert.match(args.url,/^data:image/);previewed=true;};
  risuai.nativeFetch=async(url,opts)=>{
    if(String(url).endsWith('/upscale')){calls++;assert.equal(previewed,true);await gate;return new Response(zipStore('image.png',png(2,2)));}
    return nativeFetch(url,opts);
  };
  try {
    const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
    await f.wait(created.job_id,j=>j.progress.phase==='upscaling');
    assert.doesNotMatch((await f.chat()).message[0].data,/\[\[@inray::/,'no final bake before upscale');
    release();await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
    await f.commit(created.job_id);await assertRuntimeReleased(f,created.job_id);
    const done=await f.api.getJob(created.job_id);
    assert.equal(calls,1);assert.equal(done.state,'done');
    assert.deepEqual([done.result.cards[0].width,done.result.cards[0].height],[2,2]);
    assert.match((await f.chat()).message[0].data,/\[\[@inray::/);
  } finally {release();delete globalThis.__OMNI_SPINNER_PREVIEW__;}
});

test('automatic upscale failure saves the original once without regenerating or retrying',async()=>{
  const f=await fixture();f.api.getConfig().card.nai_auto_upscale=true;
  const nativeFetch=risuai.nativeFetch;let calls=0;
  risuai.nativeFetch=async(url,opts)=>String(url).endsWith('/upscale')?(calls++,new Response('busy',{status:429})):nativeFetch(url,opts);
  const created=await f.api.createJob({...f.request,stream_line_start:1,stream_line_end:2});
  await f.wait(created.job_id,j=>j.progress.phase==='waiting_output');
  await f.commit(created.job_id);await assertRuntimeReleased(f,created.job_id);
  const done=await f.api.getJob(created.job_id);
  assert.equal(calls,1);assert.equal(done.state,'done');assert.equal(done.result.cards.length,1);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,1);
  assert.equal(done.result.warnings.length,1);assert.match(done.result.message,/원본 저장/);
});

// 봇·세션 프리셋 and 캐릭터 작가의 노트, through a real job.
const noteSid='risu_'+sessionIdHash('c|chat');
const drawn=async(f,hash)=>{
  const before=f.host.naiRequests.filter(r=>r.kind==='generate').length;
  const created=await f.api.createJob({...f.request,content_hash:hash});
  const done=await f.wait(created.job_id,j=>j.progress.phase==='waiting_output'||j.state==='done');
  if(done.progress.phase==='waiting_output')await f.commit(created.job_id);
  await assertRuntimeReleased(f,created.job_id);   // the next job is a new one, not this one again
  const sent=f.host.naiRequests.filter(r=>r.kind==='generate');
  assert.equal(sent.length,before+1,'the job drew one image: '+JSON.stringify(done.progress)+' llm '+f.host.llmRequests.length);
  return String(sent.at(-1)?.body.input);
};
test('a job draws with its session\'s preset, else its bot\'s, else Omni\'s; the secondary stays global',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{presets:[{id:'p-omni',name:'Omni',positive:'omnistyletag'},{id:'p-water',name:'수채화',positive:'watercolorstyletag'},{id:'p-anime',name:'애니',positive:'animestyletag'}],active_preset_id:'p-omni',secondary_preset_id:''});
  assert.match(await drawn(f,'omni-1'),/omnistyletag/,'nothing bound: Omni');
  assert.equal((await f.api.savePresetBindings({character_id:'c',character:'p-water'})).character_effective.id,'p-water');
  assert.match(await drawn(f,'bot-1'),/watercolorstyletag/,'the session follows its bot');
  const picked=await f.api.savePresetBindings({character_id:'c',session_id:noteSid,session:'p-anime'});
  assert.deepEqual([picked.effective.id,picked.effective.source,picked.effective.name],['p-anime','session','애니']);
  const input=await drawn(f,'session-1');
  assert.match(input,/animestyletag/,'the session picks its own');assert.doesNotMatch(input,/watercolorstyletag|omnistyletag/);
  await f.api.savePresetBindings({character_id:'c',session_id:noteSid,session:'omni'});
  assert.match(await drawn(f,'omni-2'),/omnistyletag/,'the session follows Omni past its bot');
  assert.equal(f.api.getConfig().card.active_preset_id,'p-omni','Omni\'s own choice is never changed');
  assert.equal((await f.api.savePresetBindings({character_id:'c',session_id:noteSid,session:'gone'})).error.code,'bad_request');
  const listed=await f.api.getPresetBindings({character_id:'c',session_id:noteSid});
  assert.deepEqual(listed.presets.map(p=>p.id),['p-omni','p-water','p-anime']);
  assert.deepEqual([listed.character,listed.session],['p-water','omni']);
});

test('the bot\'s note reaches the tagger before the session\'s, as a disabled lore entry that an empty note removes',async()=>{
  const f=await fixture();
  await f.api.setSessionAuthorNote(noteSid,{prefix:'SESSION NOTE MARK'});
  const saved=await f.api.saveCharacterAuthorNote({character_id:'c',prefix:'BOT NOTE MARK',suffix:'BOT AFTER'});
  assert.deepEqual([saved.ok,saved.prefix,saved.suffix],[true,'BOT NOTE MARK','BOT AFTER']);
  const lore=(await risuai.getCharacterFromIndex(0)).globalLore.filter(e=>e.comment==='omni.nexus.note.character');
  assert.equal(lore.length,1);
  assert.deepEqual([lore[0].key,lore[0].alwaysActive,lore[0].mode,lore[0].selective],['',false,'normal',false],'Risu never injects it');
  assert.deepEqual(await f.api.getCharacterAuthorNote({character_id:'c'}).then(r=>[r.prefix,r.suffix]),['BOT NOTE MARK','BOT AFTER']);
  await drawn(f,'note-1');
  const prompt=f.host.llmRequests.map(r=>r.messages.map(m=>typeof m.content==='string'?m.content:JSON.stringify(m.content)).join('\n')).find(p=>p.includes('BOT NOTE MARK'))||'';
  assert.ok(prompt.includes('# 캐릭터 작가의 노트'),'the bot note reached the tagger');
  assert.ok(prompt.indexOf('BOT NOTE MARK')<prompt.indexOf('SESSION NOTE MARK'),'before the session\'s, which wins');
  await f.api.saveCharacterAuthorNote({character_id:'c',prefix:'',suffix:''});
  assert.equal((await risuai.getCharacterFromIndex(0)).globalLore.some(e=>e.comment==='omni.nexus.note.character'),false,'an empty note takes the entry out');
  assert.equal((await f.api.getCharacterAuthorNote({character_id:'nobody'})).error.code,'not_found');
});

test("감정 에셋's 코스튬별 에셋: the streaming rules ask for a cue's costume number only with costumes on and the switch on", async () => {
  // Costumes off to start with: an earlier test's switch may still be on in the shared settings.
  const f = await fixture(); const card = f.api.getConfig().card; card.stream_inline_tags = true; card.costume = false;
  const asks = async () => (await f.api.inlineTagRules()).includes(f.api.COSTUME_CUE_RULE);
  await f.api.loadEmotionData();
  assert.equal(await asks(), false, 'off: cues as they always were');
  f.api.emotionData().settings.costumes = true;
  assert.equal(await asks(), false, 'costumes off: no list to name one from');
  card.costume = true;
  assert.equal(await asks(), true);
  assert.match(f.api.COSTUME_CUE_RULE, /Name_2 \(delivery\): "Dialogue"/);
  f.api.emotionData().settings.costumes = false;
  assert.equal(await asks(), false);
});

test("감정 에셋's 기본 nude: the streaming rules ask for 이름_nude only with the switch on", async () => {
  const f = await fixture(); f.api.getConfig().card.stream_inline_tags = true;
  await f.api.loadEmotionData();
  const asks = async () => (await f.api.inlineTagRules()).includes(f.api.NUDE_CUE_RULE);
  f.api.emotionData().settings.nude = false;
  assert.equal(await asks(), false, 'off: cues as they always were');
  f.api.emotionData().settings.nude = true;
  assert.equal(await asks(), true);
  assert.match(f.api.NUDE_CUE_RULE, /Name_nude \(delivery\): "Dialogue"/);
  f.api.emotionData().settings.nude = false;
  assert.equal(await asks(), false);
});

test('comic ratio 100%: the tagger is told every shot is a comic, as at 0% every shot is an illustration', async () => {
  const f = await fixture(); const card = f.api.getConfig().card;
  Object.assign(card, { stream_inline_tags: true, comic_gen: 'on', comic_gen_ratio: 100 });
  card.comic_author_note='specific panel priority';
  const all = await f.api.inlineTagRules();
  assert.equal(all.split('specific panel priority').length,2);
  assert.match(all, /Comic ratio is 100%\. Every shot MUST be `comic`/);
  assert.doesNotMatch(all, /Use `comic` only when the moment needs two or more sequential panels/, 'no two-panel rule to talk most shots back into illustrations');
  Object.assign(card,{comic_gen_ratio:50,pov_mode:true,pov_ratio:75});
  const half = await f.api.inlineTagRules();
  assert.match(half, /Comic: ~50% of images/);
  assert.match(half, /POV: ~75% of scenes/);
  assert.match(half, /Comic and POV can overlap/);
  assert.doesNotMatch(half, /pov_this_reply|extra comic-worthy|Use .comic. only when/);
  // Written into the reply, a block's place is the image's: the line range and the list of non-scenes were for
  // reading a finished message, and every chat request paid for them.
  assert.doesNotMatch(half, /comic_line_end|Ignore `<img>`/, 'inline: no line range, no list of blocks that are not scenes');
  const separate = await f.api.taggerRules(card, { imageMin: 1, imageMax: 3 });
  assert.match(separate, /`comic_line_end` the last prose line its page covers/, 'the reply tagger still gets them');
  assert.match(separate, /Ignore `<img>`/);
  card.comic_gen_ratio = 0;
  assert.doesNotMatch(await f.api.inlineTagRules(), /specific panel priority|Comic natural supplement|# Comic layout/);
  assert.match(await f.api.inlineTagRules(), /Comic ratio is 0%\. Every shot MUST be `illustration`/);
});

test('a chat request reads its bot once: its rosters and this chat\'s note come off that read, with no directory of every bot',async t=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,costume:true});
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  await f.api.upsertCharacter('c',{name:'하나',appearance:'1girl, blue hair',attire:'school uniform'});
  // She is of this chat: its greeting names her (only this chat's people are listed).
  const bot=await risuai.getCharacterFromIndex(0);await risuai.setCharacterToIndex(0,{...bot,chats:[{...bot.chats[0],message:[{role:'char',chatId:'g',data:'하나가 손을 흔들었다.'}]}]});
  // Past the directory's own two-second reuse (the write above read it): a directory read would show.
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  t.mock.timers.tick(2100);
  const counts={directory:0,getCharacterFromIndex:0,getCharacter:0,getChatFromIndex:0};
  const real={getDatabase:risuai.getDatabase,getCharacterFromIndex:risuai.getCharacterFromIndex,getCharacter:risuai.getCharacter,getChatFromIndex:risuai.getChatFromIndex};
  risuai.getDatabase=async(only,...rest)=>{if(!Array.isArray(only)||only.includes('characters'))counts.directory++;return real.getDatabase(only,...rest);};
  for(const name of ['getCharacterFromIndex','getCharacter','getChatFromIndex'])risuai[name]=async(...args)=>{counts[name]++;return real[name](...args);};
  try {
    const sent=await replacer([{role:'system',content:'main'},{role:'user',content:'go'}],'model');
    const state=sent.find(m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK))?.content ?? '';
    assert.match(state,/- 하나/,'the chat\'s people reached the request');
    assert.deepEqual(counts,{directory:0,getCharacterFromIndex:1,getCharacter:0,getChatFromIndex:0},'one read of the bot, nothing else of it');
  } finally { Object.assign(risuai,real); }
});

test('전역 캐릭터는 현재 페르소나만, streaming: the persona heads the list though nobody names them, the other globals are gone even named',async()=>{
  const f=await fixture();const card=f.api.getConfig().card;Object.assign(card,{stream_inline_tags:true,user_info_persona_only:true,pov_mode:true,pov_ratio:50});
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const looks={appearance:'1girl, blue hair',attire:'school uniform'},read=risuai.getDatabase;
  await f.api.ensureInrayDisplayModule();
  await f.api.upsertCharacter('c',{name:'하나',...looks});
  await f.api.upsertCharacter('__global__',{name:'유리',...looks});
  await f.api.upsertCharacter('__global__',{name:'소라',aliases:['주인공'],...looks});
  risuai.getDatabase=async(...args)=>({...await read(...args),personas:[{name:'주인공'}],selectedPersona:0});
  try {
    const character=await risuai.getCharacterFromIndex(0);
    await risuai.setCharacterToIndex(0,{...character,chats:[{...character.chats[0],message:[{role:'user',chatId:'u',data:'안녕'},{role:'char',chatId:'r',data:'유리가 하나를 보고 웃었다.'}]}]});
    const sent=await replacer([{role:'system',content:'main'},{role:'user',content:'go'}],'model');
    const state=sent.find(m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK))?.content ?? '';
    assert.deepEqual([...state.matchAll(/^- (\S+)/gm)].map(m=>m[1]),['소라','하나'],'an alias finds them; 유리 is named and still out');
    assert.match(state,/User POV example.*\{"name":"소라","frame":"hands, pov"\}/);
    assert.match(state,/- 소라 \(also: 주인공\) — the user's persona, looks saved/);
  } finally {risuai.getDatabase=read;card.user_info_persona_only=false;}
});

test('저장된 캐릭터 목록 전부 보내기: off, only this chat\'s people are listed; on, everyone with saved looks, and switching it off gives the short list back',async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true});
  let replacer;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')replacer=fn;};
  await f.api.installInlineTags();
  const looks={appearance:'1girl, blue hair',attire:'school uniform'};
  await f.api.upsertCharacter('c',{name:'하나',...looks});
  await f.api.ensureInrayDisplayModule();
  await f.api.upsertCharacter('__global__',{name:'유리',...looks});
  await f.api.upsertCharacter('c',{name:'무명'});
  const state=async(...message)=>{
    const character=await risuai.getCharacterFromIndex(0);await risuai.setCharacterToIndex(0,{...character,chats:[{...character.chats[0],message}]});
    const sent=await replacer([{role:'system',content:'main'},{role:'user',content:'go'}],'model');
    return String(sent.find(m=>String(m.content).startsWith(f.api.INLINE_STATE_MARK))?.content ?? '');
  };
  const names=text=>[...text.matchAll(/^- (\S+)/gm)].map(m=>m[1]).sort();
  const hello={role:'user',chatId:'m1',data:'안녕'};
  assert.equal(f.api.getConfig().card.stream_roster_all,true,'fresh install offers extra saved people');
  f.api.getConfig().card.stream_roster_all=false;
  assert.deepEqual(names(await state(hello)),[],'a new chat: nobody is listed');
  f.api.getConfig().card.stream_roster_all=true;
  const all=await state(hello);
  assert.deepEqual(names(all),['유리','하나'],'everyone with saved looks, met or not; someone with none is not a saved look');
  assert.match(all,/list can include absent people/,'and the model is told what the list is');
  f.api.getConfig().card.stream_roster_all=false;
  const off=await state(hello);
  assert.deepEqual(names(off),[],'off again: having been listed did not make them this chat\'s people');
  assert.doesNotMatch(off,/list can include absent people/);
});

test('외형 없는 인물은 보조 모델로 채우고 생성: only the block that shows them waits, they are asked for once, and then drawn with the looks made',{timeout:20000},async()=>{
  const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
  const first='미나가 문을 열고 웃었다. A narrative paragraph long enough for generating images.';
  const block=(n,body)=>`[[inx${n}]]${body}[[/inx${n}]]`;
  const withMina='{"place":"office, indoor","aspect":"portrait","characters":[{"name":"미나"}]}',empty='{"place":"garden, outdoor","aspect":"portrait","characters":[]}';
  await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:`${first}\n${block(1,withMina)}\n${block(2,empty)}\n${block(3,withMina)}\nLast line.`}]}]});
  const shot=(place,characters)=>({new_characters:[],scenes:[{place,shots:[{aspect:'portrait',characters,line:1,paragraph:0}]}]});
  const job=(n,tagged)=>f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:n,inline_tagged:tagged});
  // The character LLM is slow: its answer is held until the test lets it go.
  f.host.setLlmReply(JSON.stringify({new_characters:[{name:'미나',gender:'girl',appearance:'1girl, pink hair',attire:'white dress'}]}));
  const nativeFetch=risuai.nativeFetch;let release;const gate=new Promise(r=>release=r);
  const runLLMModel=risuai.runLLMModel;
  risuai.nativeFetch=async(url,options)=>{if(String(url).includes('completions'))await gate;return nativeFetch(url,options);};
  risuai.runLLMModel=async input=>{await gate;return runLLMModel(input);};
  const captions=()=>f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions));
  try {
    assert.notEqual(f.api.getConfig().card.stream_fill_looks,false,'on unless switched off');
    const mina=(await job(1,shot('office, indoor',[{name:'미나',action:'smile'}]))).job_id;
    const garden=(await job(2,shot('garden, outdoor',[]))).job_id;
    const again=(await job(3,shot('office, indoor',[{name:'미나',action:'waving'}]))).job_id;
    // The picture with nobody missing is drawn while the other two still wait for her looks.
    await f.wait(garden,j=>j.progress.phase==='waiting_output');
    assert.equal(captions().length,1,'only the picture that could be drawn has been');
    const waiting=await f.wait(mina,j=>/외형 만드는 중/.test(String(j.progress.message)));
    assert.match(String(waiting.progress.message),/미나/);
    release();
    for(const id of [mina,again])await f.wait(id,j=>j.progress.phase==='waiting_output');
    assert.equal(f.host.llmRequests.length,1,'asked for once, though two blocks show her');
    const asked=f.host.llmRequests[0].messages.map(m=>m.content).join('\n');
    assert.match(asked,/Create exactly one character, "미나"/);assert.match(asked,/미나가 문을 열고 웃었다/,'with the line of the reply that names her');
    assert.equal(captions().filter(c=>/pink hair/.test(c)&&/white dress/.test(c)).length,2,'both of her pictures carry the looks made: '+captions().join(' | '));
    // She is saved like anyone a block registers: a later block finds her and asks nobody.
    const later=(await job(4,shot('office, indoor',[{name:'미나',action:'sitting'}]))).job_id;
    await f.wait(later,j=>j.progress.phase==='waiting_output');
    assert.equal(f.host.llmRequests.length,1);
    assert.match(captions().at(-1),/pink hair/);
  } finally { release();risuai.nativeFetch=nativeFetch;risuai.runLLMModel=runLLMModel; }
});

test('외형 없는 인물은 보조 모델로 채우고 생성: off, or when nobody of that name comes back, the block is drawn as written; a failure is not asked for again',{timeout:20000},async()=>{
  const first='A narrative paragraph long enough for generating images.';
  const shot=name=>({new_characters:[],scenes:[{place:'office, indoor',shots:[{aspect:'portrait',characters:[{name,action:'smile'}],line:1,paragraph:0}]}]});
  const open=async()=>{
    const f=await fixture();Object.assign(f.api.getConfig().card,{stream_inline_tags:true,image_min:3,image_max:3});
    const block=n=>`[[inx${n}]]{"place":"office, indoor","aspect":"portrait","characters":[{"name":"미나"}]}[[/inx${n}]]`;
    await risuai.setCharacterToIndex(0,{chaId:'c',name:'C',chats:[{id:'chat',isStreaming:true,message:[{role:'char',chatId:'m',data:`${first}\n${block(1)}\n${block(2)}\nLast line.`}]}]});
    const job=async n=>{const id=(await f.api.createJob({...f.request,assistant_text:first,stream_line_start:1,stream_line_end:1,inline_block:n,inline_tagged:shot('미나')})).job_id;await f.wait(id,j=>j.progress.phase==='waiting_output');};
    const captions=()=>f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions));
    return {f,job,captions};
  };
  // Switched off: nobody is asked, and she is drawn with what the block wrote.
  const off=await open();off.f.api.getConfig().card.stream_fill_looks=false;
  off.f.host.setLlmReply(JSON.stringify({new_characters:[{name:'미나',appearance:'1girl, pink hair'}]}));
  await off.job(1);
  assert.equal(off.f.host.llmRequests.length,0);assert.equal(off.captions().length,1);assert.doesNotMatch(off.captions()[0],/pink hair/);
  // On, and the model makes somebody else: her picture is still drawn, and the next block does not pay for it again.
  const other=await open();
  other.f.host.setLlmReply(JSON.stringify({new_characters:[{name:'다른사람',appearance:'1girl, pink hair'}]}));
  await other.job(1);await other.job(2);
  assert.equal(other.f.host.llmRequests.length,1,'one failed request, not one per block');
  assert.equal(other.captions().length,2);for(const caption of other.captions())assert.doesNotMatch(caption,/pink hair/);
});


for (const last of ['none', 'top_torn,bottom_half']) {
  test(`underwear opt-in, comic changes, illustration inheritance and session state (${last})`, async () => {
    const f = await fixture();
    const card = f.api.getConfig().card;
    const saved = { gender:'girl', age:'25', appearance:'red hair', bottoms:'black skirt', underwear_bottom:'white panties' };
    const off = await f.api.upsertCharacter('c', { ...saved, name:'Mina' });
    assert.ok(!off.underwear_bottom);
    Object.assign(card, { underwear_enabled:true, comic_gen:'on', comic_gen_ratio:50, comic_llm_batch:'once',
      comic_schedule:'overlap', image_min:2, image_max:2, stream_lines_image_max:2 });
    const mixed = last !== 'none';
    const person = await f.api.upsertCharacter('c', { ...saved, name:'Sera', ...(mixed ? {underwear_top:'red bra'} : {}) });
    assert.equal(person.underwear_bottom, 'white panties');
    assert.equal((await f.api.listCharacters('c')).find(row => row.id === person.id).underwear_bottom, 'white panties');
    const main = (await f.api.buildTaggerMessages({...f.request, assistant_text:'Sera and Mina walked home.'}))
      .map(m => m.content).join('\n');
    assert.match(main, mixed ? /Sera.*UW:both/ : /Sera.*UW:bottom/);
    assert.doesNotMatch(main, /white panties|Mina.*UW:/);
    const cast = [{name:'Sera', wear_state:mixed ? 'completely' : 'bottomless'}, {name:'Mina', wear_state:'bottomless'}];
    const shots = [{line:1, kind:'comic', characters:cast},
      {line:2, kind:'illustration', characters:cast}];
    const page = {shot_index:1, cuts:[{base:'top', characters:cast},
      {base:'bottom', characters:[{name:'Sera', underwear:last}]}]};
    f.host.setLlmReply(JSON.stringify({scenes:[{shots}], pages:[page]}));
    const job = await f.api.createJob(f.request);
    await f.wait(job.job_id, j => j.progress.phase === 'waiting_output');
    const captions = f.host.naiRequests.filter(r => r.kind === 'generate')
      .map(r => r.body.parameters.v4_prompt.caption.char_captions.map(c => c.char_caption));
    await f.commit(job.job_id);
    await f.wait(job.job_id, j => j.state === 'done');
    const comic = captions.find(c => c.length === 3);
    assert.match(comic[0], /white panties/);
    assert.match(comic[1], /bottomless/);
    for (const text of [comic[2], captions.find(c => c.length === 2)[0]]) {
      if (mixed) {
        for (const tag of ['torn top', 'partially bottomless', 'red bra', 'white panties']) assert.ok(text.includes(tag), text);
      } else assert.match(text, /bottomless/);
    }
    const asked = f.host.llmRequests.flatMap(r => r.messages.map(m => m.content)).join('\n');
    assert.match(asked, mixed ? /Sera.*UW:both/ : /Sera.*UW:bottom/);
    assert.doesNotMatch(asked, /red bra|white panties|Mina.*UW:/);
    const note = JSON.parse((await f.chat()).localLore.find(e=>e.comment==='omni.nexus.note').content).note;
    assert.equal(note.wear[person.id].underwear, last);
  });
}

test('character states persist by chat, change in order and follow the active mode independently', async()=>{
  const f=await fixture(), a=f.api, card=a.getConfig().card;
  const id='risu_'+sessionIdHash('c|chat');
  await a.upsertCharacter('c',{name:'Mira',age:'30',hair_color:'black hair',hair_style:'hair down'});
  const roster=await a.listCharacters('c'), mira=roster.find(c=>c.name==='Mira');
  const prompt=async()=> (await a.buildTaggerMessages({...f.request,assistant_text:'Mira waves.'})).map(m=>m.content).join('\n');
  const stream=()=>a.inlineTagState({sessionId:'session',characterId:'c',chatId:'chat',recent:['Mira waves.']});
  const save=(state,revision=a.sessionOutfitRevision(id))=>a.persistSessionOutfits(id,[{characters:[{name:'Mira',state}]}],roster,revision);
  const current=async()=> (await a.getSessionAuthorNote(id)).states?.[mira.id]?.text;
  assert.equal(card.state_memory,false);
  assert.equal(card.lite_state_memory,true);
  await save(['+tanned']);
  assert.equal(await current(),undefined);
  card.lite_mode=true;
  await save(['+ponytail','+tanned 260512']);
  await save(['+PONYTAIL']);
  assert.equal(await current(),'ponytail, tanned 260512');
  assert.equal((await a.getSessionAuthorNote('other')).states,undefined);
  for(const msg of [await prompt(),await stream()]) assert.match(msg,/Mira.*ponytail, tanned 260512/);
  assert.match(await a.inlineTagRules(),/characters\[\]\.state/);
  card.lite_state_memory=false;
  await save(['-tanned']);
  assert.doesNotMatch(await prompt(),/characters\[\]\.state|tanned 260512/);
  assert.doesNotMatch(await stream(),/tanned 260512/);
  card.lite_mode=false;
  card.state_memory=true;
  assert.match(await prompt(),/tanned 260512/);
  assert.match(await a.inlineTagRules(),/characters\[\]\.state/);
  await a.persistSessionOutfits(id,[{comic_page:{slots:[{name:'Mira',state:['-tanned','+wet hair']},{name:'Mira',state:['-ponytail']}]}}],roster,a.sessionOutfitRevision(id));
  assert.equal(await current(),'wet hair');
  const revision=a.sessionOutfitRevision(id);
  const edit=text=>a.setSessionAuthorNote(id,{character_state:{id:mira.id,name:mira.name,text}});
  await edit('braid, glasses');
  await save(['+hat'],revision);
  assert.equal(await current(),'braid, glasses');
  await edit('');
  assert.equal(await current(),undefined);
  assert.equal((await a.listCharacters('c')).find(c=>c.id===mira.id).hair_style,'hair down');
});

test('positions only: chat prompt, fixed aspect and no duplicate prompt on model fallback',async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{stream_inline_tags:false,omni_helper_prompt:true,auto_aspect:false,stream_tag_bracket:'at',image_min:2,image_max:4});
  let hook;risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')hook=fn;};
  await f.api.installInlineTags();
  const chat=[{role:'system',content:'system'},{role:'user',content:'next'}];
  const sent=await hook(chat,'model');
  assert.equal(sent.length,3);
  assert.match(sent[1].content,/@@inx1:fixed@@/);
  assert.doesNotMatch(sent[1].content,/new_characters|imgstart/);
  assert.deepEqual(await hook(sent,'model'),sent);
  assert.deepEqual(await hook(chat,'submodel'),chat);
});

for(const lite of [false,true])test('positions: two images and a final single, cumulative prompt and separate slots '+(lite?'Lite manual':'Full auto'),async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{stream_inline_tags:false,omni_helper_prompt:true,auto_aspect:true,lite_mode:lite,stream_fill_looks:false,stream_batch_size:2});
  const lines=[...body.split('\n'),'Last scene at sunset.'];
  const slots=['portrait','square','landscape'].map((aspect,i)=>({n:i+1,line:i+1,aspect,marker:'[[inx'+(i+1)+':'+aspect+']]'}));
  const reply=lines.map((l,i)=>l+'\n'+slots[i].marker).join('\n');
  const chat=await f.chat();chat.message[0].data=reply;await risuai.setChatToIndex(0,0,chat);
  const ids=[];
  for(const group of [slots.slice(0,2),slots.slice(2)]) {
    f.host.setLlmReply(JSON.stringify({scenes:[{place:'botanical garden',shots:group.map(s=>({line:s.line,main:'flowers '+s.n,characters:[],location:'rose garden, outdoor',situation:'walking near roses'}))}]}));
    const job=await f.api.createJob({...f.request,stream_park:lite,assistant_text:lines.slice(0,group.at(-1).line).join('\n'),
      stream_line_start:group[0].line,stream_line_end:group.at(-1).line,inline_block:group[0].n,inline_body:group[0].marker,stream_slots:group});
    assert.ok(job.job_id,JSON.stringify(job));ids.push(job.job_id);
    await f.wait(job.job_id,j=>j.progress.phase==='waiting_output');
    assert.equal((await f.chat()).message[0].data,reply);
  }
  assert.equal(f.host.llmRequests.length,2);
  const [one,two]=f.host.llmRequests.map(r=>r.messages);
  assert.equal(one[0].content,two[0].content);
  assert.match(one.at(-1).content,/L1 illustration portrait; L2 illustration square/);
  assert.match(two.at(-1).content,/exactly 1 shots.*L3 illustration landscape/);
  assert.match(JSON.stringify(two),/First narrative.*Last scene.*rose garden/);
  assert.equal(f.host.naiRequests.filter(r=>r.kind==='generate').length,lite?0:3);
  const result=await f.commit(ids[0],{job_ids:ids,output_message_id:'m'});
  assert.ok(result.ok,JSON.stringify(result));
  for(const id of ids)await f.wait(id,j=>j.state==='done');
  const stored=(await f.chat()).message[0].data;
  assert.doesNotMatch(stored,/\[\[inx\d+:/);
  assert.equal(analysisBody(stored),lines.join('\n'));
  if(lite)for(const s of slots)assert.ok(stored.includes('inxw'+s.n) && stored.includes('flowers '+s.n),stored);
  else assert.equal((stored.match(/@inray::/g)||[]).length,3,stored);
});
test('a costume added in the cast block stays selected through later streaming pictures',{timeout:15000},async()=>{
  const f=await fixture();
  Object.assign(f.api.getConfig().card,{stream_inline_tags:true,costume:true,stream_fill_looks:false});
  await f.api.upsertCharacter('c',{name:'Hana',appearance:'girl, black hair',gender:'girl',attire:'white shirt',
    costumes:[{name:'default',attire:'white shirt'},{name:'school',attire:'blue uniform'}]});
  await f.api.registerInlineCast({...f.request,new_costumes:[{name:'Hana',costumes:[{name:'school',attire:'red dress'}]}]});
  const ids=[];
  for(const costume of ['school','school','school[1]']){
    const tagged={scenes:[{place:'park',shots:[{aspect:'portrait',line:1,paragraph:0,characters:[{name:'Hana',costume,action:'standing'}]}]}]};
    ids.push((await f.api.createJob({...f.request,assistant_text:'First narrative paragraph long enough for generating images.',
      stream_line_start:1,stream_line_end:1,inline_block:ids.length+1,inline_tagged:tagged})).job_id);
  }
  for(const id of ids)await f.wait(id,j=>j.progress.phase==='waiting_output');
  const captions=f.host.naiRequests.filter(r=>r.kind==='generate').map(r=>JSON.stringify(r.body.parameters?.v4_prompt?.caption?.char_captions ?? r.body));
  assert.equal(captions.length,3);
  assert.match(captions[0],/red dress/);
  assert.match(captions[1],/red dress/);
  assert.match(captions[2],/blue uniform/);
  await f.commit(ids[0],{job_ids:ids});
  for(const id of ids)await f.wait(id,j=>j.state==='done');
});
