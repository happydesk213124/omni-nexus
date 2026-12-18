import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// The sheet that picks a Risu picture (src/ui2/assets.ts): once a picture is taken, where the reader lands.
const built = await build({ stdin: { contents: "export {COSTUME_PICTURE_ASSETS,CHAR_ASSETS} from './src/ui2/lists-chars';export {FACE_ASSETS} from './src/ui2/face-edit';export {STYLE_ASSETS,styleFromPicture} from './src/ui2/lists-style';export {openAssets,assetsGoBack,closeAssets} from './src/ui2/assets';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', loader: { '.txt': 'text', '.json': 'json' } });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('a picture picked for something being edited goes back to its sheet; one that makes a new thing closes them all', () => {
  const lands = job => { api.openAssets(job); const back = api.assetsGoBack(); api.closeAssets(); return back; };
  // A character's sheet (the costume card's ✎ › 에셋, 불러오기 › 에셋) and 표정 편집: open to be edited, so it stays open.
  assert.equal(lands(api.COSTUME_PICTURE_ASSETS), true, "the costume's picture");
  assert.equal(lands(api.CHAR_ASSETS), true, "the character's looks, one read or several made costumes");
  assert.equal(lands(api.FACE_ASSETS), true, 'a face');
  // 스타일 › 봇 · 모듈에서 가져오기: opened from the list's menu, and the new style shows in the list.
  assert.equal(lands(api.STYLE_ASSETS), false, 'a new style');
  assert.equal(api.assetsGoBack(), false, 'no sheet open');
});

test('style image import passes the current filter setting, defaulting to on', async t => {
  const card = {}, flags = [];
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    config: () => ({ card }),
    request: async (path, body) => {
      if (path === '/v1/presets/from-image') flags.push(body.filter_tags);
      return {ok:true,positive:'best quality',negative:'lowres',steps:21,cfg_rescale:0};
    },
    save: async patch => Object.assign(card,patch.card),
  };
  t.after(() => { delete globalThis.__OMNI_SETTINGS_ACTIONS__; });
  for (const flag of [undefined,false,true]) {
    card.preset_from_image_filter = flag;
    await api.styleFromPicture(new Blob(['test']), 'sample');
    const preset = card.presets.at(-1);
    assert.equal(preset.negative, 'lowres');
    assert.equal(preset.steps, 21);
    assert.equal(preset.cfg_rescale, 0);
  }
  assert.deepEqual(flags,[true,false,true]);
});
