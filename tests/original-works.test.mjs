import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import {readFileSync} from 'node:fs';

const bundle=await build({
  stdin:{contents: `export * from './src/domain/character/works';
export * from './src/domain/tagging/character-note';
export * from './src/domain/tagging/session-note';
export * from './src/storage/works';
export {clearPacks} from './src/storage/work-packs';
export * from './src/storage/work-local';
export {workPhotos} from './src/storage/work-photo-cache';
export * from './src/services/work-import';
export {groupPeople, outfitScore} from './src/domain/character/work-costumes';
export {matchWorkOutfit} from './src/domain/character/work-outfit-match';
export {resolveCostumeWear} from './src/domain/character/costume';
export {composeCharacterCaptionTags} from './src/domain/character/tags';
export * from './src/services/character-note';
export * from './src/domain/character/work-fields';
export * from './src/domain/prompt/lite';
export * from './src/storage/work-names';
export {loadSoundData} from './src/storage/sound-store';
export * from './src/services/work-cast';
export * from './src/services/work-search';
export * from './src/services/characters';
export {requestGate} from './src/providers/work-traffic';
export * from './src/providers/works';`,resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.txt':'text'},
  define:{__PLUGIN_ID__:'"omni-nexus"',__PLUGIN_VERSION__:'"test"'}
});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const kv=new Map(),device=new Map();
const bots=['a','b'].map(chaId=>({chaId,globalLore:[{comment:'keep',content:'old'}],chats:[]}));
globalThis.risuai={
  getLocalPluginStorage:async()=>({getItem:async k=>device.get(k),setItem:async(k,v)=>device.set(k,v),removeItem:async k=>device.delete(k),keys:async()=>[...device.keys()]}),
  pluginStorage:{getItem:async k=>kv.get(k),setItem:async(k,v)=>kv.set(k,v),removeItem:async k=>kv.delete(k)},
  getDatabase:async()=>({characters:structuredClone(bots)}),
  getCharacterFromIndex:async i=>structuredClone(bots[i]),
  setCharacterToIndex:async(i,b)=>{bots[i]=structuredClone(b)},
  nativeFetch:async()=>{throw Error('unexpected request')}
};

test('preview cache respects device limit, site, recency and clearing during a download',async()=>{
  const photos=api.workPhotos;
  const fetchPhoto=async()=>new Blob([new Uint8Array(400000)]);
  const miss=async()=>null;
  assert.equal((await api.loadWorkAccess()).photoCacheMB,50);
  try{
    await api.saveWorkAccess({photoCacheMB:5});
    assert.equal(device.get('omni.works.access.photoCacheMB'),5);
    const first=await photos.read('safe','base',fetchPhoto);
    await photos.read('safe','costume',fetchPhoto);
    assert.equal(await photos.read('dan','base',miss),null);
    assert.equal(await photos.read('safe','base',miss),first);
    await photos.read('safe','other',fetchPhoto);
    await api.saveWorkAccess({photoCacheMB:1});
    assert.equal(photos.count,2);
    assert.equal(await photos.read('safe','costume',miss),null);
    assert.equal(await photos.read('safe','base',miss),first);
    await photos.read('safe','third',fetchPhoto);
    assert.equal(await photos.read('safe','other',miss),null);
    const pending=photos.read('safe','later',fetchPhoto);
    photos.clear();
    await pending;
    assert.equal(photos.usedMB,0);
    assert.equal(photos.count,0);
    assert.equal((await api.loadWorkAccess()).photoCacheMB,1);
    await photos.read('safe','again',fetchPhoto);
    await api.saveWorkAccess({photoCacheMB:0});
    await photos.read('safe','disabled',fetchPhoto);
    assert.equal(photos.count,0);
  }finally{photos.clear();await api.saveWorkAccess({photoCacheMB:50});}
  assert.equal(device.has('omni.works.access.photoCacheMB'),false);
});

test('literal titles, alias match and series hints stay scoped to their notes',async()=>{
  const note={prefix:'before',suffix:'after',original_works:['Blue Archive','blue_archive','no_game_no_life']};
  const stored=api.serializeCharacterNote(note);
  assert.deepEqual(api.parseCharacterNote(stored).original_works,['blue_archive','no_game_no_life']);
  assert.match(api.characterNoteSystemContent(api.parseCharacterNote(stored)),/blue_archive, no_game_no_life/);
  assert.equal(api.serializeCharacterNote({original_works:[]}), '');
  assert.equal(api.sessionAuthorNoteSystemContent({prefix:'',suffix:''}),'');
  assert.match(api.sessionAuthorNoteSystemContent(api.parseSessionAuthorNote(note)),/no_game_no_life/);
  assert.deepEqual(api.terms('foo bar, foo_bar，Bar'),['foo_bar','bar']);
  const series=[['x','가 나|other',1,0,1],['y','',1,1,1]];
  assert.deepEqual(api.filterWorks(series,['가나']),series.slice(0,1));
  assert.deepEqual(api.filterWorks(series,['missing']),[]);
});
test('local categories cover the original outfit without JEV and skip scenery from posts',async()=>{
  const row=['sample','x','','1girl, pink hair, blue eyes','silk, blue skirt, white shirt',1];
  const fields=api.storedLooks(row,false);
  assert.equal(fields.bottoms,'blue skirt');
  assert.match(fields.attire,/white shirt/);
  assert.equal(fields.hair_color,'pink hair');
  assert.equal(fields.gender,'girl');
  const p=['mercedes_(maplestory)','maplestory','','elf','hair ornament, cleavage, collarbone',1];
  const base=api.storedLooks(p,false);
  assert.match(base.upper_body,/collarbone/);
  assert.equal(api.missingFields(base),'의상');
  const tags=['blonde hair','blue eyes','white dress','white cape','pointy ears','tiara','blue sky','closed mouth','tree','zoom layer'];
  const filled=api.fillFromPosts(p,base,[['red skirt','green shirt'],tags,tags,tags],false);
  assert.match(filled.attire,/white dress/);
  assert.match(filled.accessories,/tiara/);
  assert.match(filled.appearance,/pointy ears/);
  assert.equal(filled.eye_color,'blue eyes');
  assert.doesNotMatch(JSON.stringify(filled),/sky|tree|zoom layer|red skirt|green shirt|closed mouth/);
  assert.equal(api.missingFields(filled),'');
  const sample={name:'시로',original:'shiro (no game no life)',hair_color:'white hair',eye_color:'red eyes'};
  assert.match(api.liteRoster([sample],{},'',undefined,true),/omit: hairstyle/);
  assert.doesNotMatch(api.liteRoster([sample],{}),/omit:/);
});
test('post request keeps only General solo results and reads no image for metadata',async()=>{
  const old=risuai.nativeFetch,calls=[];
  const row={rating:'g',tag_string_character:'test',tag_string_general:'blue_eyes',preview_file_url:'https://cdn.donmai.us/180x180/a.jpg'};
  risuai.nativeFetch=async url=>{calls.push(url);return {ok:true,json:async()=>[row,{...row,rating:'s'},{...row,is_deleted:true},{...row,tag_string_character:'test other'}]};};
  try{
    assert.deepEqual(await api.workPosts('test',new AbortController().signal),[{preview:row.preview_file_url,tags:['blue eyes']}]);
    assert.equal(calls.length,1);assert.match(calls[0],/limit=30/);
  }finally{risuai.nativeFetch=old;}
});
test('portrait selection allows matching costume and parent together, ranks solo first, rejects a second person',async()=>{
  const old=risuai.nativeFetch,signal=new AbortController().signal;
  const base='sameko_saba',first=base+'_(1st_costume)',fish=base+'_(fish)';
  const family={base,variants:[first,fish]},url='https://cdn.donmai.us/180x180/';
  const post=(id,who,score,general='solo')=>({rating:'g',score,tag_string_general:general,tag_string_character:who,preview_file_url:url+id+'.jpg'});
  const rows=[
    post(1,base+' other',500),post(2,base+' '+first,100),post(3,base,200,'blue_eyes'),
    post(4,fish+' '+base,90),post(5,base+' '+first,65),post(6,base+' '+first,999,'1girl 1boy'),
    post(7,base+'_(unknown) '+base,900),post(8,base+' '+first+' other',800)
  ];
  try{
    risuai.nativeFetch=async u=>{
      assert.match(new URL(u).searchParams.get('tags'),/rating:g order:score/);
      return {ok:true,json:async()=>rows};
    };
    const portraits=await api.workPosts(base,signal,family);
    assert.deepEqual(portraits.map(p=>p.preview),[2,4,5,3].map(id=>url+id+'.jpg'));
    assert.deepEqual(portraits.filter(p=>!p.previewOnly).map(p=>p.preview),[url+'3.jpg']);
    const outfits=await api.workPosts(first,signal,family);
    assert.deepEqual(outfits.map(p=>p.preview),[url+'2.jpg',url+'5.jpg']);
    assert(outfits.every(p=>!p.previewOnly));
    const calls=[];
    risuai.nativeFetch=async u=>{
      calls.push(u);
      return calls.length===1?new Response('',{status:404}):new Response(new Uint8Array([255,216,255,217]));
    };
    assert.equal((await api.workPortrait(portraits,signal)).type,'image/jpeg');
    assert.deepEqual(calls,[url+'2.jpg',url+'4.jpg']);
    risuai.nativeFetch=async u=>{calls.push(u);return new Response('',{status:403});};
    await assert.rejects(api.workPortrait(portraits,signal),/403/);
    assert.equal(calls.length,3);
    assert.equal(await api.workPortrait([],signal),null);
  }finally{risuai.nativeFetch=old;}
});
test('portrait fallback accepts the exact tag with other characters without exporting their appearance', async()=>{
  const old=risuai.nativeFetch, signal=new AbortController().signal;
  const tag='mint_fantome_(otaku)',base='https://cdn.donmai.us/180x180/';
  const row=(id,who,extra={})=>({rating:'g',tag_string_character:who,tag_string_general:'2girls red_hair',preview_file_url:base+id+'.jpg',...extra});
  const rows=[row(1,'mint_fantome'),row(2,tag,{rating:'s'}),row(3,tag,{is_deleted:true}),
    row(4,tag,{is_banned:true}),row(5,tag+' other'),row(6,'mint_fantome '+tag,{tag_string_general:'solo blue_hair'})];
  try{
    risuai.nativeFetch=async()=>({ok:true,json:async()=>rows});
    assert.deepEqual(await api.workPosts(tag,signal),[]);
    const preview=await api.workPosts(tag,signal,undefined,true);
    assert.deepEqual(preview.map(p=>p.preview),[base+'6.jpg',base+'5.jpg']);
    assert.ok(preview.every(p=>p.previewOnly&&!p.tags.length));
    rows.push(row(7,tag,{tag_string_general:'solo green_hair'}));
    const mixed=await api.workPosts(tag,signal,undefined,true);
    assert.equal(mixed[0].preview,base+'7.jpg');
    assert.deepEqual(mixed.filter(p=>!p.previewOnly).map(p=>p.tags),[['solo','green hair']]);
  }finally{risuai.nativeFetch=old;}
});
test('portrait framing beats score and one character can have both base and costume tags',async()=>{
  const old=risuai.nativeFetch,signal=new AbortController().signal,calls=[];
  const base='https://cdn.donmai.us/180x180/';
  const post=(id,score,who,general)=>({rating:'g',score,tag_string_character:who,tag_string_general:general,preview_file_url:base+id+'.jpg'});
  const rows=[
    post(1,999,'rin alice marisa reimu','solo cowboy_shot'),post(2,100,'rin','solo'),
    post(3,20,'rin','solo upper_body'),post(4,1,'rin','solo cowboy_shot'),
    post(5,4,'rin rin_(idol)','solo cowboy_shot'),post(6,999,'rin','blue_eyes'),
    post(7,2,'rin alice','2girls')
  ];
  try{
    risuai.nativeFetch=async u=>{calls.push(new URL(u).searchParams.get('tags'));return {ok:true,json:async()=>rows};};
    const photos=await api.workPosts('rin',signal,{base:'rin',variants:['rin_(idol)']},true);
    assert.deepEqual(photos.map(p=>p.preview),[5,4,3,2,6,7,1].map(id=>base+id+'.jpg'));
    assert.ok(photos[0].previewOnly);
    assert.deepEqual(calls,['rin rating:g solo']);
    calls.length=0;
    risuai.nativeFetch=async u=>{
      calls.push(new URL(u).searchParams.get('tags'));
      return {ok:true,json:async()=>calls.length===1?[rows[0]]:[rows[0],rows[6],rows[5]]};
    };
    const fallback=await api.workPosts('rin',signal,undefined,true);
    assert.deepEqual(calls,['rin rating:g solo','rin rating:g']);
    assert.deepEqual(fallback.map(p=>p.preview),[6,7,1].map(id=>base+id+'.jpg'));
    assert.ok(fallback.slice(1).every(p=>p.previewOnly&&!p.tags.length));
  }finally{risuai.nativeFetch=old;}
});
test('post API credentials stay on device and go only to the selected provider',async()=>{
  const old=risuai.nativeFetch,calls=[],signal=new AbortController().signal;
  const fake={rating:'general',tags:'test solo blue_eyes',preview_url:'https://img3.gelbooru.com/thumbnails/aa/test.jpg'};
  risuai.nativeFetch=async(url,opts)=>{
    calls.push([new URL(url),opts.headers]);
    return {ok:true,json:async()=>url.includes('gelbooru.com')?{post:[fake,{...fake,rating:'explicit'},{...fake,tags:'other solo'}]}:[]};
  };
  try{
    await api.saveWorkAccess({site:'dan',danLogin:'tester',danKey:'dan-key',gelId:'123',gelKey:'gel-key'});
    await api.workPosts('test',signal);
    assert.equal(calls[0][0].host,'danbooru.donmai.us');
    assert.equal(calls[0][1].Authorization,'Basic '+Buffer.from('tester:dan-key').toString('base64'));
    assert(!calls[0][0].href.includes('dan-key'));
    await api.saveWorkAccess({site:'gel'});
    assert.deepEqual(await api.workPosts('test',signal),[{preview:fake.preview_url,tags:['test','solo','blue eyes']}]);
    const [gel,headers]=calls[1];
    assert.match(gel.searchParams.get('tags'),/solo sort:score/);
    assert.equal(gel.host,'gelbooru.com');assert.equal(gel.searchParams.get('api_key'),'gel-key');
    assert.equal(gel.searchParams.get('user_id'),'123');assert(!headers?.Authorization);
    await api.saveWorkAccess({site:'safe'});
    await api.workPosts('test',signal);
    assert.equal(calls[2][0].host,'safebooru.donmai.us');
    assert(!calls[2][1]?.Authorization);assert(!calls[2][0].searchParams.has('api_key'));
    assert(![...kv.keys()].some(k=>k.startsWith('omni.works.access.')));
    await api.saveWorkAccess({site:'gel',gelKey:''});
    await assert.rejects(()=>api.workPosts('test',signal),/Gelbooru/);
    assert.equal(calls.length,3);
    await api.saveWorkAccess({site:'gel',gelKey:'gel-key'});
    const queries=[];
    risuai.nativeFetch=async url=>{
      const query=new URL(url).searchParams.get('tags');queries.push(query);
      return {ok:true,json:async()=>({post:query.endsWith(' solo')?[]:[{...fake,tags:'test other 2girls blue_eyes'}]})};
    };
    const preview=await api.workPosts('test',signal,undefined,true);
    assert.deepEqual(queries,['test rating:general solo','test rating:general']);
    assert.deepEqual(preview,[{preview:fake.preview_url,previewOnly:true,tags:[]}]);
    const pick=(id,tags,score)=>({...fake,tags,score,preview_url:fake.preview_url.replace('test.jpg',id+'.jpg')});
    risuai.nativeFetch=async()=>({ok:true,json:async()=>({post:[
      pick(1,'test solo alice marisa cowboy_shot',999),pick(2,'test solo upper_body',50),
      pick(3,'test solo cowboy_shot',1),pick(4,'test solo cowboy_shot',3)
    ]})});
    const gelPicks=await api.workPosts('test',signal,undefined,true,new Set(['test','alice','marisa']));
    assert.deepEqual(gelPicks.map(p=>p.preview.split('/').pop()),['4.jpg','3.jpg','2.jpg','1.jpg']);
  }finally{risuai.nativeFetch=old;await api.saveWorkAccess({site:'safe',danKey:'',danLogin:'',gelKey:'',gelId:''});}
});
test('post pacing overlaps slow responses, slows down long sessions and shares Retry-After',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const gate=api.requestGate(200),signal=new AbortController().signal;
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const times=[];
  const slow=Promise.withResolvers();
  const jobs=Array.from({length:11},()=>gate(signal,async()=>{
    times.push(Date.now());
    return times.length===1?slow.promise:{status:200};
  }));
  await flush();
  for(let i=1;i<10;i++){t.mock.timers.tick(200);await flush();}
  assert.equal(times.length,10);
  t.mock.timers.tick(999);await flush();assert.equal(times.length,10);
  t.mock.timers.tick(1);await flush();assert.equal(times[10],12800);
  slow.resolve({status:200});await Promise.all(jobs);
  const retry=api.requestGate(200);
  let calls=0;
  const fetch=async()=>++calls===1?new Response(null,{status:429,headers:{'Retry-After':'2'}}):{status:200};
  const pending=retry(signal,fetch);
  await flush();
  const cancel=new AbortController();
  const cancelled=retry(cancel.signal,fetch);
  cancel.abort();
  t.mock.timers.tick(1999);await flush();assert.equal(calls,1);
  t.mock.timers.tick(1);
  await assert.rejects(cancelled,{name:'AbortError'});
  assert.equal((await pending).status,200);
  assert.equal(calls,2);
});
test('manual import does not overwrite a saved person or a different bot',async()=>{
  const row=['sample_(series)','series','테스트인물','1girl, pink hair','white shirt, blue skirt',2];
  const opts={pictures:new Map(),signal:new AbortController().signal,fill:false,progress(){}};
  const before=structuredClone(bots[1]);
  assert.match(await api.importWorks('a',[row,[...row.slice(0,4),'red dress',3]],opts),/^1명 추가 · 중복 1명/);
  const saved=await api.listCharacters('a');
  assert.equal(saved.length,1);
  assert.equal(saved[0].original,'sample (series)');
  assert.equal(saved[0].bottoms,'blue skirt');
  assert.match(await api.importWorks('a',[[...row.slice(0,4),'red dress',3]],opts),/^0명 추가/);
  assert.deepEqual(await api.listCharacters('a'),saved);
  assert.deepEqual(bots[1],before);
  assert.equal(bots[0].globalLore[0].content,'old');
});
test('reverse only two name parts and keep series and costume qualifiers in place',()=>{
  const p=['sameko_saba','indie','','','',1];
  for(const q of ['saba sameko','Saba_Sameko'])assert.equal(api.matchScore(p,q),4);
  assert.equal(api.matchScore(p,'sabasameko'),0);
  assert.equal(api.matchScore(p,'saba sameko third'),0);
  const full=['sameko_saba_(1st_costume)_(indie)',...p.slice(1)];
  assert.equal(api.matchScore(full,'saba sameko (1st costume) (indie)'),4);
  assert.equal(api.matchScore(full,'saba sameko (1st costume) (other)'),0);
});
test('auto outfit requires an unambiguous label or strong clothing evidence',()=>{
  const p=(name,tags='')=>['sameko_saba_('+name+')','indie','','',tags,1];
  const first=p('1st_costume'),halloween=p('halloween'),idol=p('idol','white shirt, blue skirt, red bow');
  for(const name of ['1st_costume','1st costume','첫 번째 의상'])assert.equal(api.matchWorkOutfit({name},[first,halloween],false),first);
  assert.equal(api.matchWorkOutfit({name:'할로윈 의상'},[halloween],false),halloween);
  const row={name:'stage',attire:'white shirt, red bow',bottoms:'blue skirt'};
  assert.equal(api.matchWorkOutfit(row,[idol,halloween],false),idol);
  assert.equal(api.matchWorkOutfit(row,[idol,p('other',idol[4])],false),undefined);
  assert.equal(api.matchWorkOutfit({...row,name:'default'},[idol],false),undefined);
  assert.equal(api.matchWorkOutfit({name:'office',attire:'white shirt'},[idol],false),undefined);
});
test('wardrobes require an exact parent in the same series, including series suffixes',()=>{
  const p=(tag,work='a')=>[tag,work,'린','','',1];
  const rows=[p('rin'),p('rin_(goth)'),p('rin_(a)'),p('rin_(idol)_(a)'),p('rin_(blue)','b'),p('rin_(unknown)','')];
  const groups=api.groupPeople(rows);
  assert.equal(groups.size,4);
  assert.deepEqual(groups.get('rin').variants,[rows[1]]);
  assert.deepEqual(groups.get('rin_(a)').variants,[rows[3]]);
  assert.equal(api.outfitScore(rows[1],'rin_goth'),5);
});
test('one character keeps variant tags through storage, Lite, caption generation and repeated imports',async()=>{
  const p=(suffix,hair,clothes)=>['nimi_nightmare'+suffix,'indie_virtual_youtuber','NimiNightmare','1girl, '+hair,clothes,3];
  const base=p('','pink hair','blue skirt'),goth=p('_(goth)','pink hair','black dress'),idol=p('_(idol)','white hair','red dress');
  const opts={pictures:new Map(),signal:new AbortController().signal,fill:false,progress(){}};
  await api.importWorks('a',[goth,base],opts);
  const find=async()=> (await api.listCharacters('a')).filter(r=>r.original==='nimi nightmare');
  const [c]=await find();
  assert.deepEqual(c.costumes.map(row=>row.name),['default','goth']);
  assert.equal(c.costumes[1].work_tag,goth[0]);
  assert.equal(c.costumes[1].hair_color,'[base]');
  assert.match(api.composeCharacterCaptionTags(c,{costume:'goth'},{}),/nimi nightmare \(goth\)/);
  assert.match(api.liteRoster([c],{costume:true}),/nimi nightmare \(goth\)/);
  await api.upsertCharacter('a',{id:c.id,name:c.name,active_costume:1});
  const targets=await api.reviewTargets('a',[base,idol,goth]);
  assert.deepEqual(targets,[idol]);
  const {fields}=await api.importFields(idol,opts);
  fields.attire='red dress, gold ribbon';
  assert.equal((await find())[0].costumes.length,2,'확인창에서 수정하는 동안 저장하지 않음');
  const saved=new Set();
  await api.importWorks('a',[base,idol,goth],{...opts,saved,reviewed:new Map([[idol[0],fields]])});
  assert.deepEqual([...saved],[base[0]]);
  const updated=await find();
  assert.equal(updated.length,1);
  assert.equal(updated[0].active_costume,1);
  assert.equal(updated[0].costumes[2].hair_color,'white hair');
  assert.match(updated[0].costumes[2].attire,/red dress/);
  assert.match(updated[0].costumes[2].attire,/gold ribbon/);
  await api.importWorks('a',[base,idol],opts);
  assert.deepEqual(await find(),updated);
});
test('invalid pack cannot enable registration',async()=>{
  await assert.rejects(api.installWorks(new Blob(['wrong']),()=>{}),/omnidb/);
  assert.equal(await api.worksReady(),false);
});
if(process.env.OMNI_WORKS_FILE)test('real data pack, exact match, cast registration, storage purge',async()=>{
  const file=readFileSync(process.env.OMNI_WORKS_FILE);
  const corrupt=Buffer.from(file);corrupt[500]^=1;
  await assert.rejects(api.installWorks(new Blob([corrupt]),()=>{}));
  assert.equal(await api.worksReady(),false);
  await api.installWorks(new Blob([file]),()=>{});
  const signal=new AbortController().signal;
  const {rows}=await api.searchWorks('노게임 노라이프, 블루 아카이브',signal);
  assert.deepEqual(rows.map(r=>r[0]),['no_game_no_life','blue_archive']);
  const [person]=await api.searchPeople(['no_game_no_life'],'shiro',signal,()=>{});
  assert.equal(person[0],'shiro_(no_game_no_life)');
  const disabled={name:'시로',original:'shiro (no game no life)'};
  await api.enrichNewCast([disabled],'','',false);
  assert.equal(disabled.hair_color,undefined);
  await api.setAutoWorks(true);
  await api.enrichNewCast([disabled],'','b',false);
  assert.equal(disabled.hair_color,undefined,'no chips means no auto match');
  await api.saveCharacterAuthorNote({character_id:'b',original_works:['no_game_no_life','maplestory','vocaloid']});
  assert.equal((await api.originalPerson('mercedes_(epic_seven)','메르세데스',['maplestory']))[0],'mercedes_(maplestory)');
  const mercedes={name:'메르세데스',original:'',hair_color:'red hair',eye_color:'red eyes',hair_style:'ponytail',shoes:'boots'};
  await api.enrichNewCast([mercedes],'','b',false);
  assert.equal(mercedes.original,'mercedes (maplestory)');
  assert.equal(mercedes.hair_color,'blonde hair');
  assert.equal(mercedes.eye_color,'blue eyes');
  assert.equal(mercedes.shoes,'boots');
  const blank={name:'mrs. ming ming',original:'mrs._ming_ming_(maplestory)',hair_color:'red hair',hair_style:'short hair',eye_color:'blue eyes'};
  await api.enrichNewCast([blank],'','b',false);
  assert.deepEqual([blank.hair_color,blank.hair_style,blank.eye_color],['','','']);
  const prev=risuai.nativeFetch;
  try{
    risuai.nativeFetch=async()=>({ok:true,json:async()=>[{rating:'g',tag_string_character:'mrs._ming_ming_(maplestory)',tag_string_general:'blonde_hair blue_eyes white_shirt'}]});
    await api.setAutoPosts(true);
    const online={...blank,costumes:[{attire:'raincoat'}]};
    await api.enrichNewCast([online],'','b',false);
    assert.equal(online.hair_color,'blonde hair');
    assert.equal(online.costumes[0].eye_color,'blue eyes');
    assert.equal(online.costumes[0].attire,'raincoat');
  }finally{risuai.nativeFetch=prev;await api.setAutoPosts(false);}
  const cast=await api.mergeRosterFromTagged({sessionId:'b',characterId:'b',shotChars:[],tagged:{new_characters:[disabled],scenes:[]}});
  const made=cast.find(c=>c.name==='시로');
  assert.match(made.hair_color,/blue hair/);
  assert.match(made.attire,/serafuku/);
  const dressed={name:'미쿠',original:'hatsune miku',attire:'raincoat'};
  await api.enrichNewCast([dressed],'','b',false);
  assert.equal(dressed.attire,'raincoat');
  assert.match(dressed.hair_color,/aqua/);
  if(process.env.OMNI_NAMES_FILE){
    const bin=readFileSync(process.env.OMNI_NAMES_FILE);
    await api.installNames(new Blob([bin]),()=>{});
    const [work]=api.filterWorks(await api.workIndex(),['maplestory']);
    const data=await api.nameIds(work[3]),people=await api.workPeople(work[3]);
    const id=data.getUint32(people.findIndex(p=>p[0]==='mercedes_(maplestory)')*4,true);
    let visits=0;
    let vector;
    await api.visitNames([id],signal,(n,b,i)=>{visits++;assert.equal(n,id);vector=Array.from(b.subarray(i,i+256));assert(vector.some(x=>x));});
    assert.equal(visits,1);
    const old=risuai.nativeFetch,settings=(await api.loadSoundData()).settings;
    const oldEmbed=settings.embed;
    settings.embed={provider:'voyage',key:'test',model:'voyage-4-lite'};
    const calls=[];
    risuai.nativeFetch=async(url,opts)=>{
      const body=JSON.parse(opts.body);calls.push(body.input);
      return {ok:true,json:async()=>({data:[{index:0,embedding:body.input[0]==='unrelated'?vector.map(n=>-n):vector}]})};
    };
    try{
      const item=await api.originalPerson('','메르세데스',['maplestory']);
      assert.equal(item[0],'mercedes_(maplestory)');
      assert.equal(await api.originalPerson('mercedes_(maplestory)','unrelated',[]),undefined);
      assert.deepEqual(calls,[]);
      const similar=await api.originalPerson('','비슷한 이름',['maplestory']);
      assert.equal(similar[0],'mercedes_(maplestory)');
      assert.equal(await api.originalPerson('mercedes_(maplestory)','unrelated',['maplestory']),undefined);
      assert.deepEqual(calls,[['비슷한 이름'],['unrelated']]);
    }finally{settings.embed=oldEmbed;risuai.nativeFetch=old;}
  }
  const nameKeys=()=>[...device.keys()].filter(k=>k.startsWith('omni.works.names.1.'));
  const workKeys=()=>[...device.keys()].filter(k=>k.startsWith('omni.works.1.'));
  const before=nameKeys();
  if(process.env.OMNI_NAMES_FILE)assert.ok(before.length>1);
  device.set('omni.works.cache.sentinel','keep');
  await api.removeWorks();
  assert.equal(await api.hasNames(),!!process.env.OMNI_NAMES_FILE);
  assert.deepEqual(nameKeys(),before);
  assert.equal(device.get('omni.works.cache.sentinel'),'keep');
  assert.equal(await api.worksReady(),false);
  assert.deepEqual(workKeys(),[]);
  assert.equal([...kv.keys()].filter(key=>key.includes('omni.works.1.')).length,0);
  if(process.env.OMNI_NAMES_FILE){
    await api.installWorks(new Blob([file]),()=>{});
    const kept=workKeys();
    await api.removeNames();
    assert.equal(await api.hasNames(),false);
    assert.deepEqual(nameKeys(),[]);
    assert.deepEqual(workKeys(),kept);
    assert.equal(await api.worksReady(),true);
    assert.equal((await api.searchPeople(['no_game_no_life'],'shiro',signal,()=>{}))[0][0],'shiro_(no_game_no_life)');
    await api.removeWorks();
  }
  assert.equal(device.get('omni.works.cache.sentinel'),'keep');
  await api.clearPacks();
  assert.equal(device.has('omni.works.cache.sentinel'),false);
  assert.equal((await api.listCharacters('b')).length,1);
});

if(process.env.OMNI_PACKS_DIR)test('device-only remote packs, incomplete download retry, reuse, unscoped search and purge',async()=>{
  const root=process.env.OMNI_PACKS_DIR;
  const old=risuai.nativeFetch,calls=[];
  let corrupt=true;
  risuai.nativeFetch=async url=>{
    const parsed=new URL(url);
    assert.equal(parsed.hostname,'raw.githubusercontent.com');
    assert.match(parsed.pathname,/^\/happydesk213124\/omniworks-db\/[0-9a-f]{40}\/v2\//);
    const name=parsed.pathname.split('/').pop();calls.push(name);
    const bytes=readFileSync(root+'/'+parsed.pathname.split('/v2/')[1]);
    if(corrupt&&name==='index.bin')bytes[0]^=255;
    return new Response(bytes);
  };
  try{
    const signal=new AbortController().signal;
    await assert.rejects(api.workIndex(),/검증/);
    corrupt=false;
    const [a,b]=await Promise.all([api.workIndex(),api.workIndex()]);
    assert.equal(a,b);
    assert.equal(a.length,24825);
    assert.equal(calls.filter(k=>k.startsWith('titles-')).length,13);
    assert(!calls.some(k=>/^(cast|find)/.test(k)));
    const [mercedes]=await api.searchPeople(['maplestory'],'메르세데스',signal,()=>{});
    assert.equal(mercedes[0],'mercedes_(maplestory)');
    assert.equal(calls.filter(k=>k.startsWith('cast-')).length,1);
    const after=calls.length;
    assert.equal((await api.originalPerson('','메르세데스',['maplestory']))[0],mercedes[0]);
    assert.equal(calls.length,after);
    assert.equal([...kv.keys()].filter(k=>k.startsWith('omni.works.cache.')).length,0);
    assert(device.size>=16);
    const loose=await api.searchPeople([],'mercedes_(maplestory)',signal,()=>{});
    assert.equal(loose[0][0],mercedes[0]);
    assert.equal(calls.filter(k=>k.startsWith('cast-')).length,1);
    const costumes=new Map();
    await api.searchPeople(['indie_virtual_youtuber'],'nimi nightmare goth',signal,()=>{},undefined,costumes);
    assert.equal(costumes.get('nimi_nightmare').preview[0],'nimi_nightmare_(goth)');
    assert.equal(costumes.get('nimi_nightmare').variants.length,5);
    const globalGroups=new Map();
    await api.searchPeople([],'nimi nightmare goth',signal,()=>{},undefined,globalGroups);
    assert.equal(globalGroups.get('nimi_nightmare').variants.length,5);
    const indie=['indie_virtual_youtuber'];
    const reversed=new Map();
    await api.searchPeople([],'saba sameko',signal,()=>{},undefined,reversed);
    assert.equal(reversed.get('sameko_saba').variants.length,4);
    assert.equal((await api.originalPerson('','saba sameko',indie))[0],'sameko_saba');
    assert.equal((await api.originalPerson('saba_sameko','사메코 사바',indie))[0],'sameko_saba');
    assert.equal(await api.originalPerson('saba_sameko','사메코 사바',['maplestory']),undefined);
    await api.setAutoWorks(true);
    await api.saveCharacterAuthorNote({character_id:'b',original_works:indie});
    const merge=tagged=>api.mergeRosterFromTagged({sessionId:'b',characterId:'b',shotChars:[],tagged:{scenes:[],...tagged},keepSavedLooks:true});
    const name='Saba Sameko';
    const beforeCostumes=calls.length;
    await merge({new_characters:[{name,original:'saba sameko',appearance:'blue eyes',costumes:[
      {name:'default',attire:'blue coat'},{name:'1st_costume',attire:'wrong shirt'}
    ]}]});
    const add=costumes=>merge({new_costumes:[{name,costumes}]});
    await add([{name:'할로윈',attire:'orange cape'},{name:'office',attire:'grey suit'}]);
    await add([{name:'halloween',attire:'second guess'}]);
    const owner=(await api.listCharacters('b')).find(r=>r.name===name);
    assert.equal(owner.original,'sameko saba');
    assert.equal(owner.costumes.length,4);
    assert.equal(owner.costumes[1].work_tag,'sameko_saba_(1st_costume)');
    assert.match(owner.costumes[1].attire,/white dress/);
    assert.equal(owner.costumes[2].attire,'orange cape');
    assert.equal(owner.costumes[3].work_tag,undefined);
    assert.equal(owner.costumes[3].attire,'grey suit');
    assert.equal(api.resolveCostumeWear(owner,'halloween').original,'sameko saba (halloween)');
    assert.match(api.composeCharacterCaptionTags(owner,{costume:'할로윈'},{}),/sameko saba \(halloween\)/);
    assert.match(api.liteRoster([owner],{costume:true}),/sameko saba \(halloween\)/);
    for (let i=0;i<2;i++) await add([{name:'halloween',attire:'blue dress'}]);
    const updated=(await api.listCharacters('b')).find(r=>r.name===name);
    assert.deepEqual(updated.costumes.filter(row=>row.work_tag===owner.costumes[2].work_tag).map(row=>row.attire),['orange cape','blue dress']);
    assert.equal(calls.length,beforeCostumes);
    await api.setAutoWorks(false);
    await add([{name:'fish',attire:'fish shirt'}]);
    assert.equal((await api.listCharacters('b')).find(r=>r.name===name).costumes.at(-1).work_tag,undefined);
    await api.setAutoWorks(true);
    const settings=(await api.loadSoundData()).settings,prev=settings.embed;
    const pack=readFileSync(root+'/cast/'+calls.find(k=>k.startsWith('cast-')));
    const offset=4+pack.readUInt32LE(0);
    const {gunzipSync}=await import('node:zlib');
    const pos=JSON.parse(gunzipSync(pack.subarray(4,offset))).findIndex(r=>r[0]===mercedes[0]);
    assert(pos>=0);
    const vec=Array.from(new Int8Array(pack.buffer,pack.byteOffset+offset+256*pos,256));
    settings.embed={provider:'voyage',key:'test',model:'voyage-4-lite'};
    risuai.nativeFetch=async(url,opts)=>url.startsWith('https://api.voyageai.com/')?
      new Response(JSON.stringify({data:[{index:0,embedding:JSON.parse(opts.body).input[0]==='weak'?vec.map(v=>-v):vec}]})):
      new Response(readFileSync(root+'/'+new URL(url).pathname.split('/v2/')[1]));
    try{
      assert.equal((await api.originalPerson('','다른 이름',['maplestory']))[0],mercedes[0]);
      assert.equal(await api.originalPerson(mercedes[0],'weak',['maplestory']),undefined);
    }finally{settings.embed=prev;}
    const restarted=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64')+'#reopened');
    risuai.nativeFetch=async()=>{throw Error('cached works must load offline');};
    assert.equal((await restarted.searchPeople(['maplestory'],'메르세데스',signal,()=>{}))[0][0],mercedes[0]);
    device.set('keep','user data');
    await api.clearPacks();
    assert.deepEqual([...device.keys()],['keep']);
  }finally{risuai.nativeFetch=old;}
});
