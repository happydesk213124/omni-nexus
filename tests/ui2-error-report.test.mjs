import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('report freezes the latest 300 events, copies safe fields, and allows manual copy from the log', async () => {
  const bundle = await build({stdin:{resolveDir:process.cwd(),contents:`
    import {paintUi2} from './src/ui2/app';
    import {getConfig} from './src/services/context';
    import {clearDebug, dbg, stallMonitoring} from './src/core/debug';
    const local=new Map(), storage={getItem:async k=>local.get(k), setItem:async(k,v)=>local.set(k,structuredClone(v)), keys:async()=>[...local.keys()],removeItem:async k=>local.delete(k)};
    window.risuai={getLocalPluginStorage:async()=>storage,pluginStorage:storage};
    window.__OMNI_SETTINGS_ACTIONS__={config:getConfig};
    Object.defineProperty(navigator,'clipboard',{value:{writeText: async text=>{
      if(window.denyCopy)throw Error('denied');
      window.copied=text;
    }}});
    window.watching=stallMonitoring;
    window.seed=()=>{
      clearDebug();
      dbg('job.cancelled');
      for(let i=0;i<293;i++)dbg('net.fetch',{status:200,ms:i,message:'https://secret.example'});
      dbg('job.start',{mode:'after', trigger:'auto', job_id:'secret-identifier'});
      dbg('job.tagger.json_fail',{err:'secret-response',raw_len:500},'warn');
      dbg('llm.call',{message:'secret-model',status:429,session_id:'secret'});
      dbg('private.secret',{message:'secret'});
      dbg('shot.store',{store:'inlay',ms:500});
      dbg('chat.bake',{mode:'wait',total:2,placed:1,reason:'no_slot',attempts:1},'warn');
      dbg('job.run',{message:'Slots missing secret',card_id:'secret'},'error');
    };
    window.later=()=>dbg('nai.watchdog');
    paintUi2('dashboard');
  `},bundle:true,write:false,format:'iife',loader:{'.txt':'text'}});
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try {
    const page=await browser.newPage({viewport:{width:360,height:760}});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.abort());
    await page.setContent('<div id="nx-shell" style="height:100vh"></div>');
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.locator('[data-go="manage"]:visible').first().click();
    const open=page.locator('#page [data-open="errorReport"]');
    await open.waitFor();
    await page.evaluate(()=>window.seed());
    await open.click();
    const sheet=page.locator('#sheet.on'), field=sheet.locator('#reportSymptom');
    const copy=sheet.getByRole('button',{name:'오류 보고서 복사'});
    await field.fill('그림이 안 떠요. https://secret.example/api sk-secret-123456789');
    await page.evaluate(()=>window.later());
    await sheet.getByText('최근 작업 결과',{exact:true}).click();
    await copy.click();
    const text=await page.evaluate(()=>window.copied);
    for (const part of ['그림이 안 떠요','Omni Nexus','답장 후 · 자동','인레이 1장','1/2장','그림 칸 없음','HTTP 429','[진단 기록 300개]']) assert.ok(text?.includes(part),part);
    assert.equal(text.split('[진단 기록 300개]\n')[1].split('\n').length,300);
    assert.doesNotMatch(text,/secret|nai\.watchdog|job\.cancelled/);
    assert.equal(await page.evaluate(()=>window.watching()),false);
    assert.equal(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    await sheet.locator('header [data-close="sheet"]').click();
    await page.setViewportSize({width:1170,height:820});
    await page.locator('#page [data-open="log"]').click();
    await sheet.locator('header [data-open="errorReport"]').click();
    assert.equal(await field.inputValue(),'');
    await page.evaluate(()=>{window.denyCopy=true});
    await field.fill('두 번째 증상');
    await copy.click();
    const manual=sheet.locator('#reportText');
    await manual.waitFor({state:'visible'});
    const body=await manual.inputValue();
    assert.match(body,/두 번째 증상/);
    assert.match(body,/nai\.watchdog/);
    assert.doesNotMatch(body,/secret/);
    await sheet.locator('[data-close="back"]').click();
    await sheet.locator('header [data-open="errorReport"]').waitFor();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
