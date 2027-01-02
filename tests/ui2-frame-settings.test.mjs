import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('frame editor saves, previews and restores individual or all crops in the standard sheet',async()=>{
  const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
    import {paintUi2} from './src/ui2/app';
    import {getConfig} from './src/services/context';
    const local=new Map(), storage={getItem:async k=>local.get(k),setItem:async(k,v)=>local.set(k,structuredClone(v)),keys:async()=>[...local.keys()],removeItem:async k=>local.delete(k)};
    window.risuai={getLocalPluginStorage:async()=>storage,pluginStorage:storage};
    window.__OMNI_SETTINGS_ACTIONS__={config:getConfig,save:async p=>Object.assign(getConfig().card,p.card)};
    window.saved=()=>getConfig().card.frame_edits;
    getConfig().card.lite_mode=window.lite;
    paintUi2('dashboard');
  `},bundle:true,write:false,format:'iife',loader:{'.txt':'text'}});
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try {
    const page=await browser.newPage({viewport:{width:320,height:720}});
    page.setDefaultTimeout(3500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.abort());
    const enter=async lite=>{
      await page.goto('about:blank');
      await page.setContent('<div id="nx-shell" style="height:100vh"></div>');
      await page.evaluate(l=>window.lite=l,lite);
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      await page.locator('[data-go="draw"]:visible').first().click();
      await page.locator('#page').getByText('문장 설명',{exact:true}).first().waitFor({state:'attached'});
    };
    await enter(false);
    const open=page.locator('#page [data-open=frameTags]');
    await open.click();
    const sheet=page.locator('#sheet.on'), input=sheet.locator('textarea'), select=sheet.locator('[data-frame-select]');
    assert.equal(await select.locator('option').count(),22);
    assert.equal(await input.inputValue(),'upperbody, 2::close-up, tight crop-shot, face focus::');
    assert.ok(await sheet.locator('.body').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await input.fill('1.8::portrait, warm light::');
    const sample=sheet.locator('[data-preview]');
    assert.match(await sample.innerText(),/1.8::portrait, warm light::/);
    await sheet.locator('[data-flag=hairColor]').click();
    assert.doesNotMatch(await sample.innerText(),/brown hair/);
    await select.selectOption('chest');
    await input.fill('');
    await sheet.locator('[data-close=sheet]').click();
    assert.equal((await page.evaluate(()=>window.saved())).length,2);
    await page.setViewportSize({width:1280,height:800});
    await open.click();
    assert.equal(await input.inputValue(),'1.8::portrait, warm light::');
    assert.equal(await sheet.locator('[data-flag=hairColor]').getAttribute('aria-checked'),'false');
    const reset=async scope=>{
      await sheet.locator('[data-reset='+scope+']').click();
      await sheet.locator('[data-reset=ok]').click();
    };
    await reset('one');
    assert.deepEqual(await page.evaluate(()=>window.saved()),[{name:'chest',tags:''}]);
    await reset('all');
    assert.deepEqual(await page.evaluate(()=>window.saved()),[]);
    await select.selectOption('lower');
    const lower=await sample.innerText();
    assert.ok(lower.includes('lower body, 1.5::lower focus::, 2::close-up, tight crop-shot, hairless::'),lower);
    assert.doesNotMatch(lower,/삽화|만화|feet focus/);
    await select.selectOption('feet');
    const feet=await sample.innerText();
    assert.ok(feet.includes('삽화 · '+lower+', 2::feet focus::'),feet);
    assert.ok(feet.includes('만화 · ') && feet.includes('close-up, foot focus'),feet);
    assert.deepEqual(await page.evaluate(()=>window.saved()),[]);
    await enter(true);
    assert.equal(await open.count(),0);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
