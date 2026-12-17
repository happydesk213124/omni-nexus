import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installHost } from '../tools/parity/host.mjs';

// Exercise the actual tile dispatch, including the sheet directly below the voice library.
const source = readFileSync('src/ui2/app.ts','utf8') + `
export { CHAR_LIST } from './lists-chars';
export { voiceName } from './chars-voice';
export { slotTiles } from './default-voices';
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
