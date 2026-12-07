import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const built=await build({stdin:{contents:`export * from './src/services/tts-runtime';export * from './src/services/tts-characters';export * from './src/storage/tts-store';export * from './src/domain/tts/segment';export * from './src/config/tts-defaults';export * from './src/domain/tts/accent';`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const tick=()=>new Promise(r=>setImmediate(r));
const voiceA='4e118bfbb83e401c84699c09b5f08257',voiceB='0123456789abcdef0123456789abcdef';
const context={scope:'tone',rosterScope:'global',characterId:'c',chatId:'chat',sessionId:'session',character:{},chat:{},messages:[]};
const line=(speaker,tone,text)=>({context,messageId:text,segment:{id:text,kind:'dialogue',speaker,tone,text,start:0,end:text.length}});

test('a line keeps its own delivery first, then the speaker\'s base delivery; four cues at most, each once', () => {
  assert.equal(api.speechTone('angry', 'husky, slow'), 'angry, husky, slow');
  assert.equal(api.speechTone('happy, sad, curious', 'soft tone'), 'happy, sad, soft tone', 'the line keeps two of its own, as before');
  assert.equal(api.speechTone('calm', 'calm, slow'), 'calm, slow', 'a cue is not doubled');
  assert.equal(api.speechTone('angry, loud', 'a, b, c, d'), 'angry, loud, a, b', 'four in all');
  assert.equal(api.speechTone('happy, sad, curious', ''), 'happy, sad, curious', 'no base: the tone stays exactly as written, so cached audio keeps its key');
  assert.equal(api.speechTone('happy', '부드럽게, 느리게'), 'happy', 'only English cues reach Fish');
  assert.equal(api.fishText('안녕', 'angry, husky, slow'), '[angry][husky][slow]안녕');
  assert.equal(api.ttsDefaults().tone, '', 'no global base delivery until one is set');
});

test('each character speaks with its own base delivery and model; the settings\' ones fill in', async () => {
  const saved=new Map(),local=new Map(),fish=[];
  globalThis.Audio=class{src='';pause(){}load(){}removeAttribute(){}async play(){}};
  globalThis.AudioContext=class{state='running';destination={};createGain(){return {gain:{value:1},connect(){return this;}};}createMediaElementSource(){return {connect(node){return node;}};}};
  globalThis.risuai={pluginStorage:{getItem:async k=>saved.get(k),setItem:async(k,v)=>saved.set(k,v)},
    getLocalPluginStorage:async()=>({getItem:async k=>local.get(k),setItem:async(k,v)=>local.set(k,v),removeItem:async k=>local.delete(k),keys:async()=>[...local.keys()]}),
    getDatabase:async()=>({modules:[],enabledModules:[],personas:[]}),setDatabase:async()=>{},getCurrentLorebookEntries:async()=>[],
    nativeFetch:async(url,options)=>{if(String(url).includes('translate.googleapis.com'))return {ok:true,data:JSON.stringify([[[`${new URL(url).searchParams.get('tl')}:${new URL(url).searchParams.get('q')}`]]])};const body=JSON.parse(options.body);fish.push({url:String(url),model:options.headers.model??body.model,text:body.text??body.input,voice:body.reference_id??body.voice});return {ok:true,data:new Uint8Array(32)};}};
  try{
    // 대사 중간 감정 태그 off first: the cue's parentheses are the line's delivery (on, at the end, they are not).
    const data=await api.loadTtsData();Object.assign(data.settings,{enabled:true,autoAssign:false,continuous:false,tone:'calm',inlineTags:false});data.settings.translation.provider='off';data.settings.fish.key='fake';data.settings.fish.model='s2.1-pro';
    data.characters=[{...api.blankTtsCharacter('global','하린'),fishId:voiceA,tone:'husky, slow',model:'drama-3'},{...api.blankTtsCharacter('global','민수'),fishId:voiceB}];
    const runtime=new api.OmniTtsRuntime();await runtime.init();
    const say=async request=>{const before=fish.length;await runtime.play([request],0);while(fish.length===before)await tick();return fish.at(-1);};
    const harin=await say(line('하린','angry','그만해'));
    assert.equal(harin.text,'[angry][husky][slow]그만해','the line\'s delivery, then the character\'s base');
    assert.equal(harin.model,'drama-3','the character\'s own model');
    const minsu=await say(line('민수','happy','좋아'));
    assert.equal(minsu.text,'[happy][calm]좋아','no base of their own: the settings\' base delivery');
    assert.equal(minsu.model,'s2.1-pro','no model of their own: the model settings');
    // The same words in another model are other audio: the cache keeps them apart.
    data.characters[1].model='s1';
    const again=await say({...line('민수','happy','좋아'),messageId:'again'});
    assert.equal(again.model,'s1','a changed model is synthesized again, not served from the cache');
    // Through OpenRouter the per-character model is the router model name.
    data.settings.fish.via='openrouter';data.settings.fish.routerKey='or-key';
    const routed=await say(line('하린','sad','왜 그래'));
    assert.equal(routed.model,'fish-audio/drama-3');assert.equal(routed.text,'[sad][husky][slow]왜 그래');
    // Parentheses: the marks never reach Fish (it reads (..) as a tag); the words inside go only with the toggle off.
    data.settings.tone='';data.characters[0].tone='';
    assert.equal((await say(line('하린','','그는 (작게) 웃었다'))).text,'그는 작게 웃었다','by default the words inside are read');
    data.settings.omitParenText=true;
    assert.equal((await say(line('하린','','그녀는 (조용히) 웃었다'))).text,'그녀는 웃었다','「괄호 안의 말도 빼고 읽기」 drops them whole');
    data.settings.omitParenText=false;data.characters[0].tone='husky, slow';
    // A preview carries the popup's unsaved base delivery and model.
    const preview=await say({context,messageId:'audition',fishId:voiceB,tone:'whispering',model:'s2-pro',segment:{id:voiceB,kind:'audition',speaker:'',tone:'',text:'안녕하세요',start:0,end:0}});
    assert.equal(preview.text,'[whispering]안녕하세요');assert.equal(preview.model,'fish-audio/s2-pro');
    // 대사 중간 감정 태그 on: the parentheses chose only the face; the card's base delivery, then the line's own tags,
    // which keep their brackets though 「생략할 문자들」 holds [ and ]; a bracket of Korean words is still read.
    data.settings.inlineTags=true;
    assert.equal((await say(line('하린','angry','[sad] 그만해 [sobbing] 제발 [속삭임]'))).text,'[husky][slow][sad] 그만해 [sobbing] 제발 속삭임');
    // 기본 억양: the accent chosen first, then the cues typed (추가할 억양); a character's own delivery replaces both.
    Object.assign(data.settings,{inlineTags:false,tone:'slow',toneAccent:'ja'});data.settings.fish.via='direct';
    assert.equal((await say({...line('민수','happy','가자'),messageId:'accent-ja'})).text,'[happy][japanese tone][slow]가자');
    assert.equal((await say({...line('하린','angry','싫어'),messageId:'accent-own'})).text,'[angry][husky][slow]싫어','the character\'s own delivery, whole');
    // 자동: the language the line is translated into; a line read as written gets none.
    data.settings.toneAccent='auto';
    assert.equal((await say({...line('민수','happy','어서'),messageId:'accent-plain'})).text,'[happy][slow]어서','not translated: no accent');
    data.characters[1].language='it';
    assert.equal((await say({...line('민수','happy','이리 와'),messageId:'accent-it'})).text,'[happy][italian tone][slow]it:이리 와','a character translated into Italian');
    data.characters[1].language='';data.settings.translation.provider='google-free';data.settings.translation.language='ja';
    assert.equal((await say({...line('민수','','잘 가'),messageId:'accent-auto-ja'})).text,'[japanese tone][slow]ja:잘 가','the settings\' translation');
    data.settings.translation.provider='off';
  }finally{delete globalThis.risuai;}
});

test('기본 억양: a language code is its English name and the cue is that name with tone; 자동 says nothing for a line read as written', () => {
  assert.deepEqual(['ja','en','ko','jp','kr','zh-CN','pt_BR','it'].map(api.languageWord), ['japanese','english','korean','japanese','korean','chinese','portuguese','italian']);
  assert.deepEqual(['', 'original', 'zz', '12', 'japanese'].map(api.languageWord), ['', '', '', '', ''], 'no language: no word');
  assert.equal(api.languageWord('fi'), 'finnish', 'a code the table lacks: the host\'s own name for it');
  assert.deepEqual(['off','en','ko','ja'].map(mode => api.accentCue(mode, 'it')), ['', 'english tone', 'korean tone', 'japanese tone'], 'a language chosen outright, whatever the line is translated into');
  assert.deepEqual([api.accentCue('auto', 'ja'), api.accentCue('auto', 'it'), api.accentCue('auto', ''), api.accentCue(undefined, 'ja'), api.accentCue('nonsense', 'ja')], ['japanese tone', 'italian tone', '', '', '']);
  assert.equal(api.baseTone('japanese tone', ' soft tone, slow '), 'japanese tone, soft tone, slow');
  assert.equal(api.baseTone('', 'soft tone'), 'soft tone', '안 씀: the cues typed alone, as it always was');
  assert.equal(api.baseTone('japanese tone', ''), 'japanese tone');
  assert.equal(api.fishText('안녕', api.speechTone('angry', api.baseTone('japanese tone', 'soft tone, slow, low'))), '[angry][japanese tone][soft tone][slow]안녕', 'four cues in all: the line\'s own first');
  assert.equal(api.ttsDefaults().toneAccent, 'off');
  assert.equal(api.normalizeTtsSettings({ toneAccent: 'fr' }).toneAccent, 'off');
  assert.equal(api.normalizeTtsSettings({ toneAccent: 'auto', tone: 'slow' }).toneAccent, 'auto');
});
