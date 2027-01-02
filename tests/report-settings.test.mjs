import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export {reportSettings} from './src/ui2/report-settings';
    export {reportLog} from './src/domain/diagnostic-report';
    export {recentDebugEvents} from './src/core/debug';
    export {installInlineTags,refreshInlineTagState,inlineAssetMetaSource} from './src/services/inline-tagging';
    export {openDb} from './src/storage/stores';
    export {seedPrompts} from './src/services/settings';
    export {getConfig,setConfig} from './src/services/context';
    export {hostPermissions} from './src/core/host';
    export {addStore} from './src/ui2/store';
    export {resetFolderDataCache} from './src/storage/folder-data';
  ` },
  bundle: true, write: false, platform: 'node', format: 'esm', loader: {'.txt':'text'},
});
const fixture = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64');
const api = await import(fixture);
const secret = 'private-fixture-1432';
const address = 'https://private.test/' + secret;

test('public report identifies modes and image storage without raw user settings or extra queries', async t => {
  const previous = globalThis.risuai;
  t.after(() => { globalThis.risuai = previous; });
  const calls = [];
  globalThis.risuai = {
    apiVersion: address,
    pluginStorage: {
      async getItem(key) { calls.push(key); return {pictureStore:'inlay', rosterStore:'plugin'}; },
      async setItem() { calls.push('write'); },
    },
    async requestPluginPermission() { calls.push('permission'); },
    async getDatabase() { calls.push('database'); },
    async nativeFetch() { calls.push('network'); },
  };
  api.hostPermissions().set('inlay', 'yes');
  const config = structuredClone(api.getConfig());
  Object.assign(config.llm, {source:'custom',provider:'openrouter',model:'deepseek/'+secret,endpoint:address,api_key:secret});
  Object.assign(config.nai, {backend:'nightmare', nightmare_url:address,nightmare_flow:'saved:'+secret,nightmare_api_key:secret});
  Object.assign(config.card, {stream_timing:'during',stream_writer:'aux',stream_basis:'places',stream_inline_autogen:false,
    stream_fill_looks:false,stream_roster_all:true,stream_inline_cast_first:false,stream_inline_asset_meta:true,
    asset_nai_tags:'inline',image_analysis_separate:false,pov_weight:2.5,stream_tag_bracket:address,
    active_preset_id:secret,stream_keywords:secret,tag_rules:[{tag:secret}],fixed_prompt_prefix:secret});
  api.setConfig(config);
  api.addStore('tts', {get:()=>({engine:address, enabled:true, cacheMb:2200})});
  api.addStore('view', {get:()=>({nvl:true,nvlOpacity:37,fontName:secret,textFont:address})});
  const report = await api.reportSettings();
  for (const part of ['답장 중 · 보조','자동 그리기 끔','OpenRouter (DeepSeek)','Nightmare','TTS 켬','2200MB','인레이 허용','채팅 그림 인레이']) {
    assert.ok(report.includes(part), part);
  }
  assert.doesNotMatch(report, /private-|https?:/);
  for (const part of ['저장된 캐릭터도 미리 알려 주기 켬','처음 보는 인물은 외형부터 만들기 끔','새 캐릭터를 목록 맨 앞에 끔',
    '에셋 정보 참고 켬','에셋 태깅 켬','메인 태깅에 포함 켬','그림은 따로 읽기 끔','POV 가중치 2.5','NVL','불투명도 37%','인물·에셋 합계 30초']) {
    assert.ok(report.includes(part),part);
  }
  assert.deepEqual(calls, ['onx_folders']);

  // A failed store should not expose the error text or imply the host denied permission.
  api.resetFolderDataCache();
  api.hostPermissions().clear();
  globalThis.risuai.pluginStorage.getItem = async () => { throw new Error(address); };
  config.llm.source = 'aux';
  config.card.stream_timing = 'after';
  config.card.auto_gen_on_reply = false;
  config.card.asset_nai_tags = 'prepass';
  api.setConfig(config);
  const partial = await api.reportSettings();
  assert.match(partial, /저장 설정 +미확인/);
  assert.match(partial, /인레이 미확인/);
  assert.match(partial, /답장 후 · 수동/);
  assert.match(partial, /Risu 보조/);
  assert.match(partial, /메인 태깅에 포함 끔/);
  assert.doesNotMatch(partial, /private-|https?:|DeepSeek/);
});

test('prompt preparation distinguishes slow roster and cached asset fallback without names', () => {
  const event = detail => ({t:1,stage:'inline-tags.request',level:'info',message:secret,detail});
  const result = api.reportLog([event({chat_state:'timeout',assets:'skipped'}),
    event({chat_state:'ready',listed:3,assets:'timeout_cached'}),event({assets:secret,chat_state:address})]);
  assert.match(result.lines,/인물·노트 시간 초과/);
  assert.match(result.summary,/인물 후보 3명.*에셋 시간 초과.*캐시 사용/);
  assert.doesNotMatch(result.lines+result.summary,/private-|https?:/);
});

test('a delayed Risu chat read is reported without exposing the request or blocking the reply', async t => {
  const api = await import(fixture+'#slow');
  const previous = globalThis.risuai;
  t.after(() => { globalThis.risuai = previous; });
  installHost({promptsDir:'prompts'});
  await api.openDb();
  await api.seedPrompts();
  Object.assign(api.getConfig().card,{power:true,illustration_enabled:true,stream_inline_tags:true,stream_inline_asset_meta:true});
  let request, release;
  risuai.addRisuReplacer=async(type,fn)=>{if(type==='beforeRequest')request=fn;};
  await risuai.setCharacterToIndex(0,{chaId:'c',name:secret,chats:[{id:'chat',message:[]}]});
  risuai.getCurrentChatIndex=()=>new Promise(resolve=>{release=resolve;});
  await api.installInlineTags();
  const schedule = globalThis.setTimeout;
  const budgets = [];
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{
    if(ms===30000) budgets.push(ms);
    return schedule(fn,ms===30000?100:ms,...args);
  });
  const sent=await request([{role:'system',content:'instructions'},{role:'user',content:secret}],'model');
  release(0);
  risuai.getCurrentChatIndex=async()=>0;
  await api.refreshInlineTagState(null);
  assert.equal(sent.at(-1).content,secret);
  const log=api.reportLog(api.recentDebugEvents());
  assert.match(log.summary,/인물·노트 시간 초과 · 에셋 조회 건너뜀/);
  assert.ok(!log.lines.includes(secret));
  const chat = text => [{role:'system',content:'instructions'},{role:'user',content:text}];
  api.inlineAssetMetaSource.collect=async()=>secret;
  await request(chat('first'),'model');
  api.inlineAssetMetaSource.collect=()=>new Promise(()=>{});
  const retry=await request(chat('second'),'model');
  assert.ok(retry.some(m=>m.content.includes(secret)));
  const fallback=api.reportLog(api.recentDebugEvents());
  assert.match(fallback.summary,/에셋 시간 초과 · 캐시 사용/);
  assert.ok(!fallback.lines.includes(secret));
  assert.deepEqual(budgets,[30000,30000,30000]);
});
