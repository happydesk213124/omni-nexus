import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('gallery selects cold rows across pages, scopes folders to stars and keeps back navigable', async () => {
  const built = await build({ stdin:{ contents:`
    import {runShell,shellMarkup,shellCss} from './src/ui2/shell.generated';
    import {SHOT_LIST,gallerySelection,loadGallery} from './src/ui2/lists-pictures';
    export async function start() {
      const items = Array.from({length:3000},(_,i)=>({id:'pic'+i, character_id:i<2500?'a':'b',
        character_name:i<2500?'A':'B',folder_key:i<2500?'a|one':'b|two',chat_name:i<2500?'one':'two',asset_order:i}));
      const folders = [0,2500].map(i=>({...items[i],key:items[i].folder_key}));
      window.__OMNI_SETTINGS_ACTIONS__={request:async url=>url.includes('favorites')?{ids:['pic1','pic2']}:{items,folders}};
      await loadGallery(true);
      document.body.innerHTML = '<style>'+shellCss+'</style>'+shellMarkup;
      const ui = window.ui = {};
      runShell(document,{items:(lib,q)=>lib.menuKey==='갤러리'?SHOT_LIST.items(q):undefined,
        gallerySelection,pick:(key,id)=>SHOT_LIST.pick(id)},ui);
      ui.go('gallery');
    }`,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,loader:{'.txt':'text'},format:'iife',globalName:'TestGallery' });
  const browser = await chromium.launch({ headless:true, ...(process.platform==='win32'?{channel:'msedge'}:{}) });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({content:built.outputFiles[0].text});
    await page.evaluate(()=>TestGallery.start());
    const click = selector => page.locator(selector).first().evaluate(el=>el.click());
    const count = () => page.evaluate(()=>ui.MULTI['갤러리'].size);
    const multi = () => click('[data-multi="갤러리"]');
    const tile = id=>click('[data-pick="갤러리"][data-arg="'+id+'"]');
    await multi();
    await tile('folder:c:a');
    assert.equal(await count(),2500);
    await tile('folder:*');
    assert.equal(await count(),3000);
    await click('[data-all]');
    assert.equal(await count(),0);
    await multi();
    await tile('folder:c:a');
    await multi();
    await tile('folder:f:a|one');
    assert.equal(await count(),2500);
    await multi();
    await tile('folder:f:a|one');
    await multi();
    await click('[data-all]');
    assert.equal(await count(),2500);
    await tile('folder:c:a');
    assert.ok(await page.locator('[data-arg="folder:f:a|one"]').count());
    await multi();
    await page.evaluate(()=>{ui.SCOPE['갤러리']=2;ui.redraw()});
    await multi();
    await tile('folder:f:a|one');
    assert.equal(await count(),2);
    await multi();
    await page.evaluate(()=>{ui.SCOPE['갤러리']=0;ui.V['find:갤러리']='two';ui.redraw()});
    await multi();
    await click('[data-all]');
    assert.equal(await count(),500);
  } finally { await browser.close(); }
});
