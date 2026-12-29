import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'esbuild';

test('home prompt notification shares the reset action and stays on the version row', async () => {
  const browser = await chromium.launch(process.platform === 'win32' ? {channel:'msedge'} : {});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL('docs/ui-2.0-shell.html').href);
    await page.evaluate(()=>{
      HOOKS.real=true;
      HOOKS.status=()=>[['','그림 · ComfyUI','link']];
      HOOKS.perms=()=>({bad:true});
      HOOKS.version=()=>({text:'2.4.0',fresh:true});
      HOOKS.act=name=>{window.chipAction=name;return true;};
      go('home');
    });
    for(const width of [1280,485,455,430,390,375,360,320]){
      await page.setViewportSize({width,height:800});
      const result=await page.evaluate(()=>{
        HOOKS.hasPromptUpdate=()=>false;redraw();
        const ver=document.querySelector('.verchip'), perm=document.querySelector('.permchip');
        const row=ver.parentElement, height=row.offsetHeight, y=ver.offsetTop;
        ver.focus();
        const absent=!row.querySelector('.promptchip')?.offsetWidth;
        HOOKS.hasPromptUpdate=()=>true;redraw();
        const chip=row.querySelector('.promptchip');
        if(!chip?.offsetWidth)return {visible:false};
        const visible=[...row.children].filter(n=>n.offsetWidth);
        return {visible:true,absent, stable:ver===document.activeElement && y===ver.offsetTop && row.offsetHeight===height,
          aligned:visible.every(n=>n.getBoundingClientRect().top===ver.getBoundingClientRect().top && n.offsetHeight===ver.offsetHeight),
          // The alert dots intentionally overhang by 2px. The buttons and labels must fit.
          fits:visible.every(n=>{
            const rect=n.getBoundingClientRect(), bounds=row.getBoundingClientRect();
            const text=document.createRange();text.selectNodeContents(n);
            return rect.left>=bounds.left && rect.right<=bounds.right && text.getBoundingClientRect().width<=rect.width;
          }),
          dot:getComputedStyle(chip,'::after').width===getComputedStyle(ver,'::after').width,
          order:chip.nextElementSibling===perm && perm.nextElementSibling===ver};
      });
      assert.deepEqual(result,{visible:true,absent:true,stable:true,aligned:true,fits:true,dot:true,order:true},'width '+width);
      await page.locator('.promptchip').click({timeout:2000});
      assert.equal(await page.evaluate(()=>window.chipAction),'초기값으로 되돌리기');
    }
  } finally {await browser.close();}
});

test('home keeps focus and tile height, asset grid scrolls independently and confirms before reading', async () => {
  const script = await build({ stdin: { contents: "export * from './src/ui2/assets'; export {write} from './src/ui2/store';", resolveDir: process.cwd(), loader: 'ts' },
    bundle:true, write:false, format:'iife', globalName:'assetsTest', loader:{'.txt':'text'}, logLevel:'silent' });
  const browser = await chromium.launch(process.platform === 'win32' ? {channel:'msedge'} : {});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:1100}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.goto(pathToFileURL('docs/ui-2.0-shell.html').href);
    await page.addScriptTag({content:script.outputFiles[0].text});
    const home = await page.evaluate(() => {
      HOOKS.real = true;
      HOOKS.version = () => ({text:'2.3.3',fresh:false});
      go('home');
      const v = document.querySelector('.verchip'), t = document.querySelector('.tiles.home .tile');
      v.focus();
      const h = t.offsetHeight;
      HOOKS.version = () => ({text:'2.3.3',fresh:true});
      HOOKS.sum = () => '26개';
      HOOKS.quota = () => ({v5:51,anlas:'42'});
      redraw();
      return [v === document.activeElement, t.isConnected, t.offsetHeight === h, h, v.classList.contains('fresh'), t.querySelector('span').textContent];
    });
    assert.deepEqual(home,[true,true,true,150,true,'26개']);
    await page.setViewportSize({width:390,height:740});
    await page.evaluate(async () => {
      window.reads = []; window.calls = [];
      const names = ['Black_Mage_default','Harin_school_uniform_happy','Harin_school_uniform_angry','Harin_casual_smile', ...Array.from({length:2000},(_,i) => 'User' + i + '_default')];
      window.risuai = {
        getCurrentCharacterIndex: () => 0, getCharacterFromIndex: () => ({additionalAssets:names.map((n,i)=>[n,'img'+i])}),
        getDatabase: () => ({}),
        readImage: key => { reads.push(key); return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='; }
      };
      const a = assetsTest;
      a.openAssets({hint:'선택',pick: async item => calls.push(item.key),many: async items => calls.push(items.map(x=>x.asset.key))});
      Object.assign(HOOKS, {below:s=>s.key==='assets'?a.assetsBelow(V['find:assets']||''):undefined, mountAssets:a.mountAssets,
        act:name=>a.assetsAct(name,()=>{}),closed:a.closeAssets});
      V.astChar = '1';
      openSheet('assets');
      await a.loadAssets(redraw);
    });
    const port = page.locator('.asset-window'), tiles = page.locator('[data-asset]');
    await page.waitForFunction(()=>reads.length>0);
    assert.ok(await page.evaluate(()=>reads.length < 48 && !reads.includes('img2003')));
    assert.ok(await port.evaluate(e=>e.clientHeight>100 && e.scrollHeight>10000));
    await page.evaluate(()=>Promise.all(document.querySelector('#sheet').getAnimations().map(a=>a.finished)));
    const firstY = (await page.locator('.asset-search').boundingBox()).y;
    await port.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await page.waitForFunction(()=>reads.includes('img2003'));
    assert.ok(await tiles.count()<48);
    assert.equal((await page.locator('.asset-search').boundingBox()).y,firstY);
    await page.locator('[data-asset="img2003"]').click();
    await page.locator('[data-asset="img2002"]').click();
    assert.equal(await page.locator('[data-asset].on').count(),1);
    await page.getByRole('button',{name:'취소',exact:true}).click();
    assert.equal(await page.locator('[data-asset].on').count(),0);
    assert.deepEqual(await page.evaluate(()=>calls),[]);
    await page.getByRole('button',{name:'고급 정렬'}).click();
    await page.locator('[data-filter="person"]').selectOption('Black_Mage');
    await page.locator('[data-asset="img0"]').click();
    await page.locator('[data-act="에셋 만들기"]').click();
    await page.waitForFunction(()=>calls.length===1);
    assert.deepEqual(await page.evaluate(()=>calls),['img0']);
    await page.evaluate(async()=>{await assetsTest.write('ast:many',true);redraw();});
    await page.locator('[data-filter="person"]').selectOption('Harin');
    await page.locator('[data-filter="outfit"]').selectOption('school_uniform');
    await page.locator('[data-asset="img1"]').click();
    await page.locator('[data-asset="img2"]').click();
    assert.equal(await tiles.count(),2);
    assert.deepEqual(await page.locator('[data-asset] b').allTextContents(), ['angry','happy']);
    assert.equal(await page.locator('[data-asset].on').count(),2);
    await page.locator('[data-act="에셋 만들기"]').click();
    await page.waitForFunction(()=>calls.length===2);
    assert.deepEqual(await page.evaluate(()=>calls[1]),['img1','img2']);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
