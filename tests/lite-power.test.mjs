import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const built=await build({stdin:{contents:`
  export {getConfig,setConfig} from './src/services/context';
  export {idbPut} from './src/storage/stores';
  export {inlineTagRules,inlineTagState} from './src/services/inline-tagging';
  export {upsertCharacters,listCharacters} from './src/services/characters';
  export {saveCharacterFolders} from './src/services/folders';
  export {INRAY_DISPLAY_MODULE_ID} from './src/domain/inray-display';
  export {listAuthorNotePresets,saveAuthorNotePresets,refreshPickedExampleNote} from './src/services/author-note-presets';
  export {buildTaggerMessages} from './src/services/tagger';
  export {botFrom,holdBot} from './src/storage/current-bot';
  export {selectLiteCast} from './src/services/lite-cast';
  export {seedPrompts,getPrompt,setPrompt,updateSettings} from './src/services/settings';
  export {loadTtsData} from './src/storage/tts-store';
  export {omniTts} from './src/services/tts-runtime';
  export {omniSound} from './src/services/sound-runtime';
  export {loadEmotionData} from './src/storage/emotion-store';
  export {COSTUME_CUE_RULE,NUDE_CUE_RULE} from './src/services/inline-tagging';
  export {installPower} from './src/services/power';
  export {installInlineTags,inlineTagsOn} from './src/services/inline-tagging';
  export {createJob} from './src/services/jobs';
  export {generateInlineWait} from './src/services/inline-waits';
  export {messageControlsOf,messageControlsRules} from './src/domain/message-controls';
  export {inlineShotTagged} from './src/domain/prompt/inline-shots';
  export {taggerRules,flattenShots} from './src/services/tagger';
  export {liteRoster} from './src/domain/prompt/lite';
  export {buildGenerationForShot,isComicShot} from './src/services/generation';
  export {writeHostDatabase} from './src/core/host';
`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'api'});
const storage=new Map();
const db={enabledModules:['other','omni-tts','omni-inline-tags','omni-place','inlay-gallery','omni-bgm']};
const ctx={console,performance,setTimeout,clearTimeout,TextEncoder,TextDecoder,URL,structuredClone,crypto:globalThis.crypto,
  risuai:{pluginStorage:{getItem:async k=>storage.get(k),setItem:async(k,v)=>storage.set(k,v)},
    getDatabase:async()=>structuredClone(db),setDatabase:async patch=>Object.assign(db,patch)}};
runInNewContext(built.outputFiles[0].text,ctx);
const a=ctx.api;
test('Lite rows preserve every look and separate outfit fields without shifting empty cells',()=>{
  const card={costume:true,underwear_enabled:true};
  const person={name:'봄',aliases:['Spring','봄이'],persona_active:true,gender:'girl',original:'Spring (story)',
    age:'28',height:'170',hair_color:'silver hair',hair_style:'bob cut',eye_color:'green eyes',
    face:'freckles',appearance:'1.5::slender::',upper_body:'broad shoulders',lower_body:'long legs',hands:'gloves',
    nude_upper:'star tattoo',nude_lower:'ankle mark',breast_size:'flat chest',penis_size:'custom anatomy',
    attire:'white shirt',bottoms:'blue jeans',shoes:'boots',accessories:'key|ring\nwatch',wear_state:'clothed',
    underwear_top:'white undershirt',underwear_bottom:'shorts',underwear:'both'};
  const rows=a.liteRoster([{name:'나래',shoes:'heels'},person],card,'Spring').split('\n');
  assert.equal(rows.length,3);
  const [header,first,second]=rows.map(line=>line.split('|'));
  assert.deepEqual(header,'name|aliases|costume|looks|top|bottoms|shoes|props|wear|UW_top|UW_bottom|UW_state'.split('|'));
  assert.equal(first.length,header.length);
  assert.equal(second.length,header.length);
  assert.deepEqual(first.slice(0,3),['봄','Spring, 봄이','default']);
  for(const key of ['gender','original','age','height','hair_color','hair_style','eye_color','face','appearance','upper_body','lower_body','hands','nude_upper','nude_lower','breast_size','penis_size'])
    assert.ok(first[3].includes(person[key]),key);
  assert.match(first[3],/persona/);
  assert.deepEqual(first.slice(4),['white shirt','blue jeans','boots','key｜ring, watch','clothed','white undershirt','shorts','both']);
  assert.equal(second[6],'heels');
  assert.doesNotMatch(a.liteRoster([person],{}),/UW_|white undershirt|shorts|costume/);
  assert.equal(a.liteRoster([],card),'');
  const changed={name:'Mira',costumes:[{name:'default'},{name:'gown'}],active_costume:1};
  assert.equal(a.liteRoster([changed],card).split('\n')[1].split('|')[2],'gown[1]');
});
test('Lite sends the same compact wardrobe to inline and post-reply taggers',async()=>{
  const before=a.getConfig();
  try {
    db.modules=[{id:a.INRAY_DISPLAY_MODULE_ID,lorebook:[]}];
    a.setConfig({...before,card:{...before.card,lite_mode:true,costume:true,underwear_enabled:true,stream_roster_all:true,asset_nai_tags:'off'}});
    await a.upsertCharacters('__global__',[{name:'Mira',hair_color:'teal hair',attire:'red coat',bottoms:'slacks',shoes:'sneakers'}]);
    const mira=(await a.listCharacters('__global__')).find(c=>c.name==='Mira');
    await a.saveCharacterFolders('__global__','',[{id:'team',name:'Team',members:[mira.id],appearance:'silver freckles'}]);
    const inline=await a.inlineTagState({sessionId:'__global__',recent:['Mira arrived.']});
    const post=(await a.buildTaggerMessages({session_id:'__global__',assistant_text:'Mira arrived.'})).map(m=>m.content).join('\n');
    const row=inline.split('\n').find(line=>line.startsWith('Mira|'));
    assert.ok(row?.includes('teal hair') && row.includes('|red coat|slacks|sneakers|'),inline);
    assert.equal(row.split('silver freckles').length,2,'shared appearance included once');
    assert.ok(post.includes(row),post);
  }finally{await a.saveCharacterFolders('__global__','',[]);delete db.modules;a.setConfig(before)}
});
test('Lite keeps the persona, current reply, aliases and newest history ahead of the ten person cutoff',async()=>{
  const older=Array.from({length:12},(_,i)=>({name:'Person'+String(i).padStart(2,'0')}));
  const saved=[...older,{name:'Me',persona_active:true},{name:'보민',surname:'한',surname_variants:['Han'],given_name:'보민',given_name_variants:['Bomin']},
    {name:'Ari',aliases:['Cloud']},{name:'Unseen',hair_color:'pink hair'}];
  const history={user:'HAN BOMIN',recent:['Person03','Person04'],story:older.map(c=>c.name)};
  const rows=await a.selectLiteCast(saved,'',null,history,'cloud',true);
  assert.deepEqual(Array.from(rows,c=>c.name),['Me','Ari','보민','Person03','Person04','Person11','Person10','Person09','Person08','Person07']);
});
test('only new chats scan ten messages once, including when the first scan found nobody', async()=>{
  const roster=['Outside','Tenth','Late','Now','Before'].map(name=>({name,id:name}));
  const cast=async(id,story,recent=[],user='')=>Array.from(await a.selectLiteCast(roster,id,null,{story,recent,user},'',false),c=>c.name);
  assert.deepEqual(await cast('once',['Outside','Tenth',...Array(9).fill('')]),['Tenth']);
  assert.deepEqual(await cast('once',()=>{throw Error('history rescanned')},['Before'],'Now'),['Now','Before','Tenth']);
  assert.deepEqual(await cast('empty',['nothing']),[]);
  assert.deepEqual(await cast('empty',['Late']),[]);
});

test('Lite prioritizes the user and recent cast in both paths without sending excluded chat text', async()=>{
  const before=a.getConfig();
  try {
    db.modules=[{id:a.INRAY_DISPLAY_MODULE_ID,lorebook:[]}];
    a.setConfig({...before,card:{...before.card,lite_mode:true,stream_roster_all:false,asset_nai_tags:'off',include_max:0,userchat:false}});
    const roster=['Other','Older','Recent','Now','Bomin','Speaker'].map(name=>({name,hair_color:'red hair',
      ...(name==='Bomin'?{aliases:['보민이']}:{}),...(name==='Speaker'?{aliases:['주인공']}:{} )}));
    await a.upsertCharacters('__global__',roster);
    const names=text=>text.split('\n').filter(line=>roster.some(c=>line.startsWith(c.name+'|'))).map(line=>line.split('|')[0]);
    const user='secret-message 보민이', recent=['rEcEnt','older'];
    const inline=await a.inlineTagState({sessionId:'__global__',characterId:'c',chatId:'separate',user,recent,story:['주인공']});
    assert.deepEqual(names(inline),['Bomin','Recent','Older','Speaker']);
    const chat={id:'test',message:[{role:'char',data:'주인공'},{role:'char',data:'older'},{role:'char',data:'rEcEnt'},
      {role:'user',data:user},{role:'char',data:'NOW'},{role:'user',data:'Other'}]};
    const post=await a.holdBot(a.botFrom({chaId:'c',chats:[chat]},0),async()=>(await a.buildTaggerMessages({
      session_id:'__global__',character_id:'c',chat_id:'test',message_index:4,assistant_text:'NOW'})).map(m=>m.content).join('\n'));
    assert.deepEqual(names(post),['Now','Bomin','Recent','Older','Speaker']);
    assert.doesNotMatch(post,/secret-message/);
  }finally{delete db.modules;a.setConfig(before)}
});
test('Lite models a numeric placement only after the reply and keeps hair guidance independent of memory',async()=>{
  const card={...a.getConfig().card,lite_mode:true,lite_state_memory:false};
  const opts={imageMin:2,imageMax:4};
  const post=await a.taggerRules(card,opts),inline=await a.taggerRules(card,{...opts,inline:true});
  for(const rules of [post,inline]) {
    assert.match(rules,/hair color and hairstyle consistent/);
    assert.match(rules,/Split names into surname and given_name with Korean and English variants\./);
  }
  assert.match(post,/Shot: \{"line":12,"main"/);
  assert.match(inline,/Shot: \{"main"/);
  assert.doesNotMatch(inline,/"line":/);
  const format=await a.getPrompt('lite_format');
  try{
    await a.setPrompt('lite_format',format+' Custom example');
    assert.ok((await a.taggerRules(card,opts)).includes(format+' Custom example'));
  }finally{await a.setPrompt('lite_format',format)}
});
test('Lite writes only enabled fields, separates memory and captions, and honors the cast switch',async()=>{
  const before=a.getConfig();
  try{
    for(const on of [true,false]){
      const card={...before.card,lite_mode:true,comic_gen:'on',comic_gen_ratio:100,pov_mode:true,pov_ratio:80,
        nai_use_coords:on,stream_inline_cast_first:on,stream_tag_bracket:'square',no_humans_when_no_char:on,
        image_min:3,image_max:3,natural_base:'detailed',asset_nai_tags:'off'};
      a.setConfig({...before,card});
      const inline=await a.inlineTagRules();
      const post=(await a.buildTaggerMessages({assistant_text:'Mira waves.'}))[0].content;
      assert.equal(inline.includes('[[inxc]]'),on);
      assert.equal(inline.includes('[[/inxc]]'),on);
      assert.doesNotMatch(post,/inxc/);
      for(const rules of [inline,post]){
        assert.doesNotMatch(rules,/3–3/);
        assert.match(rules,/location/);
        assert.match(rules,/2koma.*3koma/);
        assert.match(rules,/same person/i);
        assert.match(rules,/2–3 sentences/);
        assert.match(rules,/wear_state":"/);
        assert.equal(rules.includes('no humans'),on);
        assert.equal(rules.includes('"center_x"'),on);
        assert.equal(rules.includes('"center_y"'),on);
        if(!on)assert.doesNotMatch(rules,/coordinates|0–1 from top left/i);
      }
      const [shot]=a.flattenShots(a.inlineShotTagged(JSON.stringify({main:'pov, hands, reading a book',
        characters:[{name:'June',state:['+ponytail']}]}),1),'Reading.');
      const plan=await a.buildGenerationForShot({shot,roster:[]});
      assert.equal(plan.captions.length,0);
      assert.doesNotMatch(plan.main,/no humans/);
    }
  }finally{a.setConfig(before)}
});
test('Lite POV keeps visible viewer traits in the final slot, with hands placed by contact',async()=>{
  const key='lite_pov_author_note', saved=await a.getPrompt(key);
  const stock=JSON.parse(readFileSync('src/config/prompt-fallbacks.json','utf8')).lite_pov_author_note;
  const opts={imageMin:1,imageMax:2};
  const card={...a.getConfig().card,lite_mode:true,pov_mode:true,pov_ratio:40};
  try {
    await a.setPrompt(key,'');
    await a.idbPut('meta',{key:'prompt:__applied__:'+key,text:'0'});
    await a.seedPrompts();
    assert.equal((await a.getPrompt(key)).trim(),stock);
    for(const inline of [false,true])for(const comic_gen of ['off','on']){
      const rules=await a.taggerRules({...card,comic_gen,comic_gen_ratio:50},{...opts,inline});
      assert.match(rules,/separate last character slot/i);
      assert.match(rules,/hands.*contact/i);
      assert.match(rules,/panel/i);
      assert.doesNotMatch(rules,/Use pov in main|In main use pov \+ visible viewer parts|0\.85/i);
      assert.match(rules,/never main or person counts/i);
      assert.equal(rules.split(stock).length,2);
    }
    const off=await a.taggerRules({...card,pov_ratio:0},opts);
    assert.doesNotMatch(off,/viewer|POV 40%/);
    await a.setPrompt(key,'My test POV');
    await a.seedPrompts();
    const custom=await a.taggerRules(card,opts);
    assert.match(custom,/My test POV/);
    assert.doesNotMatch(custom,/In main use pov \+ visible viewer parts/);
    await a.setPrompt(key,'');
    await a.seedPrompts();
    assert.equal(await a.getPrompt(key),'','intentionally cleared notes stay empty');
  } finally {await a.setPrompt(key,saved)}
});
test('Lite comic direction upgrades the empty default, respects saved choices and follows the comic switch',async()=>{
  const key='lite_comic_author_note', saved=await a.getPrompt(key);
  const card={...a.getConfig().card,lite_mode:true,comic_gen:'on',comic_gen_ratio:50};
  const oldEmpty=async()=>{
    await a.setPrompt(key,'');
    await a.idbPut('meta',{key:'prompt:__applied__:'+key,text:'0'});
    await a.seedPrompts();
  };
  try {
    await oldEmpty();
    const stock=await a.getPrompt(key);
    assert.match(stock,/Think like a manga artist/);
    const {comic}=await a.listAuthorNotePresets(true);
    assert.ok(comic.items.some(row=>row.builtin && row.text===stock && row.id===comic.selected));
    for(const inline of [true,false]){
      const opts={inline,imageMin:1,imageMax:2};
      assert.equal((await a.taggerRules(card,opts)).split(stock).length,2);
      assert.ok(!(await a.taggerRules({...card,comic_gen_ratio:0},opts)).includes(stock));
    }
    await a.setPrompt(key,'custom panels');
    await a.seedPrompts();
    assert.equal(await a.getPrompt(key),'custom panels');
    await a.saveAuthorNotePresets({note:'comic',custom:'',selected:'custom'},true);
    await oldEmpty();
    assert.equal(await a.getPrompt(key),'','an explicit blank is not the old default');
  } finally {
    storage.delete('onx_author_note_presets_lite_comic');
    await a.setPrompt(key,saved);
    await a.seedPrompts();
  }
});
test('Lite updates the former comic default without replacing edits',async()=>{
  const saved=await a.getPrompt('lite_comic');
  const old='Use kind="comic". Panel layout and each panel scene in main. Share slots across panels, one per appearance. Separate by coordinates.';
  try{
    await a.setPrompt('lite_comic',old);
    await a.seedPrompts();
    assert.match(await a.getPrompt('lite_comic'),/2koma.*3koma/);
    await a.setPrompt('lite_comic',old+' Custom.');
    await a.seedPrompts();
    assert.equal(await a.getPrompt('lite_comic'),old+' Custom.');
  }finally{await a.setPrompt('lite_comic',saved)}
});
test('Lite quality examples share rules 1–11; only the cutaway adds rule 12',async()=>{
  const {items}=await a.listAuthorNotePresets(true);
  const plain=items.find(row=>row.id==='example-lite-quality').text;
  const cutaway=items.find(row=>row.id==='example-lite-cutaway').text;
  assert.deepEqual([...plain.matchAll(/^(\d+) /gm)].map(m=>Number(m[1])),Array.from({length:11},(_,i)=>i+1));
  assert.match(plain,/NAI tries to draw every tag/);
  assert.match(plain,/11 Heart eyes: "heart-shaped pupils"/);
  assert.ok(cutaway.startsWith(plain+'\n12 Junction/cross-section:'));
  assert.equal((cutaway.match(/^12 /gm)||[]).length,1);
  const previous="Frame one clear focal point with light and depth. Vary distance and angle between shots; preserve screen direction. Pair actions with reactions and aim each gaze at its target.";
  const saved=await a.getPrompt('lite_author_note');
  try {
    for(const [selected,old,expected] of [
      ['example-lite-quality',previous,plain],
      ['example-lite-cutaway',previous+" When an internal detail matters, use a separate cutaway inset. Describe the visible layers and placement in main.",cutaway],
      ['example-lite-cutaway',previous+`
Junction/Cross-section: When appropriate, complement the scene with a small inset or integrated cutaway. Adapt size and placement naturally.
Junction: close-up, clear contact, preferably side or slight low angle, simple/blurred background.
Internal: anatomically accurate cutaway with naturally distributed details.
Oral: mouth/throat cutaway when appropriate.
Preserve main composition and focus.`,cutaway],
    ]){
      await a.setPrompt('lite_author_note',old);
      await a.saveAuthorNotePresets({selected},true);
      await a.refreshPickedExampleNote();
      assert.equal(await a.getPrompt('lite_author_note'),expected);
    }
  }finally{
    await a.saveAuthorNotePresets({selected:'custom',custom:saved},true);
    await a.setPrompt('lite_author_note',saved);
  }
});
test('Only an unchanged picked Lite quality note follows the new example',async()=>{
  const old='Choose a clear focal point. Compose main with camera angle, depth and light. Keep each subject’s visible identity, outfit and pose consistent in their tags. Match clothing to scene changes. Give interacting subjects complementary actions and clear eyelines.';
  const saved=await a.getPrompt('lite_author_note');
  try {
    await a.setPrompt('lite_author_note',old);
    await a.saveAuthorNotePresets({selected:'custom',custom:old},true);
    await a.refreshPickedExampleNote();
    assert.equal(await a.getPrompt('lite_author_note'),old);
    await a.saveAuthorNotePresets({selected:'example-lite-quality'},true);
    await a.refreshPickedExampleNote();
    assert.match(await a.getPrompt('lite_author_note'),/1 Goal: striking composition, depth and mood/);
    await a.setPrompt('lite_author_note',old+' Edited.');
    await a.refreshPickedExampleNote();
    assert.equal(await a.getPrompt('lite_author_note'),old+' Edited.');
  } finally {
    await a.saveAuthorNotePresets({selected:'custom',custom:saved},true);
    await a.setPrompt('lite_author_note',saved);
  }
});
test('Lite inline comic keeps separate appearances, direct tags and disabled prompt lanes',async()=>{
  const cfg=a.getConfig();
  const card={...cfg.card,power:true,lite_mode:true,comic_gen:'off',pov_mode:false,character_max:6,costume:true};
  a.setConfig({...cfg,card});
  const rules=await a.taggerRules(card,{imageMin:1,imageMax:3,inline:true});
  assert.doesNotMatch(rules,/comic|pov|frame/i);
  // Clothing persists across replies even with comic and POV instructions switched off.
  assert.match(rules,/wear_state=clothed/);
  const all=await a.taggerRules({...card,comic_gen:'on',comic_gen_ratio:50,pov_mode:true,pov_ratio:25},{imageMin:1,imageMax:3});
  assert.match(all,/Comic 50%/);assert.match(all,/POV 25%/);
  const roster=[{name:'봄',hair_color:'silver hair',attire:'red jacket',age:28}];
  assert.match(a.liteRoster(roster,card),/silver hair/);
  const chars=[{name:'봄',tags:'hat, smiling',center_x:.2,center_y:.2},{name:'봄',tags:'reading book',center_x:.8,center_y:.8}];
  const [shot]=a.flattenShots(a.inlineShotTagged(JSON.stringify({kind:'comic',main:'train station',characters:chars}),1),'기차가 왔다.');
  assert.equal(a.isComicShot(shot),false);
  const plan=await a.buildGenerationForShot({shot,roster});
  assert.match(plan.main,/train station/);
  assert.deepEqual(Array.from(plan.captions,c=>c.prompt),chars.map(c=>c.tags));
});
test('Lite asks for state changes in both paths and respects wardrobe switches',async()=>{
  const before=a.getConfig();
  try{
    for(const enabled of [true,false]){
      const card={...before.card,lite_mode:true,costume:enabled,underwear_enabled:enabled};
      a.setConfig({...before,card});
      const post=await a.buildTaggerMessages({assistant_text:'Mira walks home.'});
      for(const rules of [await a.inlineTagRules(),post.map(m=>m.content).join('\n')]){
        assert.match(rules,/wear_state/);
        assert.match(rules,/clothed/);
        assert.equal(rules.includes('new_costumes'),enabled);
        assert.equal(rules.includes('underwear='),enabled);
        assert.equal(rules.includes('top_half,bottom'),enabled);
        for(const tag of ['bra visible through clothes','panties visible through clothes']){
          assert.equal(rules.includes(tag),enabled,tag);
        }
      }
    }
  }finally{a.setConfig(before)}
});
test('Lite follows the same spoken cue settings as Full',async()=>{
  const before=a.getConfig(),data=await a.loadEmotionData(),settings=data.settings;
  try {
    for(const enabled of [true,false]){
      data.settings={...settings,costumes:enabled,nude:enabled};
      for(const lite_mode of [true,false]){
        a.setConfig({...before,card:{...before.card,lite_mode,costume:true}});
        const rules=await a.inlineTagRules();
        for(const cue of [a.COSTUME_CUE_RULE,a.NUDE_CUE_RULE])assert.equal(rules.includes(cue),enabled);
      }
    }
  }finally{data.settings=settings;a.setConfig(before)}
});
test('only power suspends playback and modules, including when recovering old Lite settings',async t=>{
  const cfg=a.getConfig();
  a.setConfig({...cfg,card:{...cfg.card,power:true,lite_mode:true}});
  const display='inlay-inray-display';
  storage.set('omni.power.suspended.v1',['omni-place','inlay.inray_display']);
  db.enabledModules=db.enabledModules.filter(id=>id!=='omni-place');
  const stops=[];
  for(const [obj,key] of [[a.omniTts,'stop'],[a.omniSound.player,'stopAll']])
    t.mock.method(obj,key,()=>{stops.push(key)});
  a.installPower();
  const set=async patch=>{await a.updateSettings({card:patch});await new Promise(r=>setTimeout(r,35));};
  await set({lite_mode:true});
  const active=['other','omni-tts','omni-inline-tags','omni-place','inlay-gallery','omni-bgm'];
  assert.deepEqual([...db.enabledModules].sort(),active.slice().sort());
  await set({lite_mode:false});
  await set({lite_mode:true});
  assert.deepEqual([...db.enabledModules].sort(),active.slice().sort());
  assert.deepEqual(stops,[]);
  await a.writeHostDatabase({enabledModules:[...active,'omni-sfx']});
  assert.ok(db.enabledModules.includes('omni-sfx'));
  const player=t.mock.method(a.omniTts.player,'play',async()=>{});
  await a.loadTtsData();
  t.mock.method(a.omniTts,'init',async()=>{});
  await a.omniTts.playBytes('test',new ArrayBuffer(1));
  assert.equal(player.mock.callCount(),1);
  stops.length=0;
  let hook;
  ctx.risuai.addRisuReplacer=async (name,fn)=>{if(name==='beforeRequest')hook=fn;};
  await a.installInlineTags();
  const prefs={stream_inline_tags:true,stream_inline_autogen:false,auto_gen_on_reply:true,inline_msg_fan:true};
  await set({...prefs,illustration_enabled:false});
  assert.equal(a.inlineTagsOn(),false);
  const messages=[{role:'user',content:'테스트'}];
  assert.equal(await hook(messages,'model'),messages);
  assert.equal(a.messageControlsRules(a.messageControlsOf(a.getConfig().card).enabled,false).length,0);
  await assert.rejects(a.createJob({force:true}),/삽화/);
  assert.equal((await a.generateInlineWait({wait_id:'b1'})).error.code,'illustration_off');
  await a.writeHostDatabase({enabledModules:[...active,'omni-sfx','omni-nexus-helper']});
  assert.deepEqual([...db.enabledModules].sort(),[...active.filter(id=>id!=='omni-inline-tags'),'omni-sfx'].sort());
  assert.deepEqual(stops,[]);
  db.enabledModules.push(display);
  await set({power:false});
  assert.deepEqual(stops.sort(),['stop','stopAll']);
  await a.omniTts.playBytes('off',new ArrayBuffer(1));
  assert.equal(player.mock.callCount(),1);
  assert.equal(await a.omniSound.playSfxWord('test'),false);
  assert.deepEqual([...db.enabledModules],['other',display]);
  assert.ok(!storage.get('omni.power.suspended.v1').includes(display));
  await set({lite_mode:false});
  await set({lite_mode:true});
  await a.writeHostDatabase({enabledModules:['other','user-choice','omni-tts','inlay.inray_display']});
  assert.deepEqual([...db.enabledModules],['other','user-choice','inlay.inray_display']);
  // The user disables Display while Omni is off. Power-on must respect that choice.
  await a.writeHostDatabase({enabledModules:['other','user-choice','omni-tts']});
  assert.deepEqual([...db.enabledModules],['other','user-choice']);
  await set({power:true});
  assert.equal(db.enabledModules.includes('omni-inline-tags'),false);
  assert.ok(db.enabledModules.includes('omni-tts'));
  assert.ok(!db.enabledModules.includes(display));
  await set({illustration_enabled:true});
  assert.equal(a.inlineTagsOn(),true);
  assert.equal(a.messageControlsOf(a.getConfig().card).enabled,true);
  for(const [key,value] of Object.entries(prefs))assert.equal(a.getConfig().card[key],value);
  assert.deepEqual([...db.enabledModules].sort(),[...active,'omni-sfx','user-choice'].sort());
});
test('Lite keeps home shortcuts and quick toggles available',async()=>{
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try{
    const p=await browser.newPage();
    await p.goto(pathToFileURL('docs/ui-2.0-shell.html').href);
    const controls=lite=>p.evaluate(lite=>{
      V.liteMode=lite;
      const home=document.createElement('div');
      home.innerHTML=homeHtml();
      return [...home.querySelectorAll('[data-go],[data-qtog]')].map(el=>el.dataset.go||el.dataset.qtog);
    },lite);
    const full=await controls(false);
    for(const id of ['sound','viewer','voices','tts','bgm','sfx'])assert.ok(full.includes(id),id);
    assert.deepEqual(await controls(true),full);
    const filters=lite=>p.evaluate(lite=>{
      V.liteMode=lite;
      const rows=Object.values(R).filter(r=>['화면에 보이는 것만','성기 태그는 보일 때만'].includes(r.n));
      return rows.filter(seen).map(r=>V[r.id]);
    },lite);
    const initial=await filters(false);
    assert.equal(initial.length,2);
    assert.deepEqual(await filters(true),[]);
    assert.deepEqual(await filters(false),initial);
    await p.locator('[data-sw="liteMode"]:visible').first().click();
    await p.locator('[data-go="notes"]:visible').first().click();
    for(const kind of ['Comic','Pov']){
      const id='liteNote'+kind;
      await p.locator('select[data-in="'+id+'"]:visible').first().waitFor({timeout:2000});
      const open=await p.evaluate(kind=>modeRow(R['mix'+kind]).link.open,kind);
      assert.equal(open,id+'Edit');
      await p.locator('[data-open="'+open+'"]:visible').first().click({timeout:2000});
      assert.ok(await p.getByText('프리셋으로 저장',{exact:true}).last().isVisible());
      const fields=await p.evaluate(open=>SHEETS[open].sections[0].rows.map(r=>[r.key,r.special||'']),open);
      const key='prm:lite_'+kind.toLowerCase()+'_author_note';
      assert.deepEqual(fields,[[key,'notePreset'],['ui:'+id+'Name',''],[key,'noteText']]);
      await p.keyboard.press('Escape');
    }
  }finally{await browser.close()}
});
test('Lite help compares one scene in both modes without switching mode or power',async()=>{
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try {
    for(const width of [320,1100]){
      const p=await browser.newPage({viewport:{width,height:740}});
      await p.goto(pathToFileURL('docs/ui-2.0-shell.html').href);
      const state=()=>p.evaluate(()=>[!!V.liteMode,!!V.power]);
      const initial=await state();
      await p.locator('[data-open="liteHelp"]').click();
      const panel=p.locator('#sheet.on .lite-guide');
      const comparison=await panel.innerText();
      assert.match(comparison,/blue jeans/);
      assert.match(comparison,/frame\s*upper/);
      assert.equal((comparison.match(/yellow raincoat/g)||[]).length,2);
      await panel.locator('summary').click();
      assert.equal(await panel.locator('li').count(),5);
      assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth));
      await p.locator('#sheet [data-close="sheet"]').click();
      assert.deepEqual(await state(),initial);
      await p.locator('[data-sw="liteMode"]').click();
      assert.deepEqual(await state(),[!initial[0],initial[1]]);
      await p.locator('[data-go="setup"]:visible').first().click();
      const choice=p.locator('[data-set="qsLite"][data-val="true"]');
      await choice.click({timeout:3000});
      assert.ok(!await p.locator('[data-id="qsQuality"]').isVisible());
      await p.locator('[data-id="qsLite"] [data-open="liteHelp"]').click();
      assert.equal(await panel.innerText(),comparison);
      await p.locator('#sheet [data-close="sheet"]').click();
      assert.equal(await choice.getAttribute('aria-pressed'),'true');
      await p.locator('[data-set="qsLite"][data-val="false"]').click();
      assert.ok(await p.locator('[data-id="qsQuality"]').isVisible());
      assert.deepEqual(await state(),[!initial[0],initial[1]]);

      await p.close();
    }
  }finally{await browser.close()}
});
test('real CSS signal ignores prose, catches multiple slots, detaches on completion',async()=>{
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try{
    const p=await browser.newPage();
    await p.setContent('<main class="risu-chat" data-chat-index="4">story</main>');
    await p.addScriptTag({content:`
      let hits=0,reads=0,omniKeywordRun=null;
      const signals=[];
      globalThis.__OMNI_STREAM_TEXT__=text=>signals.push('text:'+text);
      globalThis.__OMNI_STREAM_TICK__=text=>signals.push('tick:'+text);
      const wrap=node=>({node,addClass:c=>node.classList.add(c),setTextContent:t=>node.textContent=t,
        setInnerHTML:h=>node.innerHTML=h,appendChild:n=>node.append(n.node),remove:async()=>node.remove(),
        addEventListener:(type,f)=>{node.addEventListener(type,f);return f},removeEventListener:async(t,f)=>node.removeEventListener(t,f)});
      const t={hostDoc:{createElement:n=>wrap(document.createElement(n)),querySelector:s=>wrap(document.querySelector(s))}};
      const omniRelease=()=>{},omniInlineAutogen=()=>true,omniArmKeywordExpiry=()=>{},omniNewKeywordRun=()=>({inlineMode:true}),
        omniCaptureKeywordTarget=()=>{reads++;return {index:0,id:'m',scope:{chat:{message:[{data:'block'}]}}}},
        __INLAY_STREAM_KW__={inlineShotBlocks:()=>[1]},omniScanInlineRun=()=>hits++,y=console.error;
      globalThis.__INLAY_STREAM_KW__=__INLAY_STREAM_KW__;
      ${readFileSync('tools/vendor-patches/spinner-signal.js','utf8')}
    `});
    await p.evaluate(()=>nxArmSignal(4,{power:true,stream_inline_tags:true,lite_mode:true}));
    await p.evaluate(()=>document.querySelector('main').append('more text'));
    await p.waitForTimeout(120);
    assert.equal(await p.evaluate(()=>reads),0);
    for(const i of [1,2]){
      await p.evaluate(i=>document.querySelector('main').insertAdjacentHTML('beforeend','<div data-inx-slot="'+i+'"></div>'),i);
      await p.waitForFunction(i=>hits===i,i,{timeout:1800});
    }
    assert.deepEqual(await p.evaluate(()=>signals),['text:block','tick:block','text:block','tick:block']);
    await p.evaluate(()=>nxDisarmSignal());
    await p.waitForFunction(()=>!document.querySelector('[class^=nx-slot-signal]'));
  }finally{await browser.close()}
});

test('Lite prompt routing isolates both taggers and respects comic/POV switches', async()=>{
  const before=a.getConfig();
  const card={...before.card,lite_mode:true,comic_gen:'on',comic_gen_ratio:50,pov_mode:true,pov_ratio:50,
    comic_author_note:'FULL_ONLY',pov_author_note:'FULL_ONLY',asset_nai_tags:'off'};
  const request={assistant_text:'A train arrives.'};
  try{
    for(const key of ['tagger','author_note','format','comic']) await a.setPrompt(key,'FULL_ONLY');
    const keys=['lite_tagger','lite_format','lite_comic','lite_author_note','lite_comic_author_note','lite_pov_author_note','global_author_note'];
    for(const key of keys) await a.setPrompt(key,'CHECK_'+key+'!');
    await a.saveAuthorNotePresets({second:{text:'SECOND_LITE'}},true);
    await a.saveAuthorNotePresets({second:{text:'FULL_ONLY'}});
    for(const enabled of [true,false]){
      a.setConfig({...before,card:{...card,comic_gen:enabled?'on':'off',pov_mode:enabled}});
      for(const body of [await a.inlineTagRules(),JSON.stringify(await a.buildTaggerMessages(request))]){
        assert.doesNotMatch(body,/FULL_ONLY/);
        assert.match(body,/SECOND_LITE/);
        for(const key of keys) assert.equal(body.split('CHECK_'+key+'!').length-1,!enabled && /comic|pov/.test(key)?0:1,key);
      }
    }
    a.setConfig({...before,card:{...card,lite_mode:false}});
    const full=await a.inlineTagRules();
    assert.match(full,/FULL_ONLY/);
    assert.doesNotMatch(full,/CHECK_lite_|SECOND_LITE/);
  }finally{a.setConfig(before)}
});

test('Lite upgrades only the old stock tagger and leaves custom prompts intact',async()=>{
  const saved=await a.getPrompt('lite_tagger');
  try{
    const stock=JSON.parse(readFileSync('src/config/prompt-fallbacks.json','utf8')).lite_tagger;
    await a.setPrompt('lite_tagger','NAI draws every tag. Write final English comma tags for visible details only. Repeat registered looks and outfits until changed.\nmain: count, framing, angle, setting, light. Each person: visible features, clothing, action, expression, gaze. Style and negative added separately.');
    await a.seedPrompts();
    assert.equal(await a.getPrompt('lite_tagger'),stock);
    await a.setPrompt('lite_tagger','My own prompt');
    await a.seedPrompts();
    assert.equal(await a.getPrompt('lite_tagger'),'My own prompt');
  }finally{await a.setPrompt('lite_tagger',saved)}
});
