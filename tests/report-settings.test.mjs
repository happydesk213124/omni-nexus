import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export {reportSettings} from './src/ui2/report-settings';
    export {getConfig,setConfig} from './src/services/context';
    export {hostPermissions} from './src/core/host';
    export {addStore} from './src/ui2/store';
    export {resetFolderDataCache} from './src/storage/folder-data';
  ` },
  bundle: true, write: false, platform: 'node', format: 'esm', loader: {'.txt':'text'},
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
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
    active_preset_id:secret,stream_keywords:secret,tag_rules:[{tag:secret}],fixed_prompt_prefix:secret});
  api.setConfig(config);
  api.addStore('tts', {get:()=>({engine:address, enabled:true, cacheMb:2200})});
  const report = await api.reportSettings();
  for (const part of ['답장 중 · 보조','자동 그리기 끔','OpenRouter (DeepSeek)','Nightmare','TTS 켬','2200MB','인레이 허용','채팅 그림 인레이']) {
    assert.ok(report.includes(part), part);
  }
  assert.doesNotMatch(report, /private-|https?:/);
  assert.deepEqual(calls, ['onx_folders']);

  // A failed store should not expose the error text or imply the host denied permission.
  api.resetFolderDataCache();
  api.hostPermissions().clear();
  globalThis.risuai.pluginStorage.getItem = async () => { throw new Error(address); };
  config.llm.source = 'aux';
  config.card.stream_timing = 'after';
  config.card.auto_gen_on_reply = false;
  api.setConfig(config);
  const partial = await api.reportSettings();
  assert.match(partial, /저장 설정 +미확인/);
  assert.match(partial, /인레이 미확인/);
  assert.match(partial, /답장 후 · 수동/);
  assert.match(partial, /Risu 보조/);
  assert.doesNotMatch(partial, /private-|https?:|DeepSeek/);
});
