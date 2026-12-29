import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';
import { png } from './fixtures/upscale-image.mjs';

const built = await build({ stdin: { contents: `
  export { getConfig } from './src/services/context';
  export { updateSettings, publicSettings, exportSettingsJson } from './src/services/settings';
  export { generateImage } from './src/services/generation';
  export { nightmareCatalog } from './src/providers/comfy/nightmare';
  export { imageGenTokens } from './src/providers/comfy/client';
`, resolveDir: process.cwd() }, bundle:true, write:false, format:'esm', platform:'node', loader:{'.txt':'text'} });
installHost({promptsDir:'prompts'});
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
const base = 'http://127.0.0.1:8820';
const token = 'mock-token-for-phone';
const plan = { main:'style, @ch1@, 1.2::sunset, sky::', neg:'watermark', seed:42, minor:false,
  captions:[{prompt:'red hair, -2::hat::',uc:'glasses'}, {prompt:'{blue eyes}',uc:'freckles'}] };

test('Nightmare lists models, sends one guarded prompt and keeps the original tags for editing', async () => {
  const calls = [];
  globalThis.risuai.nativeFetch = async (url, opts) => {
    assert.ok(url.startsWith(base + '/sdapi/v1/'));
    assert.equal(opts.headers.Authorization, 'Bearer ' + token);
    assert.ok(!url.includes(token));
    if (url.endsWith('/sd-models')) return Response.json([{model_name:'book'}]);
    if (url.endsWith('/samplers')) return {ok:true,status:200,data:'[{"name":"Euler"}]'};
    assert.equal(url,base+'/sdapi/v1/txt2img');
    calls.push(JSON.parse(opts.body));
    return Response.json({images:[png(64,96).toString('base64')],info:JSON.stringify({sd_model_name:'book',used:{steps:'8',cfg:'1'}})});
  };
  await api.updateSettings({nai:{backend:'nightmare', nightmare_api_key:token,comfy_workflow_json:'not valid json'}});
  const nai = api.getConfig().nai;
  assert.equal(nai.nightmare_url,base);
  assert.equal(api.publicSettings().nai.backend,'nightmare');
  assert.deepEqual(api.imageGenTokens('nightmare',['do-not-use']),['']);
  assert.deepEqual(await api.nightmareCatalog(nai),{models:['book'],samplers:['Euler']});
  const result = await api.generateImage(plan,'portrait');
  assert.equal(calls.length,1);
  const sent = calls[0];
  assert.equal(sent.seed,42);
  for (const key of ['steps','cfg_scale','sampler_name','override_settings']) assert.ok(!(key in sent));
  assert.match(sent.prompt,/style, .*\(sunset:1\.2\), \(sky:1\.2\)/);
  assert.equal(sent.prompt.match(/red hair/g).length,1);
  assert.match(sent.prompt,/\(blue eyes\)/);
  assert.doesNotMatch(sent.prompt,/@ch|::|hat|best quality/);
  assert.match(sent.negative_prompt,/watermark.*\(hat:2\).*freckles/);
  assert.equal(result.recipe.prompt,plan.main);
  assert.equal(result.recipe.model,'book');
  assert.deepEqual([result.recipe.width,result.recipe.height,result.recipe.steps],[64,96,8]);
  await api.updateSettings({nai:{nightmare_weights:false,nightmare_custom:true,nightmare_steps:11,nightmare_cfg:3.5,nightmare_model:'book',nightmare_sampler:'Euler'}});
  await api.generateImage({...plan,main:'1.2::sunset::, nude',minor:true});
  const custom = calls[1];
  assert.doesNotMatch(custom.prompt,/::|nude|[{}()]/);
  assert.match(custom.negative_prompt,/hat/);
  assert.deepEqual([custom.steps,custom.cfg_scale,custom.sampler_name,custom.override_settings.sd_model_checkpoint],[11,3.5,'Euler','book']);
});

test('Nightmare token is private and never reused after changing the host', async () => {
  await api.updateSettings({nai:{nightmare_api_key:token}});
  assert.equal(api.publicSettings().nai.nightmare_api_key_configured,true);
  assert.ok(!JSON.stringify(api.publicSettings()).includes(token));
  assert.ok(!(await api.exportSettingsJson()).includes(token));
  globalThis.risuai.nativeFetch = async () => Response.json({}, {status:401});
  await assert.rejects(api.generateImage(plan), /토큰/);
  await api.updateSettings({nai:{nightmare_url:'http://phone.test:8820'}});
  assert.equal(api.publicSettings().nai.nightmare_api_key_configured,false);
  let called = false;
  globalThis.risuai.nativeFetch = async () => { called=true; };
  await assert.rejects(api.generateImage(plan),/토큰/);
  assert.equal(called,false);
});
