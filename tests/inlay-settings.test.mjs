import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

const {outputFiles} = await build({stdin:{contents:`
  export {setPicturePlace, picturePlace} from './src/ui2/store-place';
  export {updateSettings} from './src/services/settings';
  export {getConfig} from './src/services/context';
  export {resetFolderDataCache, loadFolderData} from './src/storage/folder-data';
`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',loader:{'.txt':'text'}});
installHost({promptsDir:'prompts'});
const api = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
globalThis.__OMNI_SETTINGS_ACTIONS__ = {config:api.getConfig,save:api.updateSettings};
const card = () => api.getConfig().card;

test('entering inlay selects PNG once and leaves the chosen WebP quality available', async () => {
  await api.updateSettings({card:{image_png_original:false,image_webp_quality:95}});
  await api.setPicturePlace('inlay');
  assert.equal(card().image_png_original,true);
  await api.updateSettings({card:{image_png_original:false}});
  api.resetFolderDataCache();
  await api.loadFolderData();
  assert.equal(api.picturePlace(),'inlay');
  await api.setPicturePlace('inlay');
  assert.equal(card().image_png_original,false);
  assert.equal(card().image_webp_quality,95);
  await api.setPicturePlace('asset');
  assert.equal(card().image_png_original,false);
  await api.setPicturePlace('inlay');
  assert.equal(card().image_png_original,true);
});

test('only switching to a non-official connection enables metadata, and a manual opt-out sticks', async () => {
  const off = () => api.updateSettings({card:{image_webp_metadata:false}});
  const connect = nai => api.updateSettings({nai});
  await off();
  await connect({backend:'nai',request_url:'https://image.novelai.net/ai/generate-image'});
  assert.equal(card().image_webp_metadata,false);
  for (const connection of [
    {backend:'comfy'}, {comfy_url:'http://localhost:8190'}, {backend:'nightmare'},
    {backend:'nai',request_url:'https://custom.example/ai/generate-image'},
    {request_url:'https://other.example/novelai/ai/generate-image'},
  ]) {
    await connect(connection);
    assert.equal(card().image_webp_metadata,true,JSON.stringify(connection));
    await off();
    await connect({...connection,steps:21});
    assert.equal(card().image_webp_metadata,false);
  }
  await connect({request_url:''});
  assert.equal(card().image_webp_metadata,false);
});
