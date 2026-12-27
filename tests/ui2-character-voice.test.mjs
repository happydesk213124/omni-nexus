import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installHost } from '../tools/parity/host.mjs';

// Exercise the actual tile dispatch, including the sheet directly below the voice library.
const source = readFileSync('src/ui2/app.ts','utf8') + `
export { CHAR_LIST, loadCharacters, findCharacter } from './lists-chars';
export { testTtsConnection } from '../tts-ui/connection-tests';
export { voiceName } from './chars-voice';
export { slotTiles, slotVoice, slotPage, slotFromFish, slotsFile, slotsFromFile, setSlot } from './default-voices';
export { write } from './store';
export const characterMulti=()=>HOOKS.multiActs('캐릭터');
export { prepareVoice, sourceAction, VOICE_LIST, voicePage } from './lists-voice';
export { loadLocalVoiceList } from '../services/local-voices';
export { loadTtsData, ttsData, TTS_DATA_KEY } from '../storage/tts-store';
export function tap(parent, id, ui) {
  api = ui;
  opened = {key:'voices'};
  seen(opened, [{key:parent}, opened]);
  return HOOKS.pick('목소리', id);
}`;
const built = await build({stdin:{contents:source,resolveDir:resolve('src/ui2'),loader:'ts'},bundle:true,write:false,format:'iife',globalName:'VoiceTest',platform:'node',loader:{'.txt':'text'}});
installHost({promptsDir:'prompts'});
const api = new Function(built.outputFiles[0].text + '\nreturn VoiceTest;')();

test('a default tile assigns its voice to this character only, while the library still edits defaults', async () => {
  await api.loadTtsData();
  const data = api.ttsData();
  const voice = key => ({ key, name:key, fishId:key.repeat(32), tags:[], gender:'female', folder:'', languages:[] });
  data.voices = [voice('a'),voice('b')];
  Object.assign(data.settings, {enabled:true,engine:'fish',defaultVoices:{fish:{female:'b'}}});
  const card = {id:'me',scope:'global',name:'Alice',voiceKey:'a',fishId:'a'.repeat(32),gender:'female',tags:[],triggers:[],fixed:false,gain:0};
  data.characters.push(card);
  api.CHAR_LIST.items({scope:1,find:''});
  api.CHAR_LIST.open('voice:me');
  assert.equal(api.voiceName(),'a');
  const [female, male] = api.slotTiles();
  const tap = (parent, id) => new Promise(resolve => {
    const ui = { openSheet:key=>resolve(key), toast:msg=>resolve(msg), closeLayer:()=>resolve('back'), redraw(){} };
    assert.ok(api.tap(parent,id,ui));
  });
  assert.equal(await tap('char',female[3]),'back');
  assert.equal(api.voiceName(),'b');
  const saved = await risuai.pluginStorage.getItem(api.TTS_DATA_KEY);
  assert.equal(saved.characters.find(row=>row.id==='me').fishId,'b'.repeat(32));
  assert.match(await tap('char',male[3]), /비어|정해지지/);
  assert.equal(api.voiceName(),'b');
  assert.equal(await tap('char','a'),'back');
  assert.equal(api.voiceName(),'a');
  assert.equal(data.settings.defaultVoices.fish.female,'b');
  assert.equal(await tap('library',female[3]),'defVoice');
  data.settings.narrationVoice = 'b';
  assert.equal(await tap('char',api.slotTiles()[2][3]),'back');
  assert.equal(api.voiceName(),'b');
  data.settings.engine = 'gemini';
  data.settings.defaultOnly = true;
  data.geminiVoices = [voice('Kore')];
  const kind = api.slotTiles()[3][3];
  data.settings.defaultVoices.gemini = { [kind.slice('slot:'.length)]: 'Kore' };
  assert.equal(await tap('char',kind),'back');
  assert.equal(api.voiceName(),'Kore');
  assert.equal(card.geminiKey,'Kore');
  assert.equal(card.voiceKey,'b');
});

for (const engine of ['irodori', 'qwen3']) test(engine + ' keeps edits private to a slot and replaces a shared Fish source without unlinking cards', async () => {
  installHost({promptsDir:'prompts'});
  const boot = () => new Function(built.outputFiles[0].text + '\nreturn VoiceTest;')();
  const editor = boot(), data = await editor.loadTtsData();
  const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32);
  const list = engine + 'Voices', cardKey = engine + 'Key';
  const shared = { key: 'original', fishId: 'omni-fish-' + a, name: '한솔', gender:'female', tags:['청년'], folder:'' };
  data[list] = [shared];
  data.voices = [a,b,c].map((fishId,i) => ({ ...shared, key: 'source-' + i, fishId, name: 'voice' + i }));
  Object.assign(data.settings, { engine, defaultVoices:{[engine]:{ female:shared.key, male:shared.key }} });
  editor.prepareVoice({}, 'female');
  assert.equal(editor.slotPage('female'), 'https://fish.audio/m/' + a + '/');
  await editor.write('voc:name','다른 이름');
  await editor.write('voc:tags','밝은, 어린이');
  await editor.write('voc:gender','male');
  assert.equal(editor.slotVoice('female').name,'다른 이름');
  assert.equal(editor.slotVoice('male').name,'한솔');
  assert.deepEqual(shared.tags,['청년']);
  assert.equal(shared.gender,'female');
  const reload = boot();
  await reload.loadTtsData();
  assert.deepEqual(reload.slotVoice('female').tags,['밝은','어린이']);
  const backup = editor.slotsFile();
  await editor.slotFromFish('female','https://fish.audio/m/' + b + '/');
  assert.equal(editor.slotVoice('female').name,'voice1');
  assert.equal(editor.slotVoice('male').fishId,'omni-fish-' + a);
  await editor.slotsFromFile(backup);
  assert.equal(editor.slotVoice('female').name,'다른 이름');
  assert.equal(shared.name,'한솔');
  data.characters[0][cardKey] = shared.key;
  editor.VOICE_LIST.open(shared.key);
  editor.prepareVoice({});
  await editor.write('voc:fishInput',c);
  await new Promise((resolve,reject) => editor.sourceAction('이 목소리로 교체',{toast:msg=>msg.includes('저장') ? resolve() : reject(Error(msg)),redraw(){}}));
  assert.equal(shared.fishId,'omni-fish-' + c);
  assert.equal(data.characters[0][cardKey],shared.key);
  assert.equal(editor.voicePage(),'https://fish.audio/m/' + c + '/');
  if (engine === 'qwen3') {
    const old = risuai.nativeFetch;
    try {
      risuai.nativeFetch = async () => ({ok:true,data:{voices:[]}});
      await editor.loadLocalVoiceList(engine);
      assert.equal(editor.slotVoice('male').key,shared.key);
    } finally { risuai.nativeFetch = old; }
  }
});

test('character search includes Korean and English name parts, aliases and voice-only cards', async t => {
  await api.loadTtsData();
  const key = '__OMNI_SETTINGS_ACTIONS__', old = globalThis[key];
  const data = api.ttsData(), previous = data.characters, enabled = data.settings.enabled;
  data.settings.enabled = true;
  t.after(() => { globalThis[key] = old; data.characters = previous; data.settings.enabled = enabled; });
  const row = { id: 'bom', name: '보민이', surname: '한', surname_variants: ['Han'], given_name: '보민이',
    given_name_variants: ['Bomin', '보민'], aliases: ['봄봄'], appearance: 'green eyes' };
  globalThis[key] = { request: async () => ({ characters: [row], global: [row] }) };
  data.characters = [{ id: 'vo', name: '지수', scope: 'global', givenAliases: ['Jisu'], gender: 'female', triggers: [] }];
  await api.loadCharacters(true);
  assert.deepEqual(await api.findCharacter('Bomin Han'), { global: false, id: 'bom' });
  assert.deepEqual(await api.findCharacter('different voice name', 'bom'), { global: false, id: 'bom' });
  assert.equal(await api.findCharacter('Bomi'), null);
  const search = (find, scope) => api.CHAR_LIST.items({ scope, find }).map(tile => tile[0]);
  for (const scope of [0, 1]) {
    for (const query of ['bomin', ' BoMi ', '한', 'HAN', '한보민', 'Bomin Han', 'Han Bomin', '봄봄', 'green eyes'])
      assert.deepEqual(search(query, scope), ['보민이'], query);
    assert.deepEqual(search('unrelated', scope), []);
  }
  assert.deepEqual(search('jisu', 1), ['지수']);
});

test('선택 모드 참고컷은 기존 그림도 포함하고 요청 중 중복 없이 원래 목록에서 한 장씩 처리한다', async t => {
  const key='__OMNI_SETTINGS_ACTIONS__',old=globalThis[key];
  t.after(()=>{globalThis[key]=old;});
  const people=[{id:'a',name:'A',example_hash:'old'},{id:'b',name:'B'}];
  const calls=[],messages=[],first=Promise.withResolvers();
  globalThis[key]={
    characterTarget:()=>({session_id:'room',character_id:'bot'}),
    request:async(path,body)=>{
      if(path.startsWith('/v1/characters?'))return {characters:people,global:[people[0]]};
      assert.equal(path,'/v1/characters/example-shot');
      calls.push(body);
      if(calls.length===1)return first.promise;
      return {ok:true,example_hash:'new'};
    }
  };
  await api.loadCharacters(true);
  const status=(scope=0)=>api.CHAR_LIST.items({scope,find:''}).filter(t=>['a','b'].includes(t[3])).map(t=>t[5]||'');
  let confirm;
  const tools={chosen:()=>['a','b','a','voice:c'],confirm:(q,run)=>{assert.match(q,/2명/);assert.match(q,/1장/);confirm=run;},toast:m=>messages.push(m),redraw(){}};
  assert.deepEqual(status(),['','']);
  assert.ok(api.characterMulti().some(([name])=>name==='참고컷 생성'));
  assert.ok(api.CHAR_LIST.act('고른 것 · 참고컷 생성',tools));
  assert.equal(calls.length,0);
  const done=confirm();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(status(),['그리는 중','대기 1']);
  assert.ok(api.CHAR_LIST.act('a · 참고컷 생성',tools));
  assert.equal(calls.length,1);
  assert.deepEqual(status(1),['']);
  first.resolve({ok:false,error:{message:'실패'}});
  await done;
  assert.deepEqual(calls.map(b=>[b.character_id,b.character.id,b.scope,b.session_id,b.generate]),
    [['a','a','room','room',true],['b','b','room','room',true]]);
  assert.deepEqual(status(),['','']);
  assert.match(messages.at(-1),/실패/);
});

test('Qwen3 connection check does not trigger a speech model download', async t => {
  await api.loadTtsData();
  const original = risuai.nativeFetch, calls = [];
  t.after(() => { risuai.nativeFetch = original; });
  risuai.nativeFetch = async (url, init) => {
    calls.push([init.method, new URL(url).pathname]);
    return { ok: true, data: { voices: [] } };
  };
  await api.testTtsConnection('qwen3');
  assert.deepEqual(calls, [['GET', '/v1/audio/voices']]);
});
