import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import {readFileSync} from 'node:fs';

const bundle=await build({
  stdin:{contents: `export * from './src/domain/character/works';
export * from './src/domain/tagging/character-note';
export * from './src/domain/tagging/session-note';
export * from './src/storage/works';
export * from './src/services/work-import';
export * from './src/services/work-cast';
export * from './src/services/work-search';
export * from './src/services/characters';
export * from './src/providers/works';`,resolveDir:process.cwd(),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.txt':'text'},
  define:{__PLUGIN_ID__:'"omni-nexus"',__PLUGIN_VERSION__:'"test"'}
});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const kv=new Map();
const bots=['a','b'].map(chaId=>({chaId,globalLore:[{comment:'keep',content:'old'}],chats:[]}));
globalThis.risuai={
  pluginStorage:{getItem:async k=>kv.get(k),setItem:async(k,v)=>kv.set(k,v),removeItem:async k=>kv.delete(k)},
  getDatabase:async()=>({characters:structuredClone(bots)}),
  getCharacterFromIndex:async i=>structuredClone(bots[i]),
  setCharacterToIndex:async(i,b)=>{bots[i]=structuredClone(b)},
  nativeFetch:async()=>{throw Error('unexpected request')}
};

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
test('JEV gets only outfit terms and its classifications take precedence over local defaults',async()=>{
  const calls=[];
  const before=risuai.nativeFetch;
  risuai.nativeFetch=async(url,opts)=>{
    calls.push(JSON.parse(opts.body));
    return {ok:true,json:async()=>({answers:{0:{choice:'4'},1:{choice:'999'}}})};
  };
  try{
    const pick=await api.jevSlots({url:'https://example.invalid',key:'test',model:'model'},['silk','blue skirt']);
    assert.deepEqual([...pick],[['silk','accessories']]);
    assert.equal(calls.length,1);
    assert.deepEqual(Object.values(calls[0].questions).map(q=>q.instructions.tag),['silk','blue skirt']);
    const fields=api.classify(['test','x','','1girl, pink hair, blue eyes','silk, blue skirt, white shirt',1],pick,false);
    assert.equal(fields.bottoms,'blue skirt');
    assert.equal(fields.accessories,'silk');
    assert.equal(fields.attire,'white shirt');
    assert.equal(fields.hair_color,'pink hair');
    assert.equal(fields.gender,'girl');
  }finally{risuai.nativeFetch=before;}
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
  const cast=await api.mergeRosterFromTagged({sessionId:'b',characterId:'b',shotChars:[],tagged:{new_characters:[disabled],scenes:[]}});
  const made=cast.find(c=>c.name==='시로');
  assert.match(made.hair_color,/blue hair/);
  assert.match(made.attire,/serafuku/);
  const dressed={name:'미쿠',original:'hatsune miku',attire:'raincoat'};
  await api.enrichNewCast([dressed],'','',false);
  assert.equal(dressed.attire,'raincoat');
  assert.match(dressed.hair_color,/aqua/);
  await api.removeWorks();
  assert.equal(await api.worksReady(),false);
  assert.equal([...kv.keys()].filter(key=>key.includes('omni.works.1.')).length,0);
  assert.equal((await api.listCharacters('b')).length,1);
});
