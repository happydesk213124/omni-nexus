import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';

test('settings practice stays in the shadow UI and never runs a real action',async()=>{
  const js=await build({entryPoints:['src/ui2/shell.generated.ts'],format:'iife',globalName:'shellTest',write:false,bundle:true});
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(3200);
    await page.addScriptTag({content:js.outputFiles[0].text});
    await page.evaluate(()=>{
      const host=document.body.appendChild(document.createElement('div'));
      const root=window.testRoot=host.attachShadow({mode:'open'});
      root.innerHTML='<style>'+shellTest.shellCss+'</style><div class="u2body">'+shellTest.shellMarkup+'</div>';
      const doc={body:root.querySelector('.u2body'),documentElement:host,createElement:document.createElement.bind(document)};
      for(const k of ['addEventListener','querySelector','querySelectorAll','getElementById']) doc[k]=root[k].bind(root);
      window.calls=[];
      const record = (...args)=>{calls.push(args[0]);};
      shellTest.runShell(doc,{changed:record,act:record,nav:record,closed:record},window.api={});
      api.go('chars');
    });
    const loc=s=>page.locator(s).first();
    const topHeight=await loc('#top').evaluate(el=>el.offsetHeight);
    assert.equal(await loc('[data-og-start]').isVisible(),false);
    await loc('#top [data-sw="showSay"]').click();
    assert.equal(await loc('#top').evaluate(el=>el.offsetHeight),topHeight);
    assert.equal(await loc('[data-og-start]').isVisible(),true);
    await page.evaluate(()=>{calls.length=0;window.before=JSON.stringify(api.V);});
    await loc('[data-og-start]').click();
    assert.match(await loc('.og-line').textContent(),/새 캐릭터/);
    await loc('.og-goal').click();
    await loc('.og-next').click();
    await loc('.og-goal').click();
    await loc('.og-field').fill('연습 인물');
    await loc('.og-field').press('Enter');
    assert.match(await loc('.og-stage').innerText(),/연습 인물/);
    const checked=await page.evaluate(()=>{
      const get=s=>testRoot.querySelector(s);
      const pick=(sel,v)=>{const el=get(sel);el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));};
      const tabs=Array.from(get('[data-og-tab]').options,o=>o.value);
      let count=0;
      for(const t of tabs) {
        pick('[data-og-tab]',t);
        const steps=get('.og-list select:last-child').options.length;
        if(!steps) throw Error(t);
        for(let i=0;i<steps;i++){
          pick('.og-list select:last-child',String(i));
          const before=get('.og-line').textContent;
          get('.og-goal').click();
          get('[data-og-task="submit"]')?.click();
          if(!get('.og-finished')||before===get('.og-line').textContent)throw Error(t+i);
          count++;
        }
      }
      return [tabs,count,JSON.stringify(api.V)===before];
    });
    assert.ok(checked[0].includes('캐릭터')&&checked[0].includes('API 연결')&&checked[1]>=90);
    assert.equal(checked[2],true);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>api.go('draw'));
    await loc('[data-say="whenDraw"]').click();
    assert.ok((await loc('.og-root').boundingBox()).x>600);
    await loc('[data-og-option="0"]').click();
    assert.match(await loc('.og-preview').textContent(),/답장 계속/);
    await loc('[data-say="count"]').click();
    assert.equal(await page.locator('.og-root').count(),1);
    await loc('.og-root input[type="range"]').fill('5');
    assert.match(await loc('.og-preview').innerText(),/5장/);
    const position=page.locator('#page [data-say]').filter({hasText:'인물 좌표 정하기'}).first();
    await position.click();
    await loc('[data-og-option="1"]').click();
    const actor=loc('[data-og-drag]');
    const from=await actor.boundingBox();
    const x=from.x+from.width/2, y=from.y+from.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+42,y-19,{steps:3});
    await page.mouse.up();
    assert.ok((await actor.boundingBox()).x>from.x+30);
    await loc('[data-og-close]').click();
    await page.setViewportSize({width:375,height:700});
    await loc('[data-say="whenDraw"]').click();
    const mobile=await loc('.og-root').boundingBox();
    assert.ok(mobile.y>0 && Math.abs(mobile.y+mobile.height-700)<2);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.og-root').count(),0);
    assert.deepEqual(await page.evaluate(()=>[calls,JSON.stringify(api.V)===before]),[[],true]);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
