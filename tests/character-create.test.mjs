import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

const bundled = await build({stdin:{contents:`
 export * from './src/domain/character/create';
 export {getConfig,setConfig} from './src/services/context';
 export {openDb} from './src/storage/stores';
 export {seedPrompts,setPrompt} from './src/services/settings';
 export {upsertCharacter,listCharacters} from './src/services/characters';
 export {buildTaggerMessages,assetTriggerPoolForRequest,flattenShots,taggerTextIndex} from './src/services/tagger';
 export {routeFetch} from './src/api/router';
 export {callLlm} from './src/services/llm-call';
 `,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'esm',platform:'node',define:{__PLUGIN_ID__:'"omni-nexus"'},plugins:process.env.BREAK_CREATE_BATCH_GUARD?[{
 name:'break-batch-validation',setup(builder){builder.onLoad({filter:/domain[\\/]character[\\/]create\.ts$/},args=>({loader:'ts',contents:readFileSync(args.path,'utf8').replace("if (!row || !characterHasAppearance(row))",'if (!row)')}));},
}]:process.env.BREAK_TAGGER_LENGTH?[{
 name:'restore-short-limit',setup(builder){builder.onLoad({filter:/tagging[\\/]limits\.ts$/},args=>({loader:'ts',contents:readFileSync(args.path,'utf8').replace('50_000','20_000')}));},
}]:[]});
let instance=0;
async function runtime() {
 const host=installHost({promptsDir:'prompts',seed:42});
 await mkdir('.test-build/character-create',{recursive:true});
 const modulePath=resolve(`.test-build/character-create/runtime-${instance++}.mjs`);
 await writeFile(modulePath,bundled.outputFiles[0].text);
 const api=await import(pathToFileURL(modulePath).href);
 await globalThis.risuai.setDatabase({modules:[{id:'inlay-inray-display',namespace:'inlay.inray_display',lorebook:[],assets:[]}],enabledModules:[]});
 await api.openDb();await api.seedPrompts();
 const config=api.getConfig();
 config.card={...config.card,preprocessing:false,llm_reverse_bar:false,llm_tag_cal:false,comic_gen:false,char_info:false,user_info:false,lorebook:true,asset_nai_tags:'off',include_max:0};
 config.llm={source:'custom',provider:'openai',endpoint:'https://api.openai.com/v1/chat/completions',model:'main-text',api_key:'test'};
 config.llm_roles={...config.llm_roles,asset_char:{...config.llm,model:'character-text',follow_main:false}};
 api.setConfig(config);
 return {host,api,config};
}
const hajin={name:'하진',aliases:['하진','Hajin'],given_name:'하진',given_name_variants:['하진','Hajin'],gender:'female',appearance:'mature female',hair_color:'brown hair',hair_style:'side ponytail',eye_color:'brown eyes',attire:'white shirt',bottoms:'black pants'};
const minji={name:'민지',aliases:['민지','Minji'],given_name:'민지',given_name_variants:['민지','Minji'],gender:'female',appearance:'girl',hair_color:'blue hair',hair_style:'long hair',eye_color:'blue eyes',attire:'gray hoodie',bottoms:'jeans'};
const body={session_id:'char_parity',character_id:'char_parity',scope:'char_parity',instruction:'하진: 중년 여성, 갈색 머리·갈색 눈, 사이드테일, 흰 셔츠, 검은 바지.\n\n민지: 파란 머리와 파란 눈, 긴 생머리, 회색 후드와 청바지.'};

for (const scope of ['__global__', 'owner']) test('edited aliases stay deleted after reloading '+scope, async()=>{
 const {api}=await runtime();
 await globalThis.risuai.setCharacterToIndex(0,{chaId:'owner',name:'Owner',chats:[{id:'chat',message:[]}]});
 const base={id:'alias-check',name:'Alpha'};
 const names=async()=> (await api.listCharacters(scope)).find(row=>row.id===base.id).aliases;
 await api.upsertCharacter(scope,{...base,aliases:['Ace']});
 await api.upsertCharacter(scope,{...base,aliases:['Bee']});
 assert.deepEqual(await names(),['Alpha','Ace','Bee']);
 await api.upsertCharacter(scope,{...base,aliases:['Ace']},{replaceAliases:true});
 assert.deepEqual(await names(),['Alpha','Ace']);
 await api.upsertCharacter(scope,{...base,aliases:[]},{replaceAliases:true});
 assert.deepEqual(await names(),['Alpha']);
});

test('actual tagging request carries 50,000 characters; lore/assets search stops at 30,000',async()=>{
 const {api,host}=await runtime();
 const story='x'.repeat(25_000)+'EARLY_LORE'+'y'.repeat(10_000)+'LATE_LORE'+'z'.repeat(14_950)+'STORY_END';
 const lorebook=[{key:'EARLY_LORE',content:'EARLY_REFERENCE'}, {key:'LATE_LORE',content:'LATE_REFERENCE'}];
 const messages=await api.buildTaggerMessages({session_id:'',assistant_text:story,lorebook});
 const prose=messages.at(-1).content;
 assert.ok(prose.includes('STORY_END'));
 assert.ok(prose.includes('LATE_LORE'));
 await api.callLlm(api.getConfig().llm,messages);
 assert.ok(host.llmRequests.at(-1).messages.at(-1).content.includes('STORY_END'),'the provider receives the long message tail');
 assert.ok(JSON.stringify(messages).includes('EARLY_REFERENCE'));
 assert.ok(!JSON.stringify(messages).includes('LATE_REFERENCE'));
 assert.deepEqual(api.assetTriggerPoolForRequest({assistant_text:story,lorebook}),['EARLY_LORE']);
 const long=await api.buildTaggerMessages({session_id:'',assistant_text:'x'.repeat(49_990)+'KEPT_END!!'+'OUTSIDE_LIMIT'});
 assert.ok(long.at(-1).content.includes('KEPT_END!!'));
 assert.ok(!long.at(-1).content.includes('OUTSIDE_LIMIT'));
 // Existing characters near the end still reach the main tagger, independently of asset lookup.
 await api.upsertCharacter('char_parity',{id:'tail',name:'LATE_LORE',aliases:['LATE_LORE'],appearance:'TAIL_CHARACTER_LOOK'});
 const cast=await api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',assistant_text:story});
 assert.ok(JSON.stringify(cast).includes('TAIL_CHARACTER_LOOK'));
});

test('pussy·penis는 보일 때만: off changes no prompt; on, the tagger is told when to write them',async()=>{
 const {api,config}=await runtime();
 const ask=async()=>(await api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',assistant_text:'문을 열었다.'})).map(m=>m.content).join('\n');
 assert.doesNotMatch(await ask(),/only when seen/);
 config.card={...config.card,genitals_when_visible:true};api.setConfig(config);
 const on=await ask();
 assert.match(on,/## pussy \/ penis only when seen/);
 assert.match(on,/characters\[\]\.action only when it can be seen in this shot/);
 assert.match(on,/bodies overlap/);assert.match(on,/x-ray/);
});

test('comic share never rewrites the tagged images, including off and 100%',async()=>{
 const {api,config}=await runtime();
 for(const share of [0,1,25,50,99,100]){
   config.card={...config.card,comic_gen:share?'on':'off',comic_gen_ratio:share};api.setConfig(config);
   const shots=[{kind:'comic',line:1,comic_line_end:2},{kind:'illustration',line:3}];
   const out=api.flattenShots({scenes:[{shots}]},'one\ntwo\nthree');
   assert.deepEqual(out.map(s=>s.kind),['comic','illustration']);
   assert.equal(out[0].comic_line_end,2);
   assert.equal(api.flattenShots({scenes:[{shots:[shots[0]]}]})[0].kind,'comic');
 }
});

test('legacy POV reference survives saves but no longer injects an absent character',async()=>{
 const {api,config}=await runtime();
 await api.upsertCharacter('char_parity',{id:'me',name:'POV_SELF',aliases:['POV_SELF'],gender:'boy',appearance:'SELF_BODY_LOOK',pov_reference:true});
 await api.upsertCharacter('char_parity',{id:'other',name:'NOT_NAMED',aliases:['NOT_NAMED'],gender:'girl',appearance:'OTHER_BODY_LOOK'});
 const ask=async text=>(await api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',assistant_text:text})).map(m=>m.content).join('\n');
 const off=await ask('나는 문을 열었다.');
 assert.doesNotMatch(off,/SELF_BODY_LOOK|## POV|Viewpoint reference/);
 config.card={...config.card,pov_mode:true};api.setConfig(config);
 const on=await ask('나는 문을 열었다.');
 assert.match(on,/## POV/);
 assert.doesNotMatch(on,/Viewpoint reference|POV_SELF|SELF_BODY_LOOK|Never add them to a shot/);
 assert.doesNotMatch(on,/OTHER_BODY_LOOK/,'other absent characters stay out');
 const named=await ask('POV_SELF가 문을 열었다.');
 assert.doesNotMatch(named,/Viewpoint reference/);
 assert.match(named,/POV_SELF ← appearance=[^\n]*SELF_BODY_LOOK/);
 await api.upsertCharacter('char_parity',{id:'me',name:'POV_SELF',aliases:['POV_SELF'],gender:'boy',appearance:'SELF_BODY_LOOK'});
 assert.equal((await api.listCharacters('char_parity')).find(c=>c.id==='me').pov_reference,true,'a save that does not send it keeps it');
 await api.upsertCharacter('char_parity',{id:'me',name:'POV_SELF',aliases:['POV_SELF'],gender:'boy',appearance:'SELF_BODY_LOOK',pov_reference:false});
 assert.equal((await api.listCharacters('char_parity')).find(c=>c.id==='me').pov_reference,undefined);
});

test('전역 캐릭터는 현재 페르소나만: the one global who is the persona is offered unnamed, the others are gone, the bot\'s stay',async()=>{
 const {api,config}=await runtime();
 const read=globalThis.risuai.getDatabase;let selected=0;
 globalThis.risuai.getDatabase=async(...args)=>({...await read(...args),personas:[{name:'NAME_ME'},{name:'ALIASED'}],selectedPersona:selected});
 try {
  await api.upsertCharacter('__global__',{id:'by-alias',name:'BY_ALIAS',aliases:['NAME_ME'],gender:'boy',appearance:'ALIAS_LOOK'});
  await api.upsertCharacter('__global__',{id:'by-name',name:'NAME_ME',aliases:['MEE'],gender:'boy',appearance:'NAME_LOOK'});
  await api.upsertCharacter('__global__',{id:'stranger',name:'STRANGER',aliases:['ALIASED'],gender:'girl',appearance:'STRANGER_LOOK'});
  await api.upsertCharacter('char_parity',{id:'own',name:'OWN_ROW',aliases:['OWN_ROW'],gender:'girl',appearance:'OWN_LOOK'});
  const ask=async text=>(await api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',assistant_text:text})).map(m=>m.content).join('\n');
  const off=await ask('STRANGER와 OWN_ROW가 웃었다.');
  assert.match(off,/STRANGER_LOOK/);assert.doesNotMatch(off,/NAME_LOOK|user persona/,'off: as ever');
  config.card={...config.card,user_info_persona_only:true};api.setConfig(config);
  const on=await ask('STRANGER와 OWN_ROW가 웃었다.');
  assert.doesNotMatch(on,/STRANGER_LOOK/,'named or not, another global is ignored');
  assert.doesNotMatch(on,/ALIAS_LOOK/,'a whole name beats an alias');
  assert.match(on,/OWN_LOOK/,'the bot\'s own stay');
  assert.match(on,/user persona[^]*NAME_LOOK/,'unnamed in the text, they are still offered');
  const named=await ask('NAME_ME가 웃었다.');
  assert.match(named,/NAME_LOOK/);assert.doesNotMatch(named,/## The user persona/,'named: among those present');
  selected=1;
  const other=await ask('아무도 없었다.');
  assert.match(other,/STRANGER_LOOK/,'the persona changes, the character follows: by alias here');
  assert.doesNotMatch(other,/NAME_LOOK/);
  await api.upsertCharacter('__global__',{id:'stranger',name:'STRANGER',aliases:['ALIASED'],gender:'girl',appearance:'STRANGER_LOOK',disabled:true});
  assert.doesNotMatch(await ask('아무도 없었다.'),/STRANGER_LOOK/,'비활성화 stays their word');
  assert.equal((await api.listCharacters('__global__')).some(row=>'persona_active' in row),false,'the mark is never saved');
 } finally {globalThis.risuai.getDatabase=read;config.card={...config.card,user_info_persona_only:false};api.setConfig(config);}
});

test('one description call adds multiple characters with names, aliases, look slots and clothes',async()=>{
 const {api,host}=await runtime();
 const db=await globalThis.risuai.getDatabase();
 const index=db.characters.findIndex(c=>c.chaId==='char_parity');
 await globalThis.risuai.setCharacterToIndex(index,{...db.characters[index],globalLore:[{key:'하진',content:'HAJIN_LORE_REFERENCE'},{key:'무관한사람',content:'UNRELATED_LORE'}]});
 await api.upsertCharacter('char_parity',{id:'existing',name:'Existing',aliases:['기존인물'],appearance:'EXISTING_ROSTER_LOOK'});
 await api.setPrompt('character_common','SHARED_CHARACTER_RULE');
 host.setLlmReply(JSON.stringify({new_characters:[hajin,minji]}));
 const result=(await api.routeFetch('/v1/characters/create-from-description',{method:'POST',body})).data;
 assert.equal(result.ok,true);assert.equal(result.added,2);assert.deepEqual(result.names.sort(),['하진','민지'].sort());
 assert.equal(host.llmRequests.length,1);assert.equal(host.llmRequests[0].model,'character-text');
 const text=JSON.stringify(host.llmRequests[0].messages);
 for(const term of ['SHARED_CHARACTER_RULE','new_characters','HAJIN_LORE_REFERENCE','EXISTING_ROSTER_LOOK',body.instruction.split('\n')[0]]) assert.ok(text.includes(term),term);
 assert.ok(!text.includes('UNRELATED_LORE'));
 assert.doesNotMatch(text,/\b(?:NPC|mob|extra character)\b/i);
 const rows=await api.listCharacters('char_parity');
 assert.equal(rows.length,3);
 for(const expected of [hajin,minji]) {
  const row=rows.find(r=>r.name===expected.name);assert.ok(row);
  assert.ok(row.aliases.includes(expected.name));assert.ok(row.aliases.includes(expected.aliases[1]));
  for(const key of ['given_name','hair_color','hair_style','eye_color','attire','bottoms']) assert.equal(row[key],expected[key],key);
 }
 assert.deepEqual(await api.listCharacters('__global__'),[]);
});

test('existing identity and filled appearance survive repeated creation; global scope works',async()=>{
 const {api,host}=await runtime();
 await api.upsertCharacter('char_parity',{...hajin,id:'kept',appearance:'KEEP_APPEARANCE',attire:'KEEP_SHIRT'});
 const before=await api.listCharacters('char_parity');
 host.setLlmReply(JSON.stringify({new_characters:[{...hajin,appearance:'red hair',attire:'red shirt'}]}));
 const result=(await api.routeFetch('/v1/characters/create-from-description',{method:'POST',body})).data;
 assert.equal(result.added,0);
 const after=await api.listCharacters('char_parity');
 assert.equal(after.length,1);assert.equal(after[0].id,'kept');assert.equal(after[0].appearance,before[0].appearance);
 assert.equal(after[0].attire,before[0].attire);assert.deepEqual(after[0].aliases,before[0].aliases);
 // The same person created again brings only another 「기본 외형·의상」: there is one already, so nothing is added.
 assert.equal(after[0].costumes.length,before[0].costumes.length,'no second default look');
 assert.ok(!after[0].costumes.some(c=>c.appearance?.includes('red hair')),'the existing default is kept as it was');
 assert.match(textForCreation(host),/application adds them/);
 host.setLlmReply(JSON.stringify({new_characters:[minji]}));
 const global=(await api.routeFetch('/v1/characters/create-from-description',{method:'POST',body:{...body,scope:'__global__'}})).data;
 assert.equal(global.added,1);assert.equal((await api.listCharacters('__global__'))[0].name,'민지');
 assert.equal((await api.listCharacters('char_parity')).length,1);
});

function textForCreation(host) { return JSON.stringify(host.llmRequests.at(-1).messages); }

test('the triggered roster sends full-name costume notes and the selection instruction to the LLM',async()=>{
 const {api,host}=await runtime();
 await api.upsertCharacter('char_parity',{id:'kim',name:'김지수',surname:'김',given_name:'지수',aliases:['지수'],appearance:'girl, pale skin',eye_color:'blue eyes',attire:'uniform'});
 await api.upsertCharacter('char_parity',{id:'han',name:'한지수',surname:'한',given_name:'지수',aliases:['한지수'],appearance:'girl, dark skin',eye_color:'green eyes',attire:'coat'});
 const messages=await api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',assistant_text:'한지수가 교실로 들어왔다.',card:{costume:true}});
 const text=JSON.stringify(messages);
 for(const term of ['김지수 · ','한지수 · ','Compare that name with the person in the story','exact supplied roster name'])assert.ok(text.includes(term),term);
 await api.callLlm(api.getConfig().llm,messages);
 assert.ok(JSON.stringify(host.llmRequests.at(-1).messages).includes('한지수 · '));
});

test('a malformed member prevents the entire batch from being saved; empty input never calls LLM',async()=>{
 const {api,host}=await runtime();
 for(const reply of [{new_characters:[hajin,{name:'EmptyLook'}]},{new_characters:[hajin,{}]},{scenes:[]},{new_characters:[]}]) {
  host.setLlmReply(JSON.stringify(reply));
  await assert.rejects(api.routeFetch('/v1/characters/create-from-description',{method:'POST',body}),/외형 정보|이름이 없는|new_characters/);
  assert.deepEqual(await api.listCharacters('char_parity'),[]);
 }
 const before=host.llmRequests.length;
 for(const instruction of ['', '  ', 'x'.repeat(20_001)]) await assert.rejects(api.routeFetch('/v1/characters/create-from-description',{method:'POST',body:{...body,instruction}}));
 assert.equal(host.llmRequests.length,before);
});

test('the settings-selected bot receives characters and references even if another chat is live',async()=>{
 const {api,host}=await runtime();
 const db=await globalThis.risuai.getDatabase();
 const selected=db.characters.findIndex(row=>row.chaId==='char_style');
 await globalThis.risuai.setCharacterToIndex(selected,{...db.characters[selected],globalLore:[{key:'민지',content:'SELECTED_BOT_REFERENCE'}]});
 host.setLlmReply(JSON.stringify({new_characters:[minji]}));
 const result=(await api.routeFetch('/v1/characters/create-from-description',{method:'POST',body:{...body,character_id:'char_style',session_id:'char_style',scope:'char_style'}})).data;
 assert.equal(result.added,1);
 assert.ok(JSON.stringify(host.llmRequests[0]).includes('SELECTED_BOT_REFERENCE'));
 assert.equal((await api.listCharacters('char_style'))[0].name,'민지');
 assert.deepEqual(await api.listCharacters('char_parity'),[]);
});

test('saving a character retains all distinct outfits with matching descriptions, including the worn form', async () => {
 const {api}=await runtime();
 const c=(name,note)=>({name,note,attire:name,accessories:''});
 await api.upsertCharacter('char_parity',{name:'래그',id:'lag',costumes:[c('default','래그 · 기본 외형·의상'),c('hostage','tied up hostage'),c('Lag_default','Lag · 기본 외형·의상'),c('Lag_default_2','Lag · 기본 외형·의상'),c('래그_default','래그 · 기본 외형·의상'),c('래그_hostage','래그 · tied up hostage'),c('붉은래그_default','붉은래그 · 기본 외형·의상')],active_costume:5});
 const row=(await api.listCharacters('char_parity')).find(r=>r.id==='lag');
 const names=['default','hostage','Lag_default','Lag_default_2','래그_default','래그_hostage','붉은래그_default'];
 assert.deepEqual(row.costumes.map(x=>x.name),names);
 assert.deepEqual(row.costumes.map(x=>x.attire),names);
 assert.equal(row.active_costume,5,'the worn 래그_hostage stays selected');
});

test('a tagging request begins as the last one did for as long as it can: settings, bot and persona first; what a reply or a batch brings after',async()=>{
 const {api,config}=await runtime();
 config.card={...config.card,char_info:true,user_info:true,pov_mode:true,pov_ratio:50};api.setConfig(config);
 await api.upsertCharacter('char_parity',{id:'seen',name:'SEEN_ONE',aliases:['SEEN_ONE'],gender:'girl',appearance:'SEEN_LOOK'});
 const base={session_id:'char_parity',character_id:'char_parity',character_description:'BOT_DESCRIPTION',persona_description:'ME_DESCRIPTION'};
 const random=Math.random;
 const ask=async(extra,roll)=>{Math.random=()=>roll;try{return await api.buildTaggerMessages({...base,...extra});}finally{Math.random=random;}};
 const fixed=messages=>messages.findLastIndex(m=>m.content.includes('BOT_DESCRIPTION') || m.content.includes('ME_DESCRIPTION'))+1;
 const yes=await ask({assistant_text:'SEEN_ONE이 문을 열었다.'},0.1),no=await ask({assistant_text:'비가 왔다.'},0.9);
 const head=fixed(yes);
 assert.ok(head>=2,'rules, then the bot (and the persona, where the host has one)');
 assert.deepEqual(no.slice(0,head),yes.slice(0,head),'to the letter, whatever the reply and the dice');
 assert.ok(yes.slice(0,head).every(m=>m.role==='system'));
 assert.match(yes[0].content,/## POV/);
 assert.match(yes[0].content,/POV: ~50% of scenes/);
 assert.doesNotMatch(yes[0].content,/prev_location: /,'the place before is no longer at the rules\' end');
 const tail=messages=>messages.slice(head).map(m=>m.content).join('\n');
 for(const reply of [yes,no]){
   assert.match(tail(reply),/prev_location: \(none\)/);
   assert.doesNotMatch(reply.map(m=>m.content).join('\n'),/pov_this_reply/);
 }
 assert.match(tail(yes),/SEEN_LOOK/,'who is in the message comes after the part that stays');
 assert.equal(api.taggerTextIndex(yes),yes.length-1,'a whole message is still the last turn');
 config.card={...config.card,pov_ratio:100};api.setConfig(config);
 const always=await ask({assistant_text:'비가 왔다.'},0.9);
 assert.match(always[0].content,/## POV/);
 assert.doesNotMatch(always.map(m=>m.content).join('\n'),/pov_this_reply|POV share:/);
 assert.match(always[0].content,/every shot and comic cut/);
 config.card.pov_ratio=0;api.setConfig(config);
 assert.doesNotMatch((await ask({assistant_text:'비가 왔다.'},0.1))[0].content,/## POV|POV: ~/);
 // A batch of a reply's lines: the reply so far, then everything of the batch; the next batch begins as this one whole.
 config.card={...config.card,pov_ratio:50};api.setConfig(config);
 const lines=['첫 줄.','SEEN_ONE이 웃었다.','셋째 줄.','넷째 줄.'];
 const first=await ask({assistant_text:lines.slice(0,2).join('\n'),stream_line_start:1,stream_line_end:2},0.1);
 const second=await ask({assistant_text:lines.join('\n'),stream_line_start:3,stream_line_end:4},0.9);
 const at=api.taggerTextIndex(first);
 assert.equal(at,head,'the reply follows the part that stays at once');
 assert.equal(api.taggerTextIndex(second),at);
 assert.deepEqual(second.slice(0,at),first.slice(0,at));
 assert.ok(second[at].content.startsWith(first[at].content),'the lines before are the last batch\'s, to the letter');
 assert.match(first.at(-1).content,/^STREAM LINE BATCH: choose shots ONLY from L1 through L2/);
 assert.match(second.at(-1).content,/^STREAM LINE BATCH: choose shots ONLY from L3 through L4/);
 assert.ok(first.slice(at+1).some(m=>m.content.includes('SEEN_LOOK')),'who is in it: after the reply');
 assert.ok(first.slice(at+1).some(m=>m.role==='user' && m.content.startsWith('# Reference: Chat state') && m.content.includes('prev_location: ')));
});

test('what the user wrote for this chat stays among what does not change; only what is worn now follows the references',async()=>{
 const {api,config}=await runtime();
 config.card={...config.card,char_info:true};api.setConfig(config);
 const ask=text=>api.buildTaggerMessages({session_id:'char_parity',character_id:'char_parity',character_description:'BOT_DESCRIPTION',assistant_text:text});
 const messages=await ask('비가 왔다.');
 const bot=messages.findIndex(m=>m.content.includes('BOT_DESCRIPTION')),state=messages.findIndex(m=>m.content.startsWith('# Reference: Chat state'));
 assert.ok(bot>0 && state>bot,'the chat\'s state comes after the bot');
 assert.equal(messages[state].role,'user','a user turn: a provider that gathers system turns at the head leaves it where it is');
 assert.ok(messages.slice(0,bot+1).every(m=>m.role==='system'));
 assert.equal(messages.at(-1).role,'user');
});
