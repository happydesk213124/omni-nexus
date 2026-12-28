// The 2.0 settings window is docs/ui-2.0-shell.html run as the program: its BIND table says which setting each
// row is. A key that names no setting saves nothing and says nothing, so every key is looked up in what the
// stores really hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';
import { DEFAULT_CONFIG, PROMPT_KEYS, migrateSettings, ttsDefaults, soundDefaults, viewerPrefs, emotionDefaults } from '../.test-build/ui2-shapes.mjs';

const html = readFileSync(new URL('../docs/ui-2.0-shell.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
// The first two scripts are the shell's data (places, sheets, BIND); the third is the engine, which needs a page.
const context = vm.createContext({ console });
vm.runInContext(`${scripts[0]}\n;\n${scripts[1]}\n;globalThis.OUT = { BIND, AREAS, SHEETS };`, context);
const { BIND, AREAS, SHEETS } = context.OUT;

// The plugin's settings as a first run makes them: the shipped defaults put through the schema.
const made = migrateSettings(structuredClone(DEFAULT_CONFIG));
// 원작 캐릭터 관리 + API 연결 use a device store outside the plugin config.
const workModule = await build({stdin:{contents:`
  import { mountWorkSettings } from './src/ui2/work-settings';
  import { read } from './src/ui2/store';
  export async function fields() {
    await new Promise(resolve => mountWorkSettings(new EventTarget(), {redraw:resolve}));
    return Object.fromEntries(['site','danLogin','danKey','gelId','gelKey','global','auto','posts','photoCacheMB']
      .map(k => [k,read('work:'+k)]).filter(([,v])=>v!==undefined));
  }
`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,loader:{'.txt':'text'}});
const storage = new Map();
const device = {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const hostBefore = globalThis.risuai;
globalThis.risuai = {getLocalPluginStorage:async()=>device,pluginStorage:device};
let work;
try {
  work = await (await import('data:text/javascript;base64,'+Buffer.from(workModule.outputFiles[0].text).toString('base64'))).fields();
} finally {
  if (hostBefore === undefined) delete globalThis.risuai;
  else globalThis.risuai = hostBefore;
}
const STORES = { '': made.card ? made : made.settings, tts: ttsDefaults(), snd: soundDefaults(), view: viewerPrefs(), emo: emotionDefaults(), prm: Object.fromEntries(PROMPT_KEYS.map(key => [key, ''])), ui: { noteName: '', noteName2: '', noteSecond: '', bundle: '', bundleName: '', backupKeys: false, charAsk: '', agentText: '', askText: '', askSource: '', tellText: '', tellLore: true },
  work,
  // a sound being edited or made (src/ui2/lists-sound.ts)
  clip: { name: '', tags: '', note: '', folder: '', words: '', url: '', from: 'url', prompt: '', seconds: 0 },
  // a style preset being edited (src/ui2/lists-style.ts)
  sty: { name: '', family: 'v4', order: '0', positive: '', negative: '', steps: '', sampler: '', scheduler: '', cfg_scale: '', cfg_rescale: '' },
  // a voice being edited or added (src/ui2/lists-voice.ts)
  voc: { mode: 'direct', fishInput: '', name: '', gender: 'unknown', tags: '', fishId: '', languages: '', caption: '', cloneUrl: '', cloneWords: '' },
  // a bundle of effect words being edited or added (src/ui2/lists-words.ts)
  trm: { enabled: true, words: '', sfx: '' },
  // a character being edited, with the looks of the costume picked (src/ui2/lists-chars.ts)
  // the marks a sound word is written between (src/ui2/lists-words.ts)
  mrk: { open: '§', close: '§' },
  // 빠른 설정's answers, kept in the window until 적용 (src/ui2/setup.ts)
  qs: { image: false, comic: false, tts: false, bgm: false, sfx: false, viewer: false, lite: false, tagMode: 'stream', keywords: '', images: 3, naiVer: 'preset', comicShare: 50, speech: true, pov: false, povShare: 25, roster: 'lorebook', pictureStore: 'asset', spriteStore: 'asset', noteStore: 'lorebook', quality: 'off', ttsAuto: false, narration: true, voicePick: 'model',
    sfxMatcher: 'auto', helper: 'aux', helperModel: '', picker: 'off', naiKey: '', routerKey: '', fishKey: '' },
  // the sheet that picks a Risu picture: where from, which module, usable ones only, several as costumes, words for the reading (src/ui2/assets.ts)
  ast: { from: 'character', module: '', only: false, many: false, adv: false, note: '' },
  // where the character rosters are kept (src/ui2/lists-chars.ts)
  rst: { place: 'lorebook' },
  // where the chat's pictures and the faces and backgrounds are kept (src/ui2/store-place.ts)
  sto: { popup: false, picture: 'asset', sprite: 'asset', note: 'lorebook' },
  // 이 채팅 노트: the open chat's note and its bot's (src/ui2/chatnote.ts)
  nte: { chat: { prefix: '', suffix: '', location: '', preset: '', preset_id: '', main_note: '', main_note2: '' }, bot: { prefix: '', suffix: '', preset: '', preset_id: '', main_note: '', main_note2: '' } },
  // a character folder being edited (src/ui2/lists-chars.ts: name, memo, where its people are kept, 폴더 공통 태그)
  cfd: Object.fromEntries(['name', 'memo', 'store', 'appearance', 'hair_color', 'hair_style', 'eye_color', 'height', 'age', 'attire', 'bottoms', 'accessories'].map(key => [key, ''])),
  // which costume the 표정 tab shows (src/ui2/chars-faces.ts)
  fce: { costume: '0' },
  // the voice card of the character being edited (src/ui2/chars-voice.ts), and the costume whose own voice is shown
  tvc: { tags: '', costumeVoice: false, costumeAt: '', costumeFish: '', gain: 'auto', rate: '', language: '', tone: '', fixed: 'auto', model: '', fishId: '', gender: 'unknown' },
  // how a 기본 목소리 slot's voice reads (src/ui2/default-voices.ts), for the slot whose sheet is open
  dfv: { rate: '', language: '', model: '', source: '' },
  chr: Object.fromEntries(['name', 'gender', 'surname', 'given_name', 'surname_variants', 'given_name_variants', 'scope', 'aliases', 'original', 'costume', 'costumeName', 'note', 'costumeRef', 'refUse', 'refStrength', 'refFidelity', 'attire_locked', 'bottoms_locked', 'accessories_locked',
    'appearance', 'hair_color', 'hair_style', 'eye_color', 'height', 'age', 'penis_size', 'face', 'breast_size', 'upper_body', 'lower_body', 'hands', 'shoes', 'nude_upper', 'nude_lower', 'attire', 'bottoms', 'accessories'].map(key => [key, ''])) };
// Settings a first run does not hold yet.
const KNOWN = new Set([
  'nai.api_keys_v5', 'nai.api_keys_v4', 'llm_roles.comic.api_key', 'llm_roles.autotag.api_key', 'llm_roles.asset_char.api_key', // write-only: no key is stored yet
  'nai.model_v5', 'nai.model_v4', // each family's model, unset until chosen (the request falls back to the family's full model)
  'emo:faceTags', 'emo:words', // maps that start empty: a face's own tags are a key inside them
  'tts:eleven.stability', // 감정 폭: unset until chosen (each voice keeps its own settings at ElevenLabs)
]);
const SLOTS = ['llm', 'llm_roles.comic', 'llm_roles.autotag', 'llm_roles.asset_char'];
// The three prompts that hold the writer's standing instructions have no row: nothing in the window may change them.
const SEALED = ['memo_jailbreak', 'memo_prefill', 'memo_prefill_user'];

function has(path) {
  if (KNOWN.has(path)) return true;
  const at = path.indexOf(':');
  const [store, keys] = at < 0 ? ['', path.split('.')] : [path.slice(0, at), path.slice(at + 1).split('.')];
  if (KNOWN.has(`${store}:${keys[0]}`)) return true;
  let node = STORES[store];
  for (const key of keys) {
    if (!node || typeof node !== 'object' || !(key in node)) return false;
    node = node[key];
  }
  return true;
}

test('every row the shell binds names a setting that exists', () => {
  const missing = [];
  let checked = 0;
  for (const [where, key] of BIND) {
    for (const one of [key].flat().filter(Boolean)) {
      // A key that is only `{s}` is the slot itself (a prompt sheet): the slots are checked by the test below.
      if (one === '{s}') continue;
      for (const path of one.includes('{s}') ? SLOTS.map(slot => one.replace('{s}', slot)) : [one]) {
        checked++;
        if (!has(path)) missing.push(`${where} -> ${path}`);
      }
    }
  }
  assert.ok(checked > 250, `only ${checked} keys were checked: the BIND table was not read`);
  assert.deepEqual(missing, []);
});

test('a slot named by a row is a settings object that exists', () => {
  const slots = [];
  const walk = rows => (rows || []).forEach(row => { if (row.slot) slots.push(row.slot); walk(row.kids); });
  for (const area of Object.values(AREAS)) for (const section of area.sections || []) { walk(section.rows); walk(section.adv); }
  for (const sheet of Object.values(SHEETS)) for (const tab of sheet.tabs || [sheet]) for (const section of tab.sections || []) { walk(section.rows); walk(section.adv); }
  assert.ok(slots.length >= 4, 'no row names a slot');
  // A slot is either where a shared sheet's `{s}` keys live, or the name of a connection whose rows are listed by `slots`.
  const booru = SHEETS.conn.sections.flatMap(section=>section.rows).filter(row=>row.slots?.includes('booru'));
  assert.deepEqual(Array.from(booru,row=>row.id),['workSite','workDanLogin','workDanKey','workGelId','workGelKey']);
  const NAMED = new Set(['sfxgen', 'jev', 'embed', 'trans', 'booru']);
  for (const slot of slots) assert.ok(NAMED.has(slot) || has(slot), `slot ${slot} is not a settings object`);
  for (const key of SEALED) {
    assert.ok(!slots.includes(`prm:${key}`), `${key} must have no row`);
    assert.ok(!BIND.some(([, bound]) => [bound].flat().includes(`prm:${key}`)), `${key} must have no row`);
  }
});

test('style menu puts the off-by-default filter directly after picture import', () => {
  const rows = SHEETS['menu:스타일'].sections[0].rows;
  const at = rows.findIndex(row => row.n === '그림 파일에서 스타일 읽기');
  assert.ok(at >= 0);
  const toggle = rows[at + 1];
  assert.equal(toggle.k, 'sw');
  assert.equal(toggle.key, 'card.preset_from_image_filter');
  assert.equal(STORES[''].card.preset_from_image_filter, false);
  assert.equal(toggle.v, false);
  assert.match(toggle.say, /인원수/);
});
