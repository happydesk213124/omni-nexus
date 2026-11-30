import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const bundled = await build({ entryPoints: ['src/settings-ux/tab-html.ts'], bundle: true, write: false, format: 'iife', globalName: 'SettingsTabs' });
const cssModule = await build({ entryPoints: ['src/settings-ux/preview-css.ts'], bundle: true, write: false, format: 'iife', globalName: 'SettingsCss' });
const pack = JSON.parse(await readFile('src/settings-ux/preview-panes.json', 'utf8'));
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><head></head><body></body></html>');
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  await page.addScriptTag({ content: cssModule.outputFiles[0].text });
  const modelsModule = await build({ entryPoints:['src/settings-ux/model-bindings.ts'], bundle:true, write:false, format:'iife', globalName:'SettingsModels' });
  await page.addScriptTag({content:modelsModule.outputFiles[0].text});
  for (const viewport of [{width:1440,height:900},{width:375,height:812},{width:812,height:375}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => {
      document.head.insertAdjacentHTML('beforeend','<style id="comfy-test-css">'+SettingsCss.previewCss+'</style>');
      document.documentElement.classList.add('nx-ux-on');
      document.body.innerHTML='<div id="nx-shell" class="nx-ux"><main id="nx-main">'+SettingsTabs.tabHtml('models','<textarea id="nx-comfy-workflow">saved workflow draft</textarea>')+'</main></div>';
      globalThis.__OMNI_SETTINGS_ACTIONS__={config:()=>({nai:{backend:'comfy'}}),save:async()=>{throw new Error('help must not save settings');}};
      SettingsModels.bindModels(); SettingsModels.bindModels();
    });
    await page.locator('#nx-comfy-help-open').click();
    assert.equal(await page.locator('#nx-comfy-help').evaluate(el=>el.open),true);
    const layout=await page.locator('#nx-comfy-help').evaluate(el=>{
      const box=el.getBoundingClientRect(),close=el.querySelector('button').getBoundingClientRect(),css=getComputedStyle(el);
      return {fits:box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight,scrolls:el.scrollHeight>el.clientHeight,closeVisible:close.top>=box.top && close.bottom<=box.bottom,color:css.backgroundColor};
    });
    assert.deepEqual(layout,{fits:true,scrolls:true,closeVisible:true,color:'rgb(16, 22, 34)'});
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#nx-comfy-help').evaluate(el=>el.open),false);
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'nx-comfy-help-open');
    await page.locator('#nx-comfy-help-open').click();
    await page.locator('#nx-comfy-help-close').click();
    assert.equal(await page.locator('#nx-comfy-help').evaluate(el=>el.open),false);
    assert.equal(await page.locator('#nx-comfy-workflow').inputValue(),'saved workflow draft');
    await page.evaluate(()=>{delete globalThis.__OMNI_SETTINGS_ACTIONS__;document.documentElement.classList.remove('nx-ux-on');document.getElementById('comfy-test-css')?.remove();});
  }
  await page.setViewportSize({width:1280,height:720});
  const changelog = await page.evaluate(() => {
    const html = '<div class="card"><strong>0.1.2</strong><ul><li>Latest release</li></ul></div><div class="card"><strong>0.1.1</strong><ul><li>Previous release</li></ul></div>';
    document.body.innerHTML = SettingsTabs.tabHtml('changelog', html);
    return { text: document.body.textContent, entries: document.querySelectorAll('#changelog .block').length };
  });
  assert.match(changelog.text, /0\.1\.2[\s\S]*Latest release[\s\S]*0\.1\.1[\s\S]*Previous release/, 'changelog must preserve current and previous release entries');
  assert.equal(changelog.entries, 2);
  assert.doesNotMatch(changelog.text, /선택해도 겹침을 안 붙임|말 끝 단추/);
  const values = await page.evaluate(() => {
    const vendor = '<div id="legacy-parent"><input id="nx-power" type="checkbox"><input id="nx-scroll-hold" type="checkbox" checked><input id="nx-stream-scroll-hold" type="checkbox" checked></div><textarea id="nx-preset-positive">custom &lt;tag&gt;</textarea>';
    document.body.innerHTML = SettingsTabs.tabHtml('dashboard', vendor);
    const power = document.getElementById('nx-power').checked;
    const scroll = document.getElementById('nx-scroll-hold').checked;
    const streamScroll = document.getElementById('nx-stream-scroll-hold')?.checked;
    const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    document.body.innerHTML = SettingsTabs.tabHtml('style_presets', '<textarea id="nx-preset-positive">custom &lt;tag&gt;</textarea><input id="nx-preset-name" value="saved name">');
    const positive=document.getElementById('nx-preset-positive')?.value, name=document.getElementById('nx-preset-name')?.value;
    document.body.innerHTML = SettingsTabs.tabHtml('characters', '<details id="nx-lorefilter"><summary>캐릭터 로어북</summary><button id="nx-lorefilter-rescan">자동채우기</button></details>');
    return { power, scroll, streamScroll, duplicates, positive, name, loreParent:document.getElementById('nx-lorefilter')?.parentElement?.id, loreRescan:document.querySelectorAll('#nx-lorefilter-rescan').length };
  });
  assert.equal(values.power, false, 'unchecked saved value must override preview checked default');
  assert.equal(values.scroll, true, 'checked saved value survives HTML serialization');
  assert.equal(values.streamScroll, true, 'streaming scroll hold sits on the dashboard and keeps its saved value');
  assert.deepEqual(values.duplicates, [], 'one live node per id');
  assert.equal(values.positive, 'custom <tag>');
  assert.equal(values.name, 'saved name');
  assert.equal(values.loreParent,'nx-lorefilter-slot');
  assert.equal(values.loreRescan,1);
  const streamingControls = await page.evaluate(() => {
    document.body.innerHTML = SettingsTabs.tabHtml('dashboard', '<input id="nx-inline-chat" type="checkbox"><input id="nx-persist-chat" type="checkbox">');
    const required = ['nx-inline-chat','nx-persist-chat'].map(id=>{const el=document.getElementById(id);return el.checked && el.disabled;});
    document.body.innerHTML = SettingsTabs.tabHtml('gen_options', '', {card:{omni_helper_prompt:true}});
    const helper=document.getElementById('nx-omni-helper'), keywords=document.getElementById('nx-stream-keywords-on');
    const helperOn=helper.checked, above=!!(helper.compareDocumentPosition(keywords)&Node.DOCUMENT_POSITION_FOLLOWING);
    document.body.innerHTML = SettingsTabs.tabHtml('gen_options', '', {card:{}});
    const helperOff=!document.getElementById('nx-omni-helper').checked;
    document.body.innerHTML = SettingsTabs.tabHtml('prompts', '<textarea id="nx-prompt-char_looks"></textarea>');
    return {required,helperOn,above,helperOff,asset:document.querySelector('#nx-prompt-asset_author_note')?.closest('.block')?.textContent.includes('에셋 태거 작가의 노트'),preprocessReset:document.querySelectorAll('[data-reset-prompt="preprocess"]').length,retired:document.querySelectorAll('#nx-prompt-char_looks,#nx-prompt-autotag,#nx-prompt-asset_tags_inject').length,reset:document.querySelectorAll('[data-reset-prompt="character_common"]').length};
  });
  assert.deepEqual(streamingControls,{required:[true,true],helperOn:true,above:true,helperOff:true,asset:true,preprocessReset:1,retired:0,reset:0});

  const replyLimitControls = await page.evaluate(() => {
    const render = card => {
      document.body.innerHTML = SettingsTabs.tabHtml('dashboard', '<input id="nx-auto-gen-reply" type="checkbox" checked>', {card});
      const auto=document.getElementById('nx-auto-gen-reply'), toggle=document.getElementById('nx-auto-gen-char-limit-on'), input=document.getElementById('nx-auto-gen-char-limit');
      return {on:toggle.checked,value:input.value,type:input.type,below:!!(auto.compareDocumentPosition(toggle)&Node.DOCUMENT_POSITION_FOLLOWING),count:document.querySelectorAll('#nx-auto-gen-char-limit').length};
    };
    return {saved:render({auto_gen_char_limit_enabled:true,auto_gen_char_limit:750}),disabled:render({auto_gen_char_limit_enabled:false,auto_gen_char_limit:750}),legacy:render({})};
  });
  const expectedLimit = (on,value) => ({on,value,type:'number',below:true,count:1});
  assert.deepEqual(replyLimitControls,{saved:expectedLimit(true,'750'),disabled:expectedLimit(false,'750'),legacy:expectedLimit(false,'500')});

  const lineControls=await page.evaluate(()=>{
    document.body.innerHTML=SettingsTabs.tabHtml('gen_options','',{card:{}});
    const values=()=>[document.getElementById('nx-stream-lines-image-min').value,document.getElementById('nx-stream-lines-image-max').value];
    const defaults={on:document.getElementById('nx-stream-lines-on').checked,count:document.getElementById('nx-stream-lines-count').value,images:values()};
    document.body.innerHTML=SettingsTabs.tabHtml('gen_options','',{card:{stream_lines_enabled:true,stream_lines_count:6,stream_lines_image_min:1,stream_lines_image_max:2}});
    return {defaults,on:document.getElementById('nx-stream-lines-on').checked,count:document.getElementById('nx-stream-lines-count').value,images:values(),help:!!document.querySelector('[data-nx-help-id="nx-stream-lines"]'),beta:document.querySelector('label[for="nx-stream-lines-on"] b').textContent};
  });
  assert.deepEqual(lineControls,{defaults:{on:false,count:'30',images:['0','2']},on:true,count:'6',images:['1','2'],help:true,beta:'줄 단위 선행생성(beta)'});

  // Streaming tags: off by default; while on, keywords and line batches grey out
  // (their saved values stay) and "이미지 바로 생성" becomes usable.
  const inlineModule = await build({ entryPoints:['src/settings-ux/inline-tags.ts'], bundle:true, write:false, format:'iife', globalName:'SettingsInline' });
  await page.addScriptTag({content:inlineModule.outputFiles[0].text});
  const inlineControls=await page.evaluate(()=>{
    const read=()=>({on:document.getElementById('nx-stream-inline-on').checked,auto:document.getElementById('nx-stream-inline-autogen').checked,autoDisabled:document.getElementById('nx-stream-inline-autogen').disabled,linesDisabled:document.getElementById('nx-stream-lines-on').disabled,keywordsDisabled:document.getElementById('nx-stream-keywords-on').disabled});
    document.body.innerHTML=SettingsTabs.tabHtml('gen_options','',{card:{}});
    SettingsInline.bindInlineTagToggles();
    const defaults=read();
    const on=document.getElementById('nx-stream-inline-on');on.checked=true;on.dispatchEvent(new Event('change'));
    const turnedOn=read();
    document.body.innerHTML=SettingsTabs.tabHtml('gen_options','',{card:{stream_inline_tags:true,stream_inline_autogen:false,stream_lines_enabled:true}});
    SettingsInline.bindInlineTagToggles();
    return {defaults,turnedOn,saved:{...read(),linesKept:document.getElementById('nx-stream-lines-on').checked},help:!!document.querySelector('[data-nx-help-id="nx-stream-inline"]'),label:document.querySelector('label[for="nx-stream-inline-on"] b').textContent};
  });
  assert.deepEqual(inlineControls,{defaults:{on:false,auto:true,autoDisabled:true,linesDisabled:false,keywordsDisabled:false},
    turnedOn:{on:true,auto:true,autoDisabled:false,linesDisabled:true,keywordsDisabled:true},
    saved:{on:true,auto:false,autoDisabled:false,linesDisabled:true,keywordsDisabled:true,linesKept:true},help:true,label:'Risu 메인 모델 메시지 스트리밍 중에 태그 생성'});

  await mkdir('.test-build/settings-ux', { recursive: true });
  for (const width of [320, 375, 425, 768, 1440, 3440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of ['dashboard', 'gen_options', 'style_presets', 'characters', 'models', 'comic_gen']) {
      await page.evaluate(({ chrome, pane }) => {
        document.documentElement.className = 'nx-ux-on';
        document.head.innerHTML = '<style>' + SettingsCss.previewCss + '</style>';
        document.body.innerHTML = '<div id="nx-shell" class="nx-ux">' + chrome + '</div>';
        document.getElementById('nx-main').innerHTML = pane;
      }, { chrome: pack.chrome, pane: pack.panes[tab] });
      const layout = await page.evaluate(() => {
        const shell = document.getElementById('nx-shell');
        const switches = [...document.querySelectorAll('.sw input')].filter(el => el.getClientRects().length);
        const main = document.getElementById('nx-main');
        return {
          width: shell.getBoundingClientRect().width,
          height: shell.getBoundingClientRect().height,
          mainLeft: main.getBoundingClientRect().left,
          overflow: main.scrollWidth - main.clientWidth,
          switches: switches.map(el => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height, appearance: getComputedStyle(el).appearance })),
          shadow: getComputedStyle(document.querySelector('#nx-tabs button')).boxShadow,
          headerBottom: document.querySelector('.head').getBoundingClientRect().bottom,
          closeBottom: document.getElementById('nx-close').getBoundingClientRect().bottom,
          charActions: [...document.querySelectorAll('#characters .preset-current .actions button')].filter(el=>el.getClientRects().length).map(el=>({top:Math.round(el.getBoundingClientRect().top),clipped:el.scrollWidth>el.clientWidth+1,label:el.textContent.trim()})),
        };
      });
      assert.equal(layout.width, width);
      assert.equal(layout.height, 900);
      if (tab === 'dashboard') {
        const digits = await page.evaluate(() => {
          const input=document.getElementById('nx-auto-gen-char-limit');input.value='9999';
          const style=getComputedStyle(input), canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=style.font;
          return {space:input.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-18,text:ctx.measureText(input.value).width,right:input.getBoundingClientRect().right,rowRight:input.closest('.row').getBoundingClientRect().right};
        });
        assert.ok(digits.space >= digits.text,`four digits must fit without clipping at ${width}px`);
        assert.ok(digits.right <= digits.rowRight,`reply limit stays inside its row at ${width}px`);
      }
      assert.equal(layout.shadow, 'none');
      assert.ok(layout.closeBottom <= layout.headerBottom, `${tab}@${width}: header actions overlap content`);
      if (width <= 768) assert.equal(layout.mainLeft, 0, `${tab}: mobile sidebar must not consume a grid column`);
      assert.ok(layout.overflow <= 1, `${tab}@${width}: horizontal overflow ${layout.overflow}`);
      // Seven buttons cannot share one 320px line; two lines are the budget, and no label may spill into its neighbour.
      if(width===320 && tab==='characters') {
        assert.ok(new Set(layout.charActions.map(b=>b.top)).size<=2,'character action buttons stay within two mobile rows');
        assert.deepEqual(layout.charActions.filter(b=>b.clipped).map(b=>b.label),[],'character action labels fit their buttons');
      }
      if (width <= 768 && tab === 'dashboard') {
        const mobile = await page.evaluate(() => {
          const nav = document.getElementById('nx-tabs');
          const hidden = getComputedStyle(nav).display === 'none';
          document.documentElement.classList.add('nx-nav-open');
          const visible = nav.getBoundingClientRect().width > 100 && getComputedStyle(nav).display !== 'none';
          document.documentElement.classList.remove('nx-nav-open');
          return {hidden,visible,brandHidden:getComputedStyle(document.querySelector('.head-brand')).display === 'none'};
        });
        assert.deepEqual(mobile, {hidden:true,visible:true,brandHidden:true});
      }
      for (const sw of layout.switches) {
        assert.ok(sw.width >= 36 && sw.height >= 22, `${tab}: switch must retain dimensions`);
        assert.equal(sw.appearance, 'none');
      }
      if (tab === 'dashboard' && [320, 1440].includes(width)) await page.screenshot({ path: `.test-build/settings-ux/dashboard-${width}.png` });
    }
  }
  const assetPickerBundle = await build({entryPoints:['src/settings-ux/asset-picker.ts'],bundle:true,write:false,format:'iife',globalName:'AssetPicker'});
  const searchClearBundle = await build({entryPoints:['src/settings-ux/search-clear.ts'],bundle:true,write:false,format:'iife',globalName:'SearchClear'});
  await page.addScriptTag({content:assetPickerBundle.outputFiles[0].text});
  await page.addScriptTag({content:searchClearBundle.outputFiles[0].text});
  const vendorCss = (await readFile('vendor/inlay-nexus-ui.js','utf8')).match(/\.explorer-lightbox\{[\s\S]*?\.explorer-lightbox \.lb-bar \.ex-mobile-select.active\{[^}]*\}/)[0];
  for (const width of [320,1440]) {
    await page.setViewportSize({width,height:900});
    const result=await page.evaluate(async ({chrome,vendorCss})=>{
      document.head.innerHTML='<style>'+vendorCss+'\n'+SettingsCss.previewCss+'</style>';
      document.body.innerHTML='<div id="nx-shell" class="nx-ux">'+chrome+'<div class="risu-pick open"><div class="risu-pick-head">캐릭터</div><div class="risu-pick-tiles" id="nx-risu-pick-tiles"></div></div></div>';
      const tiles=document.getElementById('nx-risu-pick-tiles');
      const src='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="3000"></svg>');
      tiles.innerHTML=Array.from({length:40},(_,i)=>`<button class="risu-tile"><img src="${src}"><span>Character ${i}</span></button>`).join('');
      const measure=(grid,columns)=>{const nodes=[...grid.children];const a=nodes[0].getBoundingClientRect(),b=nodes[columns].getBoundingClientRect();return {gap:b.top-a.bottom,square:Math.abs(a.width-a.height),scroll:grid.scrollHeight>grid.clientHeight};};
      const bots=measure(tiles,2);
      SearchClear.installSearchClear();
      globalThis.risuai={getCurrentCharacterIndex:async()=>0,getDatabase:async()=>({characters:[{chaId:'bot',additionalAssets:Array.from({length:40},(_,i)=>['Asset '+i,'file/'+i])}],modules:[],enabledModules:[]}),readImage:async()=>src};
      const card=document.createElement('div');document.body.append(card);
      await AssetPicker.pickCharacterAsset(card);
      const dialog=document.querySelector('dialog');const assets=measure(dialog.firstElementChild.lastElementChild,3);
      assets.headerHeight=dialog.firstElementChild.lastElementChild.getBoundingClientRect().top-dialog.getBoundingClientRect().top;
      dialog.close();dialog.remove();
      const lb=document.createElement('div');lb.id='nx-explorer-lightbox';lb.className='explorer-lightbox show';
      lb.innerHTML='<div class="lb-stage"><img></div><div class="lb-bar"><button>◀</button><span data-lb-meta>1/40</span><button>▶</button><button>즐겨찾기</button><button>수정</button><button>닫기</button></div>';
      document.getElementById('nx-shell').append(lb);
      const positions=[];
      for(const [w,h] of [[832,1216],[1216,832],[1024,1024]]) {
        lb.querySelector('img').src='data:image/svg+xml;base64,'+btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"></svg>`);
        await lb.querySelector('img').decode();
        const r=lb.querySelector('.lb-bar').getBoundingClientRect(),stage=lb.querySelector('.lb-stage').getBoundingClientRect(),img=lb.querySelector('img').getBoundingClientRect();
        positions.push({top:r.top,bottom:r.bottom,cx:img.x+img.width/2-(stage.x+stage.width/2),cy:img.y+img.height/2-(stage.y+stage.height/2)});
      }
      return {bots,assets,positions};
    },{chrome:pack.chrome,vendorCss});
    for(const grid of [result.bots,result.assets]) {assert.ok(grid.gap>=7,`picker rows overlap @${width}: ${JSON.stringify(grid)}`);assert.ok(grid.square<=1);assert.equal(grid.scroll,true);}
    assert.ok(result.assets.headerHeight<220,`asset toolbar consumes the list @${width}: ${result.assets.headerHeight}`);
    assert.ok(result.positions.every(p=>p.top===result.positions[0].top && p.bottom<=900 && Math.abs(p.cx)<1 && Math.abs(p.cy)<1),`lightbox geometry changes @${width}`);
  }
  const full = await readFile('dist/omninexus.js', 'utf8');
  assert.equal(full.split('  await Qa();').length, 2, 'test boot seam must match exactly once');
  await page.goto('about:blank');
  await page.evaluate(() => {
    const kv = new Map();
    let character={chaId:'ux-character',name:'UX',globalLore:[],chats:[{id:'ux-chat',message:[]}]}, modules=[];
    globalThis.risuai = {
      pluginStorage: {getItem: async k => kv.get(k), setItem: async (k,v) => kv.set(k,v), removeItem: async k => kv.delete(k)},
      getArgument: async () => '', getDatabase: async () => ({characters:[structuredClone(character)], modules:structuredClone(modules)}),
      setDatabase:async db=>{if(db.modules)modules=structuredClone(db.modules);},
      getCharacterFromIndex:async()=>structuredClone(character),setCharacterToIndex:async(_i,c)=>{character=structuredClone(c);},
      getChatFromIndex:async()=>structuredClone(character.chats[0]),
      getCurrentCharacterIndex: async () => 0, getCurrentChatIndex: async () => 0,
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addScriptTag({ type: 'module', content: full.replace('  await Qa();', `
    await le();
    t.uiOpen = true;
    globalThis.uxTestRuntime = {t, paint:P, flush:flushSettingsSave, readCharacters:oe, paintExplorerWindow, openExplorerLightbox};
    await P();
  `) });
  await page.waitForFunction(() => !!globalThis.uxTestRuntime);
  for (const tab of ['dashboard','gen_options','comic_gen','style_presets','characters','models','prompts','debug']) {
    await page.evaluate(async tab => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab=tab; await paint(); }, tab);
    const live = await page.evaluate(() => {
      const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);
      return {duplicates:ids.filter((id,i)=>ids.indexOf(id)!==i), pane:!!document.querySelector('#nx-main .pane'), shadow:getComputedStyle(document.querySelector('#nx-tabs button')).boxShadow};
    });
    assert.deepEqual(live.duplicates, [], `${tab}: duplicate mounted ids`);
    assert.ok(live.pane, `${tab}: preview pane missing`);
    assert.equal(live.shadow,'none');
    if (tab === 'dashboard') {
      assert.equal(await page.locator('#nx-tts-exclusions,#nx-tts-exclude-text').count(),0,'TTS options are not on the illustration dashboard');
      assert.equal(await page.locator('#nx-tabs .nx-nav-label').allTextContents().then(t=>t.join('|')),'만들기|그림에 쓰는 것|소리에 쓰는 것|그 밖에');
      // The home's twelve places, three to a row; the curation slot serves five of them (data-sound-page picks the
      // page, data-open-panel the list a place opens on) and two more pages reached through a place's chips.
      assert.deepEqual(await page.locator('#nx-tabs > [data-area]').evaluateAll(n=>n.map(b=>b.dataset.title)),['그림','소리','옴니 뷰어','캐릭터','스타일','프롬프트','목소리','음악','효과음','갤러리','API 연결','관리']);
      assert.deepEqual(await page.locator('#nx-tabs [data-nx-tab="curation"]').evaluateAll(n=>n.map(b=>b.dataset.title)),['소리','옴니 뷰어','목소리','음악','효과음','TTS 캐릭터','TTS·BGM·JEV 모델 설정']);
      assert.deepEqual(await page.locator('#nx-tabs [data-nx-tab="curation"]').evaluateAll(n=>n.map(b=>b.dataset.soundPage)),['tts','asset','tts','sound','sound','people','models']);
      assert.deepEqual(await page.locator('#nx-tabs > [data-area][data-open-panel]').evaluateAll(n=>n.map(b=>b.dataset.openPanel)),['tts-voices','sound-bgm','sound-sfx']);
    }
    if (tab === 'models') {
      await page.locator('[data-backend="comfy"]').click();
      await page.locator('#nx-comfy-help-open').click();
      assert.equal(await page.locator('#nx-comfy-help').evaluate(el=>el.open),true,'built plugin must bind the help button');
      await page.screenshot({path:'.test-build/settings-ux/comfy-help.png'});
      await page.locator('#nx-comfy-help-close').click();
      await page.locator('[data-backend="nai"]').click();
    }
    if (tab === 'comic_gen') {
      const weight = page.locator('#nx-comic-character-weight');
      assert.equal(await weight.evaluate(el => el.tagName), 'TEXTAREA');
      for (const value of ['0.4', '0.3', '0.2', '0.1', '0', '0.6', '0.7', '0.5']) {
        await weight.fill(value);
        await weight.dispatchEvent('change');
        await page.evaluate(() => globalThis.uxTestRuntime.flush());
        assert.equal(await page.evaluate(() => globalThis.uxTestRuntime.t.backendSettings.card.comic_closeup_character_weight), Number(value));
        await page.evaluate(async () => { await globalThis.uxTestRuntime.paint(); });
        assert.equal(await weight.inputValue(), value, 'weight survives a real settings repaint, including zero');
      }
      for (const enabled of [true, false]) {
        const half = page.locator('#nx-comic-character-half');
        assert.equal(await half.isVisible(), true);
        await half.setChecked(enabled);
        await page.evaluate(() => globalThis.uxTestRuntime.flush());
        assert.equal(await page.evaluate(() => globalThis.uxTestRuntime.t.backendSettings.card.comic_closeup_character_half), enabled);
      }
      const toggle = page.locator('#nx-comic-natural-supplement');
      assert.equal(await toggle.isVisible(), true, 'comic natural toggle must be visible');
      for (const enabled of [true, false]) {
        await toggle.setChecked(enabled);
        await page.evaluate(() => globalThis.uxTestRuntime.flush());
        assert.equal(await page.evaluate(() => globalThis.uxTestRuntime.t.backendSettings.card.comic_natural_supplement), enabled);
      }
    }
  }
  // The five entries share one slot: moving between them must move the mark and the title too,
  // even when the vendor does not repaint (the slot is already open).
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); });
  const marked = () => page.evaluate(() => [[...document.querySelectorAll('#nx-tabs > [data-on]')].map(b => b.dataset.title), document.getElementById('nx-version-line')?.textContent]);
  const shown = () => page.evaluate(() => [document.querySelector('#tts-settings-root')?.dataset.soundPage, [...document.querySelectorAll('#tts-settings-root section.panel')].filter(p => !p.hidden).map(p => p.id)]);
  // The vendor opens the slot on pointerdown and paints at once; that first paint is already the chosen place (no flash of another).
  await page.locator('#nx-tabs > [data-area="viewer"]').dispatchEvent('pointerdown');
  await page.waitForFunction(() => document.querySelector('#nx-main')?.getAttribute('data-nx-ux-tab') === 'curation', null, { timeout: 3000 });
  assert.deepEqual(await marked(), [['옴니 뷰어'], '옴니 뷰어'], 'pointerdown alone already opens the chosen place');
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); });
  assert.deepEqual(await marked(), [['관리'], '관리'], 'the dashboard opened by itself is 관리');
  assert.equal(await page.locator('#nx-area-chips button').allTextContents().then(t => t.join('|')), '화면|백업 · 문제 해결|업데이트', "a place with several pages shows them as chips");
  assert.equal(await page.locator('#nx-main #nx-auto-gen-reply').isVisible(), true, 'a tab opened by itself (not through a place) shows all of its rows');
  await page.locator('#nx-tabs > [data-area="manage"]').click();
  await page.waitForFunction(() => document.querySelector('#nx-main')?.getAttribute('data-nx-area') === 'manage', null, { timeout: 3000 });
  assert.equal(await page.locator('#nx-main #nx-auto-gen-reply').isVisible(), false, '관리, once chosen, does not show the rows 그림 owns');
  assert.equal(await page.locator('#nx-main #nx-progress-toast').isVisible(), true);
  // Five places share the one slot. Each marks only itself, names itself in the header, and opens on its own list,
  // also when the slot is already open and the vendor does not repaint.
  for (const [place, label, soundPage, panel] of [['sound','소리','tts','tts-settings'],['voices','목소리','tts','tts-voices'],['bgm','음악','sound','sound-bgm'],['sfx','효과음','sound','sound-sfx'],['viewer','옴니 뷰어','asset','emo-viewer'],['sound','소리','tts','tts-settings'],['bgm','음악','sound','sound-bgm']]) {
    await page.locator(`#nx-tabs > [data-area="${place}"]`).click();
    await page.waitForFunction(([soundPage, panel]) => document.querySelector('#tts-settings-root')?.dataset.soundPage === soundPage && !document.getElementById(panel)?.hidden, [soundPage, panel], { timeout: 3000 }).catch(() => {});
    assert.deepEqual(await marked(), [[label], label], `${place}: only the open place is marked`);
    assert.deepEqual(await shown(), [soundPage, [panel]], `${place}: opens on its own panel`);
    if (place === 'voices') {
      // A tap inside the page (on the open panel; with TTS off its controls are disabled) is no choice from the menu.
      await page.locator('#tts-voices').dispatchEvent('click');
      await page.waitForTimeout(150);
      assert.deepEqual((await shown())[1], ['tts-voices'], 'a tap inside the page leaves its open tab alone');
    }
  }
  // 그림 is three of the vendor's tabs; its second chip is the dashboard, showing only what 그림 owns.
  await page.locator('#nx-tabs > [data-area="draw"]').click();
  await page.waitForFunction(() => document.querySelector('#nx-main')?.getAttribute('data-nx-ux-tab') === 'gen_options', null, { timeout: 3000 });
  assert.equal(await page.locator('#nx-area-chips button').allTextContents().then(t => t.join('|')), '생성 옵션|자동 · 참고 · 저장|만화');
  assert.equal(await page.locator('#nx-main #nx-llm-tag-cal').isVisible(), false, '그림 does not show the rows 프롬프트 owns');
  await page.locator('#nx-area-chips button').nth(1).click();
  await page.waitForFunction(() => document.querySelector('#nx-main')?.getAttribute('data-nx-ux-tab') === 'dashboard', null, { timeout: 3000 });
  assert.deepEqual(await marked(), [['그림'], '그림'], 'the dashboard reached from 그림 stays 그림');
  assert.equal(await page.locator('#nx-main #nx-auto-gen-reply').isVisible(), true);
  assert.equal(await page.locator('#nx-main #nx-progress-toast').isVisible(), false, 'and hides what 관리 owns');
  assert.equal(await page.locator('#nx-area-chips button[aria-pressed="true"]').textContent(), '자동 · 참고 · 저장');
  // 캐릭터's second chip is TTS 캐릭터: the sound slot opened on its 캐릭터 tab, still under 캐릭터.
  await page.locator('#nx-tabs > [data-area="chars"]').click();
  await page.waitForFunction(() => document.querySelector('#nx-main')?.getAttribute('data-nx-ux-tab') === 'characters', null, { timeout: 3000 });
  await page.locator('#nx-area-chips button').nth(1).click();
  await page.waitForFunction(() => document.querySelector('#tts-settings-root')?.dataset.soundPage === 'people' && !document.getElementById('tts-characters')?.hidden, null, { timeout: 3000 }).catch(() => {});
  assert.deepEqual(await marked(), [['캐릭터'], '캐릭터']);
  assert.deepEqual(await shown(), ['people', ['tts-characters']]);
  // ⚡ 빠른 설정, left of 🔍: one window over the settings, the same size at every step, applied into the settings it asked about.
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); });
  const headButtons = await page.evaluate(() => [...document.querySelectorAll('#nx-shell .head-actions > button')].map(b => b.id));
  assert.equal(headButtons.indexOf('nx-quick-setup'), headButtons.indexOf('nx-search-toggle') - 1, '⚡ 빠른 설정 left of 🔍: ' + headButtons);
  assert.equal(await page.locator('.nx-qs').count(), 0, 'an automated browser gets no first-run sheet');
  // What the sheet writes is put back after: the checks below expect the settings as they were.
  const beforeSheet = await page.evaluate(() => { const s = globalThis.uxTestRuntime.t.backendSettings; return JSON.parse(JSON.stringify({ card: s.card, llm: { source: s.llm?.source } })); });
  const sheetStep = () => page.evaluate(() => document.querySelector('.nx-qs-steps')?.textContent || '');
  const qsPress = async selector => { await page.locator(`.nx-qs ${selector}`).first().click(); };
  // The window's box, read at every step: it once grew and shrank with each one.
  const sheetSizes = [];
  const sheetSize = async label => { const b = await page.locator('.nx-qs-card').boundingBox(); sheetSizes.push([label, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]); };
  await page.locator('#nx-quick-setup').click();
  await page.waitForSelector('.nx-qs .nx-qs-feats');
  assert.match(await sheetStep(), /^1 \/ \d · 무엇을 쓸까요/);
  await sheetSize('features');
  // It opens on the settings as they are (earlier checks switched comics on): pressed only where off. BGM and
  // effects are asked apart, and switched on here so the 소리 step is there to walk through.
  for (const feature of ['image', 'comic', 'sfx']) if (await page.locator(`.nx-qs [data-qs-feature="${feature}"]`).getAttribute('aria-pressed') !== 'true') await qsPress(`[data-qs-feature="${feature}"]`);
  assert.equal(await page.locator('.nx-qs [data-qs-feature="bgm"]').count(), 1, 'BGM on its own');
  assert.match(await sheetStep(), /^1 \/ 6/, 'pictures and sound wanted: all six steps');
  assert.equal(await page.locator('.nx-qs-step:not(:disabled)').count(), 6);
  await sheetSize('features, more on');
  await qsPress('[data-qs="next"]');
  // 그림: the tagging choice says what it is like (the community modules); 퀄리티 향상 shows what it costs.
  assert.match(await sheetStep(), /^2 \/ 6 · 그림/);
  assert.match(await page.locator('.nx-qs-body').textContent(), /그림삽화·아르곤 삽화모듈 같은 방식/);
  assert.match(await page.locator('.nx-qs-body').textContent(), /약 [\d,]+ 토큰 더 씀/);
  await page.locator('.nx-qs-body').evaluate(node => { node.scrollTop = 120; });
  await qsPress('[data-qs-choice="comicShare"][data-value="100"]');
  await qsPress('[data-qs-choice="images"][data-value="4"]');
  assert.equal(await page.locator('.nx-qs-body').evaluate(node => node.scrollTop), 120, 'a choice keeps the pane where it was scrolled');
  await sheetSize('draw');
  await qsPress('[data-qs="next"]');
  assert.match(await sheetStep(), /^3 \/ 6 · 소리/);
  await qsPress('[data-qs-choice="sfxMatcher"][data-value="embedding-only"]');
  await sheetSize('sound');
  await qsPress('[data-qs="next"]');
  // 모델: 직접 asks for a model name; the rail jumps anywhere.
  assert.match(await sheetStep(), /^4 \/ 6 · 모델/);
  await qsPress('[data-qs-choice="helper"][data-value="custom"]');
  assert.equal(await page.locator('.nx-qs [data-qs-text="helperModel"]').count(), 1);
  await sheetSize('models');
  await qsPress('[data-qs-step="keys"]');
  // API 키: only the keys the answers call for; a key is typed, shown with 👁, and told when it looks unlike one.
  assert.match(await sheetStep(), /^5 \/ 6 · API 키/);
  const routerCard = page.locator('.nx-qs [data-qs-keycard="routerKey"]');
  assert.match(await routerCard.locator('.nx-qs-key-head small').textContent(), /보조 모델.*임베딩/, 'what the key is for');
  const routerField = page.locator('.nx-qs [data-qs-key="routerKey"]');
  await routerField.fill(' or-probe\n');
  assert.equal(await routerField.inputValue(), 'or-probe', 'a pasted space or line break is dropped');
  assert.equal(await routerCard.getAttribute('data-state'), 'typed');
  assert.match(await routerCard.locator('.nx-qs-status').textContent(), /형식이 달라 보여요.*sk-or-/);
  assert.equal(await routerField.evaluate(node => node === document.activeElement), true, 'typing never takes the field away');
  assert.equal(await routerField.getAttribute('type'), 'password');
  await qsPress('[data-qs="reveal"][data-for="routerKey"]');
  assert.equal(await routerField.getAttribute('type'), 'text', '👁 shows the key');
  await sheetSize('keys');
  // Back to 모델 by the rail: with Risu's helper model and effects no longer by 임베딩만, OpenRouter is not asked for.
  await qsPress('[data-qs-step="models"]');
  await qsPress('[data-qs-choice="helper"][data-value="aux"]');
  // A new install picks voices by the embedding (it needs the OpenRouter key): 안 씀 here, or the key is still called for.
  await qsPress('[data-qs-choice="picker"][data-value="off"]');
  await qsPress('[data-qs-step="sound"]');
  await qsPress('[data-qs-choice="sfxMatcher"][data-value="auto"]');
  await qsPress('[data-qs-step="keys"]');
  assert.equal(await page.locator('.nx-qs .nx-qs-more [data-qs-keycard="routerKey"]').count(), 1, 'a key not called for sits folded under 지금은 안 쓰는 키');
  assert.equal(await page.locator('.nx-qs [data-qs-key="routerKey"]').inputValue(), 'or-probe', 'and keeps what was typed');
  await page.locator('.nx-qs [data-qs-key="routerKey"]').fill('');
  await qsPress('[data-qs="next"]');
  assert.match(await sheetStep(), /^6 \/ 6 · 확인/);
  assert.match(await page.locator('.nx-qs-review').textContent(), /만화 비율100%/);
  assert.ok(await page.locator('.nx-qs-review [data-changed]').count() >= 1, 'what differs from the settings is marked');
  await sheetSize('review');
  await qsPress('[data-qs="apply"]');
  await page.waitForFunction(() => /완료/.test(document.querySelector('.nx-qs-steps')?.textContent || ''), null, { timeout: 8000 });
  await sheetSize('done');
  assert.equal(new Set(sheetSizes.map(row => row.slice(1).join(','))).size, 1, 'one size from the first step to the last: ' + JSON.stringify(sheetSizes));
  assert.deepEqual(await page.evaluate(() => { const c = globalThis.uxTestRuntime.t.backendSettings.card; return [c.comic_gen, c.comic_gen_ratio, c.image_min, c.image_max, c.stream_inline_tags]; }), ['on', 100, 3, 4, true]);
  await qsPress('[data-qs="close"]');
  assert.equal(await page.locator('.nx-qs').count(), 0);
  // On a phone it is the whole screen, at every step.
  await page.setViewportSize({ width: 375, height: 760 });
  await page.locator('#nx-quick-setup').click();
  await page.waitForSelector('.nx-qs .nx-qs-feats');
  for (const label of ['features', 'next']) {
    const sheetBox = await page.locator('.nx-qs-card').boundingBox();
    assert.ok(sheetBox.x <= 0.5 && Math.abs(sheetBox.width - 375) <= 1 && Math.abs(sheetBox.height - 760) <= 1, `full screen on a phone (${label}): ` + JSON.stringify(sheetBox));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'nothing wider than the phone');
    if (label === 'features') await qsPress('[data-qs="next"]');
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.nx-qs').count(), 0, 'Esc closes it');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(async before => { await globalThis.__OMNI_SETTINGS_ACTIONS__.save(before); }, beforeSheet);
  await page.evaluate(async () => {
    await globalThis.__OMNI_SETTINGS_ACTIONS__.save({card:{presets:[{id:'rename-probe',name:'Before rename',positive:'probe',negative:''}],active_preset_id:'rename-probe'}});
    const {t,paint}=globalThis.uxTestRuntime;t.uiTab='style_presets';await paint();
    globalThis.renamePresetTile=document.querySelector('[data-preset-select="rename-probe"]');
    globalThis.renamePresetList=document.getElementById('nx-preset-chips');
  });
  await page.locator('#nx-preset-edit-btn').click();
  await page.locator('#nx-preset-name').fill('Renamed immediately');
  assert.equal(await page.locator('[data-preset-select="rename-probe"] [data-preset-label]').textContent(),'Renamed immediately');
  await page.evaluate(()=>globalThis.uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>globalThis.renamePresetTile===document.querySelector('[data-preset-select="rename-probe"]')
    && globalThis.renamePresetList===document.getElementById('nx-preset-chips')),true,'preset autosave must preserve mounted tiles');
  assert.equal(await page.evaluate(()=>globalThis.uxTestRuntime.t.backendSettings.card.presets.find(p=>p.id==='rename-probe')?.name),'Renamed immediately');
  await page.locator('#nx-preset-sheet-close').click();
  for (const [tab,id] of [['style_presets','nx-preset-search'],['characters','nx-char-search'],['style_presets','nx-preset-search']]) {
    await page.evaluate(async tab=>{const {t,paint}=globalThis.uxTestRuntime;t.uiTab=tab;await paint();},tab);
    await page.locator('#'+id).fill('no matching entry');
    const clear=page.locator('.nx-search-wrap').filter({has:page.locator('#'+id)}).getByRole('button',{name:'검색어 지우기'});
    assert.equal(await clear.isVisible(),true,`${tab}: clear button visible after typing`);
    await clear.click();
    assert.equal(await page.locator('#'+id).inputValue(),'');
    assert.equal(await clear.isVisible(),true,`${tab}: empty search keeps its clear button`);
    assert.equal(await clear.isDisabled(),true);
    assert.equal(await page.locator('#'+id).evaluate(el=>el===document.activeElement),true);
  }
  await page.evaluate(async () => {
    const {t,paint}=globalThis.uxTestRuntime;
    await globalThis.__OMNI_SETTINGS_ACTIONS__.save({card:{...t.backendSettings.card, secondary_preset_id:'rename-probe'}});
    t.uiTab='style_presets';await paint();
  });
  assert.equal(await page.locator('[data-preset-select="rename-probe"].second').count(),1,'secondary preset tile keeps its green mark');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('[data-preset-select="rename-probe"].second')).outlineColor),'rgb(20, 158, 97)');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('[data-preset-select="rename-probe"].second'),'::after').content),'"적용 중 · 2순위"');
  await page.locator('#nx-preset-more').click();
  await page.locator('#nx-preset-second').click();
  await page.waitForFunction(()=>!globalThis.uxTestRuntime.t.backendSettings.card.secondary_preset_id);
  assert.equal(await page.locator('[data-preset-select="rename-probe"].second').count(),0,'unsetting secondary clears the mark without reopening settings');
  await page.locator('#nx-preset-more').click();
  await page.locator('#nx-preset-second').click();
  await page.waitForFunction(()=>globalThis.uxTestRuntime.t.backendSettings.card.secondary_preset_id==='rename-probe');
  assert.equal(await page.locator('[data-preset-select="rename-probe"].second').count(),1,'setting secondary marks the tile without reopening settings');
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); });
  // 전역 캐릭터는 현재 페르소나만 sits right under UserInfo and saves as it is pressed: no save button on the way.
  const personaOnly=page.locator('#nx-userinfo-persona-only');
  assert.equal(await personaOnly.evaluate(el=>el.closest('.row')?.previousElementSibling?.querySelector('input')?.id),'nx-userinfo');
  assert.equal(await personaOnly.isChecked(),false,'off to begin with');
  const personaSaved=()=>page.evaluate(()=>uxTestRuntime.t.backendSettings.card.user_info_persona_only);
  const personaBecomes=async value=>{for(let i=0;i<40&&await personaSaved()!==value;i++)await page.waitForTimeout(50);assert.equal(await personaSaved(),value,'the switch reached the saved settings');};
  await personaOnly.setChecked(true);
  await personaBecomes(true);
  await page.evaluate(async()=>{const {t,paint}=uxTestRuntime;t.uiTab='gen_options';await paint();t.uiTab='dashboard';await paint();});
  assert.equal(await personaOnly.isChecked(),true,'back on the tab, it still shows on');
  await personaOnly.setChecked(false);
  await personaBecomes(false);
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
  await page.locator('#nx-nai-auto-upscale').setChecked(true);
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.nai_auto_upscale),true);
  // 🆙 버튼 방식 is the option bar right under that toggle: three ways, PNG 원본 by default.
  const upscaleMode=page.locator('#nx-upscale-button-mode');
  assert.equal(await page.locator('#nx-nai-auto-upscale').evaluate(el=>el.closest('.row')?.nextElementSibling?.querySelector('select')?.id),'nx-upscale-button-mode');
  assert.deepEqual(await upscaleMode.evaluate(el=>[...el.options].map(o=>o.value)),['original','upscale','upscale_webp']);
  assert.equal(await upscaleMode.inputValue(),'original');
  await upscaleMode.selectOption('upscale_webp');
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.upscale_button_mode),'upscale_webp');
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-upscale-button-mode').inputValue(),'upscale_webp','survives a repaint');
  // 블록 괄호 (스트리밍 태그): five pairs, [[ ]] by default; the one chosen is saved and survives a repaint.
  const bracket=page.locator('#nx-stream-tag-bracket');
  assert.deepEqual(await bracket.evaluate(el=>[...el.options].map(o=>o.value)),['square','math','percent','dollar','at']);
  assert.equal(await bracket.inputValue(),'square');
  await bracket.selectOption('math');
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.stream_tag_bracket),'math');
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-stream-tag-bracket').inputValue(),'math','survives a repaint');
  // 구도에 맞는 태그만: starts off; switched on, it is saved and survives a repaint. (POV 손만 was a switch beside it:
  // it is how POV works now, and has no control.)
  assert.equal(await page.locator('#nx-pov-hands-only').count(),0);
  for(const [id,key] of [['nx-frame-tags','frame_tags']]){
    assert.equal(await page.locator('#'+id).isChecked(),false,id+' starts off');
    await page.locator(`label[data-nx-help-id="${id}"]`).click();
    await page.evaluate(()=>uxTestRuntime.flush());
    assert.equal(await page.evaluate(k=>uxTestRuntime.t.backendSettings.card[k],key),true,key+' is saved');
    await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
    assert.equal(await page.locator('#'+id).isChecked(),true,id+' survives a repaint');
  }
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
  const quality=page.locator('#nx-image-webp-quality');
  await quality.fill('73'); await quality.dispatchEvent('change');
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.image_webp_quality),73);
  // WebP 메타데이터 쓰기 then 원본으로 저장 sit right under the quality, save, and survive a repaint.
  assert.deepEqual(await page.locator('#nx-image-webp-quality').evaluate(el=>{const a=el.closest('.row')?.nextElementSibling;return [a?.querySelector('input')?.id,a?.nextElementSibling?.querySelector('input')?.id];}),['nx-image-webp-metadata','nx-image-png-original']);
  const webpMeta=page.locator('#nx-image-webp-metadata');
  assert.equal(await webpMeta.isChecked(),true,'on by default');
  await webpMeta.setChecked(false);
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.image_webp_metadata),false);
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-image-webp-metadata').isChecked(),false);
  const pngOriginal=page.locator('#nx-image-png-original');
  assert.equal(await pngOriginal.isChecked(),false,'off by default');
  await pngOriginal.setChecked(true);
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.image_png_original),true);
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-image-png-original').isChecked(),true);
  // 박제는 PNG 원본 sits right under 원본으로 저장, saves, and survives a repaint.
  assert.equal(await page.locator('#nx-image-png-original').evaluate(el=>el.closest('.row')?.nextElementSibling?.querySelector('input')?.id),'nx-image-png-bake');
  const pngBake=page.locator('#nx-image-png-bake');
  assert.equal(await pngBake.isChecked(),false,'off by default');
  await pngBake.setChecked(true);
  await page.evaluate(()=>uxTestRuntime.flush());
  assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.image_png_bake),true);
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-image-png-bake').isChecked(),true);
  // 플로팅 태그 right under 플로팅 뷰어, 바로가기툴 접어두기 right under 채팅안에 바로가기툴 추가: off at first, saved, kept on a repaint.
  for (const [after,id,key] of [['nx-floating-viewer','nx-floating-tag','floating_tag_bar'],['nx-inline-msg-fan','nx-inline-msg-fan-fold','inline_msg_fan_folded']]) {
    assert.equal(await page.locator('#'+after).evaluate(el=>el.closest('.row')?.nextElementSibling?.querySelector('input')?.id),id);
    assert.equal(await page.locator('#'+id).isChecked(),false,`${id}: off by default`);
    await page.locator('#'+id).setChecked(true);
    await page.evaluate(()=>uxTestRuntime.flush());
    assert.equal(await page.evaluate(k=>uxTestRuntime.t.backendSettings.card[k],key),true,`${key} saved`);
    await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
    assert.equal(await page.locator('#'+id).isChecked(),true,`${id}: survives a repaint`);
    await page.locator('#'+id).setChecked(false);
    await page.evaluate(()=>uxTestRuntime.flush());
    assert.equal(await page.evaluate(k=>uxTestRuntime.t.backendSettings.card[k],key),false);
  }
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
  assert.equal(await page.locator('#nx-nai-auto-upscale').isChecked(),true);
  // 생성 장수: Image Min and Max in one row, − + 1~3 − + as the floating viewer's; a step the chat's rule, then saved.
  {
    const row=page.locator('.nx-count-row');
    assert.equal(await row.count(),1);
    assert.equal(await row.locator('#nx-min').count()+await row.locator('#nx-max').count(),2,'both numbers in the one row');
    assert.deepEqual(await row.locator('.nx-count').evaluate(el=>[...el.children].map(n=>n.matches('.nx-count-range')?'range':n.textContent)),['−','+','range','−','+']);
    const tops=await row.locator('.nx-count > *').evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top+n.getBoundingClientRect().height/2)));
    assert.equal(new Set(tops).size,1,'one line');
    const label=await row.locator('.row-text b').boundingBox(),group=await row.locator('.nx-count').boundingBox();
    assert.ok(Math.abs((label.y+label.height/2)-(group.y+group.height/2))<group.height/2,'beside its label, not under it');
    const min=page.locator('#nx-min'),max=page.locator('#nx-max');
    await min.fill('1'); await max.fill('3');
    await row.getByRole('button',{name:'최대 늘리기'}).click();
    assert.equal(await max.inputValue(),'4');
    await row.getByRole('button',{name:'최소 줄이기'}).click();
    assert.equal(await min.inputValue(),'1','never under one');
    for (let i=0;i<4;i++) await row.getByRole('button',{name:'최소 늘리기'}).click();
    assert.deepEqual([await min.inputValue(),await max.inputValue()],['4','4'],'the least stops at the most');
    await row.getByRole('button',{name:'최대 줄이기'}).click();
    assert.equal(await max.inputValue(),'4','the most stops at the least');
    await page.evaluate(()=>uxTestRuntime.flush());
    assert.deepEqual(await page.evaluate(()=>[uxTestRuntime.t.backendSettings.card.image_min,uxTestRuntime.t.backendSettings.card.image_max]),[4,4]);
    await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();uxTestRuntime.t.uiTab='gen_options';await uxTestRuntime.paint();});
    assert.deepEqual([await page.locator('#nx-min').inputValue(),await page.locator('#nx-max').inputValue()],['4','4'],'survives a repaint');
    await page.locator('#nx-min').fill('1'); await page.locator('#nx-max').fill('3');
    await page.evaluate(()=>uxTestRuntime.flush());
  }
  const locationWeight = page.locator('#nx-location-tag-weight');
  assert.equal(await locationWeight.inputValue(), '1');
  for (const value of ['0.5', '0', '2', '1']) {
    await locationWeight.fill(value);
    await page.evaluate(()=>uxTestRuntime.flush());
    assert.equal(await page.evaluate(()=>uxTestRuntime.t.backendSettings.card.location_tag_weight), Number(value));
    await page.evaluate(async()=>{const {t,paint}=uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='gen_options';await paint();});
    assert.equal(await locationWeight.inputValue(), value, 'location weight survives tab changes');
  }
  const preset = page.locator('#nx-llm-guardrail-preset');
  await locationWeight.locator('..').screenshot({path:'.test-build/settings-ux/location-weight.png'});
  assert.deepEqual(await preset.locator('option').evaluateAll(rows=>rows.map(row=>row.value)),['none','auto','gemini','deepseek','glm']);
  assert.equal(await preset.inputValue(),'none','fresh settings start without a preset');
  assert.equal(await page.locator('#nx-llm-reverse-bar').isDisabled(),false);
  assert.equal(await page.locator('#nx-llm-tag-cal').isDisabled(),false);
  assert.ok(await preset.evaluate(el=>!!(el.compareDocumentPosition(document.getElementById('nx-llm-reverse-bar'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  for(const [family,reverse,disabled] of [['gemini','memo',false],['deepseek','off',true],['glm','authority',true],['auto','authority',false],['none','authority',false]]) {
    if(family==='gemini')await page.locator('#nx-llm-tag-cal').setChecked(true);
    await preset.selectOption(family);await page.evaluate(()=>uxTestRuntime.flush());
    assert.equal(await page.locator('#nx-llm-reverse-bar').inputValue(),reverse);
    assert.equal(await page.locator('#nx-llm-tag-cal').isDisabled(),disabled);
    assert.equal(await page.locator('#nx-llm-reverse-bar').isDisabled(),!['none','auto'].includes(family));
    assert.equal(await page.locator('#nx-llm-tag-cal').isChecked(),family==='gemini');
    const saved=await page.evaluate(()=>uxTestRuntime.t.backendSettings.card);
    assert.equal(saved.llm_guardrail_preset,family);
    await page.evaluate(()=>uxTestRuntime.paint());
    assert.equal(await page.locator('#nx-llm-guardrail-preset').inputValue(),family,'preset restores on repaint');
  }
  await page.locator('#nx-llm-reverse-bar').selectOption('memo');
  await page.locator('#nx-llm-tag-cal').setChecked(true);
  await page.evaluate(()=>uxTestRuntime.flush());
  await page.evaluate(()=>uxTestRuntime.paint());
  assert.equal(await page.locator('#nx-llm-guardrail-preset').inputValue(),'none');
  assert.equal(await page.locator('#nx-llm-reverse-bar').inputValue(),'memo','none preserves manual reverse-bar on repaint');
  assert.equal(await page.locator('#nx-llm-tag-cal').isChecked(),true,'none preserves manual tag-cal on repaint');
  await page.evaluate(async()=>{uxTestRuntime.t.uiTab='dashboard';await uxTestRuntime.paint();});
  const previous = await page.locator('#nx-scroll-hold').isChecked();
  await page.locator('#nx-scroll-hold').setChecked(!previous);
  await page.evaluate(async () => { await globalThis.uxTestRuntime.flush(); });
  await page.waitForFunction(expected => globalThis.uxTestRuntime.t.backendSettings.card.scroll_hold === expected, !previous);
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='models'; await paint(); t.uiTab='dashboard'; await paint(); });
  assert.equal(await page.locator('#nx-scroll-hold').isChecked(), !previous, 'real checkbox persists through tab remount');
  for (const on of [true,false]) {
    await page.locator('#nx-stream-scroll-hold').setChecked(on);
    await page.evaluate(async () => { await globalThis.uxTestRuntime.flush(); });
    await page.waitForFunction(expected => globalThis.uxTestRuntime.t.backendSettings.card.stream_scroll_hold === expected, on);
    await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='models'; await paint(); t.uiTab='dashboard'; await paint(); });
    assert.equal(await page.locator('#nx-stream-scroll-hold').isChecked(), on, '스트리밍 스크롤 붙잡기 saves and persists through tab remount');
  }
  for (const checked of [true,false]) {
    await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='gen_options';await paint();});
    for(const id of ['nx-appearance','nx-llm-json-retry','nx-llm-tag-cal','nx-preprocess','nx-stream-keywords-on','nx-stream-lines-on']) await page.locator('#'+id).setChecked(checked);
    await page.evaluate(()=>globalThis.uxTestRuntime.flush());
    await page.evaluate(async()=>{const {t,paint}=globalThis.uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='gen_options';await paint();});
    for(const id of ['nx-appearance','nx-llm-json-retry','nx-llm-tag-cal','nx-preprocess','nx-stream-keywords-on','nx-stream-lines-on']) assert.equal(await page.locator('#'+id).isChecked(),checked,`${id}: moved habit restores persisted value`);
  }
  // Streaming tags: the switch must reach the backend, which is what the request hook reads.
  for (const checked of [true,false]) {
    await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='gen_options';await paint();});
    await page.locator('#nx-stream-inline-on').setChecked(checked);
    await page.evaluate(()=>globalThis.uxTestRuntime.flush());
    const backend=await page.evaluate(async()=>(await globalThis.__INLAY_NATIVE__.fetch('/v1/settings',{method:'GET'})).settings.card.stream_inline_tags);
    assert.equal(backend,checked,`streaming tags ${checked?'on':'off'}: the backend settings follow the switch`);
  }
  await page.locator('#nx-stream-lines-count').fill('6');
  await page.evaluate(()=>globalThis.uxTestRuntime.flush());
  await page.waitForFunction(()=>uxTestRuntime.t.backendSettings.card.stream_lines_count===6);
  await page.evaluate(async()=>{const {t,paint}=uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='gen_options';await paint();});
  assert.equal(await page.locator('#nx-stream-lines-count').inputValue(),'6','line count persists when switching away from generation options');
  assert.equal(await page.locator('[data-nx-help-id="nx-stream-lines"]').isVisible(),true);
  for(const [min,max] of [[0,1],[1,2],[0,0]]) {
    await page.locator('#nx-stream-lines-image-min').fill(String(min));
    await page.locator('#nx-stream-lines-image-max').fill(String(max));
    await page.evaluate(()=>globalThis.uxTestRuntime.flush());
    await page.waitForFunction(([min,max])=>uxTestRuntime.t.backendSettings.card.stream_lines_image_min===min && uxTestRuntime.t.backendSettings.card.stream_lines_image_max===max,[min,max]);
    await page.evaluate(async()=>{const {t,paint}=uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='gen_options';await paint();});
    assert.equal(await page.locator('#nx-stream-lines-image-min').inputValue(),String(min));
    assert.equal(await page.locator('#nx-stream-lines-image-max').inputValue(),String(max),'per-line count including zero persists through real save/tab changes');
  }
  // Role-swap is an option bar (off/memo/authority), not a checkbox.
  for (const mode of ['memo','authority','off']) {
    await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='gen_options';await paint();});
    await page.locator('#nx-llm-reverse-bar').selectOption(mode);
    await page.evaluate(()=>globalThis.uxTestRuntime.flush());
    await page.waitForFunction(expected => globalThis.uxTestRuntime.t.backendSettings.card.llm_reverse_bar === expected, mode);
    await page.evaluate(async()=>{const {t,paint}=globalThis.uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='gen_options';await paint();});
    assert.equal(await page.locator('#nx-llm-reverse-bar').inputValue(),mode,`nx-llm-reverse-bar: option bar restores persisted value`);
  }
  await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='gen_options';await paint();});
  assert.equal(await page.locator('#nx-client-direction').count(), 0, 'removed direction field stays absent');
  assert.equal(await page.locator('#nx-client-focus').count(), 0, 'removed focus field stays absent');
  await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='dashboard';await paint();});
  assert.equal(await page.locator('#nx-image-done-sound').count(), 1, 'dashboard exposes image completion sound');
  assert.equal(await page.locator('[data-nx-help-id="nx-image-done-sound"]').isVisible(), true, 'completion sound control is in the active dashboard');
  for(const mode of ['ding','soft','bell','loud','off']) {
    await page.locator('#nx-image-done-sound').selectOption(mode);
    await page.evaluate(()=>globalThis.uxTestRuntime.flush());
    await page.waitForFunction(mode=>{const c=globalThis.uxTestRuntime.t.backendSettings.card;return c.image_done_sound===(mode!=='off')&&(mode==='off'||c.image_done_sound_type===mode);},mode);
    await page.evaluate(async()=>{const {t,paint}=globalThis.uxTestRuntime;t.uiTab='gen_options';await paint();t.uiTab='dashboard';await paint();});
    assert.equal(await page.locator('#nx-image-done-sound').inputValue(),mode,'sound selection survives tab changes');
  }
  await page.locator('#nx-image-done-sound').selectOption('soft');
  await page.locator('#nx-sp-new').click();
  await page.locator('dialog input[name=name]').fill('실제 저장 경로 확인');
  await page.evaluate(()=>{globalThis.uxTestRuntime.t.promptDrafts.author_note='프리셋 저장 직전 작성한 노트';});
  await page.locator('dialog [data-save]').click();
  await page.waitForFunction(()=>document.querySelector('#nx-sp-select option:checked')?.textContent==='실제 저장 경로 확인'&&!document.querySelector('#nx-sp-new').disabled);
  const savedPresetId=await page.locator('#nx-sp-select').inputValue();
  const savedPreset=await page.evaluate(async id=>JSON.parse((await globalThis.__OMNI_SETTINGS_ACTIONS__.request('/v1/settings-presets/export?id='+encodeURIComponent(id))).json),savedPresetId);
  assert.equal(savedPreset.settings.card.image_done_sound,true,'preset save flushes pending dashboard edits');
  assert.equal(savedPreset.settings.card.image_done_sound_type,'soft');
  assert.equal(savedPreset.prompts.author_note,'프리셋 저장 직전 작성한 노트','preset save flushes prompt drafts through the real bundle');
  await page.locator('#nx-image-done-sound').selectOption('off');
  await page.evaluate(()=>globalThis.uxTestRuntime.flush());
  assert.equal(await page.locator('#nx-sp-manage,#nx-sp-menu').count(),0);
  assert.equal(await page.locator('#nx-sp-save').count(),1);
  assert.equal(await page.evaluate(async id=>JSON.parse((await globalThis.__OMNI_SETTINGS_ACTIONS__.request('/v1/settings-presets/export?id='+encodeURIComponent(id))).json).settings.card.image_done_sound,savedPresetId),true,'live changes do not overwrite the saved preset');
  await page.locator('#nx-sp-save').click();
  await page.locator('dialog button[value=no]').click();
  await page.waitForFunction(()=>!document.querySelector('dialog'));
  assert.equal(await page.evaluate(async id=>JSON.parse((await globalThis.__OMNI_SETTINGS_ACTIONS__.request('/v1/settings-presets/export?id='+encodeURIComponent(id))).json).settings.card.image_done_sound,savedPresetId),true,'declining overwrite keeps the stored preset');
  await page.evaluate(()=>{globalThis.uxTestRuntime.t.promptDrafts.author_note='덮어쓰기 직전 노트';});
  await page.locator('#nx-sp-save').click();
  await page.locator('dialog button[value=yes]').click();
  await page.waitForFunction(()=>document.querySelector('#nx-sp-status')?.textContent==='‘실제 저장 경로 확인’을 현재 설정으로 저장했습니다.');
  const overwrittenPreset=await page.evaluate(async id=>JSON.parse((await globalThis.__OMNI_SETTINGS_ACTIONS__.request('/v1/settings-presets/export?id='+encodeURIComponent(id))).json),savedPresetId);
  assert.equal(overwrittenPreset.settings.card.image_done_sound,false);
  assert.equal(overwrittenPreset.prompts.author_note,'덮어쓰기 직전 노트','confirmed overwrite flushes prompt drafts in the real bundle');
  for(const nai of [{},{api_keys_v4_configured:1},{api_keys_v5_configured:1},{comfy_workflow_json:'{}'}]) {
    await page.evaluate(async nai=>{const {t,paint}=globalThis.uxTestRuntime;t.backendSettings.nai=nai;await paint();},nai);
    assert.equal(await page.locator('#nx-tabs [data-nx-tab="models"] .alarm').isVisible(),Object.keys(nai).length===0,'any image backend removes preview warning dot');
  }
  await page.evaluate(async()=>{await globalThis.__OMNI_SETTINGS_ACTIONS__.save({});});
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='models'; await paint(); });
  const family5 = await page.locator('#nx-nai-model').inputValue();
  assert.equal(await page.locator('#nx-nai-keys-v5').isVisible(),family5.includes('nai-diffusion-5'));
  assert.equal(await page.locator('#nx-nai-keys-v4').isVisible(),!family5.includes('nai-diffusion-5'));
  await page.locator('#nx-nai-w').fill('960');
  await page.evaluate(() => globalThis.uxTestRuntime.flush());
  await page.waitForFunction(() => globalThis.uxTestRuntime.t.backendSettings.nai.width === 960);
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); t.uiTab='models'; await paint(); });
  assert.equal(await page.locator('#nx-nai-w').inputValue(),'960','models tab autosaves without dashboard DOM');
  await page.locator('[data-llm-role="autotag"]').click();
  await page.locator('#nx-llm-autotag-source').selectOption('custom');
  await page.locator('#nx-llm-autotag-model').fill('omni-autotag-test');
  await page.evaluate(() => globalThis.uxTestRuntime.flush());
  await page.locator('[data-llm-role="main"]').click();
  await page.locator('[data-llm-role="autotag"]').click();
  assert.equal(await page.locator('#nx-llm-autotag-model').inputValue(),'omni-autotag-test');
  await page.locator('[data-llm-role="comic"]').click();
  assert.equal(await page.locator('#nx-llm-comic-source').isVisible(),true);
  // TTS owns its model connection in the independent tab (covered by tts-ui.test).
  assert.equal(await page.locator('[data-llm-role="curator"]').count(),0);
  await page.locator('[data-backend="comfy"]').click();
  assert.equal(await page.locator('#nx-comfy-url').isVisible(),true);
  await page.locator('[data-backend="nai"]').click();
  assert.equal(await page.locator('#nx-comfy-url').isVisible(),false);
  await page.evaluate(async () => {
    await globalThis.__OMNI_SETTINGS_ACTIONS__.save({nai:{model:'nai-diffusion-5-full',width:1088,height:896,steps_v5:21,steps_v4:27,steps:21,sampler_v5:'k_euler',sampler_v4:'k_dpmpp_2m',cfg_scale:5.5,cfg_rescale:0.2,effort_v5:'medium'}});
    await globalThis.uxTestRuntime.paint();
  });
  assert.equal(await page.locator('#nx-nai-steps-v5').inputValue(),'21');
  assert.equal(await page.evaluate(() => globalThis.uxTestRuntime.t.backendSettings.nai.effort_v5),'medium','saved effort reaches UI state');
  assert.equal(await page.locator('#nx-nai-effort-v5').inputValue(),'medium',await page.locator('#nx-nai-effort-v5').evaluate(el=>el.outerHTML));
  await page.locator('[data-backend="comfy"]').click();
  await page.locator('[data-backend="nai"]').click();
  const naiAfterComfy = await page.evaluate(() => globalThis.uxTestRuntime.t.backendSettings.nai);
  for (const [key, value] of Object.entries({model:'nai-diffusion-5-full',width:1088,height:896,steps_v5:21,steps_v4:27,steps:21,sampler_v5:'k_euler',sampler_v4:'k_dpmpp_2m',cfg_scale:5.5,cfg_rescale:0.2,effort_v5:'medium'})) {
    assert.equal(naiAfterComfy[key],value,`Comfy round-trip reset nai.${key}`);
  }
  assert.equal(await page.locator('#nx-nai-effort-v5').inputValue(),'medium');
  // 생성 옵션 has the same Effort: one saved value, whichever tab changes it.
  const showTab=tab=>page.evaluate(async tab=>{const {t,paint}=uxTestRuntime;t.uiTab=tab;await paint();},tab);
  const savedEffort=()=>page.evaluate(()=>uxTestRuntime.t.backendSettings.nai.effort_v5);
  const effortBecomes=async value=>{for(let i=0;i<40&&await savedEffort()!==value;i++)await page.waitForTimeout(50);assert.equal(await savedEffort(),value,'Effort reached the saved settings');};
  await showTab('gen_options');
  const genEffort=page.locator('#nx-gen-effort-v5');
  assert.equal(await genEffort.isVisible(),true,'V5 Full shows Effort in 생성 옵션');
  assert.equal(await genEffort.inputValue(),'medium','it shows what 모델 설정 saved');
  await genEffort.selectOption('high');
  await effortBecomes('high');
  await showTab('models');
  assert.equal(await page.locator('#nx-nai-effort-v5').inputValue(),'high','모델 설정 follows 생성 옵션');
  await page.locator('#nx-nai-effort-v5').selectOption('medium');
  await page.evaluate(()=>globalThis.__OMNI_SETTINGS_ACTIONS__.saveModels());
  await effortBecomes('medium');
  await showTab('gen_options');
  assert.equal(await genEffort.inputValue(),'medium','생성 옵션 follows 모델 설정');
  await page.evaluate(async()=>{await __OMNI_SETTINGS_ACTIONS__.save({nai:{model_v5:'nai-diffusion-5-curated'}});await uxTestRuntime.paint();});
  assert.equal(await genEffort.isVisible(),false,'Curated has no Effort');
  await page.evaluate(async()=>{await __OMNI_SETTINGS_ACTIONS__.save({nai:{model_v5:'nai-diffusion-5-full',backend:'comfy'}});await uxTestRuntime.paint();});
  assert.equal(await genEffort.isVisible(),false,'ComfyUI has no Effort');
  await page.evaluate(async()=>{await __OMNI_SETTINGS_ACTIONS__.save({nai:{backend:'nai'}});await uxTestRuntime.paint();});
  assert.equal(await genEffort.isVisible(),true);
  await showTab('models');
  await page.locator('[data-nai-family="v4"]').click();
  assert.equal(await page.locator('#nx-nai-steps-v4').inputValue(),'27');
  await page.locator('[data-backend="comfy"]').click();
  await page.locator('[data-backend="nai"]').click();
  assert.equal(await page.locator('#nx-nai-steps-v4').inputValue(),'27','NAI4 steps survive Comfy round-trip');
  assert.equal(await page.locator('#nx-nai-steps-v5').inputValue(),'21','NAI5 steps survive Comfy round-trip');
  await page.evaluate(async () => {
    await globalThis.__OMNI_SETTINGS_ACTIONS__.save({nai:{api_keys_v4:['test-v4-key'],api_keys_v5:['test-v5-key']}});
    await globalThis.uxTestRuntime.paint();
  });
  const clearButton=page.getByRole('button',{name:'이 탭 키 모두 지우기'}).filter({visible:true});
  assert.equal(await clearButton.count(),1,JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.textContent.includes('이 탭 키')).map(b=>({html:b.outerHTML,parent:b.parentElement.outerHTML.slice(0,900)})))));
  const deletingV5=(await page.locator('#nx-nai-model').inputValue()).includes('nai-diffusion-5');
  await clearButton.click();
  await page.waitForFunction(v5=> {
    const cfg=globalThis.__OMNI_SETTINGS_ACTIONS__.config().nai;
    return v5 ? !cfg.api_keys_v5_configured && !!cfg.api_keys_v4_configured : !cfg.api_keys_v4_configured && !!cfg.api_keys_v5_configured;
  },deletingV5);
  await page.evaluate(async () => {const {t,paint}=globalThis.uxTestRuntime;t.uiTab='dashboard';await paint();});
  await page.locator('#nx-help-toggle').click();
  await page.locator('#nx-scroll-hold').hover();
  assert.equal(await page.locator('#nx-head-help').isVisible(),true);
  assert.match(await page.locator('#nx-head-help-title').textContent(),/스크롤/);
  await page.locator('#nx-help-toggle').click();
  await page.evaluate(async () => {
    const {t,paint}=globalThis.uxTestRuntime;
    await globalThis.__OMNI_SELECT_CHARACTER_SCOPE__('0');
    t._charsBgRefresh=true;
    t.charCatalog=[{index:0,name:'UX',chats:[{index:0,name:'Chat'}]}];
    t.charactersSession=[{id:'a',name:'Alice',appearance:'blue eyes',attire:'shirt',bottoms:'skirt'},{id:'b',name:'Bob',appearance:'brown eyes'}];
    t.charactersGlobal=[{id:'g',name:'Global',appearance:'green eyes'}];
    t.uiTab='characters'; await paint();
  });
  assert.equal(await page.locator('#nx-char-session-list [data-ux-character-tile]').count(),2);
  assert.equal(await page.locator('#nx-char-global-list').isVisible(),false);
  await page.locator('#nx-char-edit-btn').click();
  await page.evaluate(()=>{globalThis.renameCharacterTile=document.querySelector('[data-ux-character-tile="a"]');});
  await page.locator('#nx-char-edit-name').fill('Alice edited');
  assert.equal(await page.evaluate(() => globalThis.uxTestRuntime.readCharacters('session')[0].name), 'Alice edited');
  assert.equal(await page.locator('[data-ux-character-tile="a"] [data-character-label]').textContent(),'Alice edited');
  await page.evaluate(()=>globalThis.__OMNI_FLUSH_CHARACTERS__());
  assert.equal(await page.evaluate(()=>globalThis.renameCharacterTile===document.querySelector('[data-ux-character-tile="a"]')),true,'character autosave must preserve mounted tiles');
  const characterUiBundle=await build({stdin:{contents:"export {applyCharacterToForm,readCharacterFromForm} from './src/char-command/form'; export {publishCharacterImage} from './src/core/character-ui-events'; export {connectCharacterImages} from './src/settings-ux/reference-progress'; export {registerCharacterPreview} from './src/settings-ux/character-preview-index';",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'iife',globalName:'CharacterUi'});
  await page.addScriptTag({content:characterUiBundle.outputFiles[0].text});
  const refresh=await page.evaluate(()=>{
    const card=document.querySelector('.char-card[data-char-id="a"]');
    const record=CharacterUi.readCharacterFromForm(card,'char',{id:'a'});
    record.costumes=[{name:'default',appearance:'freckles',hair_color:'red hair',attire:'shirt',bottoms:'skirt',accessories:''},{name:'magic',appearance:'[base]',hair_color:'pink hair',attire:'dress',bottoms:'',accessories:'wand'}];record.active_costume=1;
    CharacterUi.applyCharacterToForm(card,'char',record);
    const displayed=document.querySelector('#nx-char-edit-body [data-char-hair-color]').value;
    const selector=card.querySelector('[data-char-costume]');selector.value='0';selector.dispatchEvent(new Event('change',{bubbles:true}));
    selector.value='1';selector.dispatchEvent(new Event('change',{bubbles:true}));
    const roundtrip=CharacterUi.readCharacterFromForm(card,'char',record);
    // This separately compiled helper has its own index, unlike the production
    // bundle where bindCharacterSheet and image events share one module instance.
    CharacterUi.registerCharacterPreview(card,document.querySelector('[data-ux-character-tile="a"]'));
    CharacterUi.connectCharacterImages();
    const uri='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>');
    const scope=card.dataset.charRefScope;
    CharacterUi.publishCharacterImage({scope,id:'a',kind:'example',url:uri,configured:true});
    const example=document.querySelector('[data-ux-character-tile="a"] img')?.src;
    CharacterUi.publishCharacterImage({scope,id:'a',kind:'ref',url:uri+'#ref',configured:true});
    CharacterUi.publishCharacterImage({scope:'other-bot',id:'a',kind:'ref',url:uri+'#wrong',configured:true});
    const ref=document.querySelector('[data-ux-character-tile="a"] img')?.src;
    const editor=document.querySelector('#nx-char-edit-body [data-char-ref-preview] img')?.src;
    CharacterUi.publishCharacterImage({scope,id:'a',kind:'ref',url:'',hash:'',configured:false});
    const fallback=document.querySelector('[data-ux-character-tile="a"] img')?.src;
    return {displayed,costume:roundtrip.costumes[1],example,ref,editor,fallback};
  });
  assert.equal(refresh.displayed,'pink hair','command result refreshes the already-open sheet');
  assert.equal(refresh.costume.hair_color,'pink hair','rebuilt options retain the active reference');
  assert.equal(refresh.costume.appearance,'[base]');assert.equal(refresh.costume.bottoms,'');
  assert.ok(refresh.example?.startsWith('data:image/'));
  assert.ok(refresh.ref?.endsWith('#ref'));assert.equal(refresh.editor,refresh.ref);
  assert.equal(refresh.fallback,refresh.example,'removing reference immediately restores example fallback');
  await page.locator('#nx-char-sheet-close').click();
  assert.equal(await page.locator('#nx-risu-pick').getAttribute('aria-hidden'),'true');
  await page.locator('#nx-char-risu-open').click();
  const currentTile = page.locator('#nx-risu-pick-tiles [data-risu-value="live"]');
  const globalTile = page.locator('#nx-risu-pick-tiles [data-risu-value="__global__"]');
  await currentTile.waitFor({state:'visible'});
  assert.equal(await currentTile.textContent(),'현재 캐릭터 챗');
  assert.deepEqual(await page.locator('#nx-risu-pick-tiles > button').evaluateAll(tiles => tiles.slice(0,2).map(tile=>tile.dataset.risuValue)),['live','__global__']);
  const currentRect = await currentTile.boundingBox(), globalRect = await globalTile.boundingBox();
  assert.ok(currentRect && globalRect, 'both scope tiles must be visible');
  assert.ok(Math.abs(currentRect.width-currentRect.height)<=1 && Math.abs(globalRect.width-globalRect.height)<=1,'scope tiles must be square');
  assert.ok(Math.abs(currentRect.y-globalRect.y)<=1 && globalRect.x>currentRect.x,'scope tiles share the first row');
  assert.equal(await page.locator('#nx-char-scope-bar').isVisible(),false,'separate scope bar stays hidden');
  const botBeforeGlobal = await page.locator('#nx-scope-char').inputValue();
  await globalTile.click();
  assert.equal(await globalTile.getAttribute('aria-pressed'),'true');
  assert.equal(await currentTile.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#nx-risu-pick-tiles .on').count(),1,'exactly one picker tile is selected');
  assert.equal(await page.locator('#nx-scope-char').inputValue(),botBeforeGlobal,'global roster must not change the bot scope');
  assert.equal(await page.locator('#nx-char-global-list').isVisible(),true);
  assert.equal(await page.locator('#nx-char-session-list').isVisible(),false);
  await page.locator('#nx-risu-pick-close').click();
  await page.locator('#nx-char-risu-open').click();
  await globalTile.waitFor({state:'visible'});
  assert.equal(await globalTile.getAttribute('aria-pressed'),'true','global selection survives picker refill');
  assert.equal(await page.locator('#nx-char-global-list').isVisible(),true);
  await currentTile.click();
  await page.waitForFunction(() => document.getElementById('nx-scope-char')?.value === '0' && !document.getElementById('nx-char-session-list')?.hidden);
  assert.equal(await page.locator('#nx-risu-pick').getAttribute('aria-hidden'),'false','scope change retains open picker');
  await currentTile.waitFor({state:'visible'});
  assert.equal(await currentTile.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('[data-risu-value="0"]').getAttribute('aria-pressed'),'true');
  assert.equal(await globalTile.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#nx-risu-pick-tiles .on').count(),1);
  assert.equal(await page.locator('#nx-char-session-list').isVisible(),true);
  assert.equal(await page.locator('#nx-char-global-list').isVisible(),false);
  await page.locator('#nx-risu-pick-close').click();
  await page.locator('#nx-char-risu-open').click();
  await currentTile.waitFor({state:'visible'});
  assert.equal(await currentTile.getAttribute('aria-pressed'),'false','shortcut itself is never selected');
  assert.equal(await page.locator('[data-risu-value="0"]').getAttribute('aria-pressed'),'true','actual bot selection survives picker refill');
  await page.locator('#nx-risu-pick-close').click();
  await page.locator('#nx-char-add-session').click();
  await page.waitForFunction(() => globalThis.uxTestRuntime.t.charactersSession.some(c=>c.name==='New Character'));
  await page.evaluate(async () => { const {t,paint}=globalThis.uxTestRuntime; t.uiTab='dashboard'; await paint(); t.uiTab='characters'; await paint(); });
  assert.ok((await page.locator('#nx-char-session-list').textContent()).includes('New Character'),'new character survives remount');
  const countBeforeDelete = await page.locator('#nx-char-session-list [data-ux-character-tile]').count();
  assert.ok(countBeforeDelete >= 2);
  await page.locator('#nx-char-session-list [data-ux-character-tile]').first().click();
  if (!await page.locator('#nx-char-sheet').evaluate(el=>el.classList.contains('open'))) await page.locator('#nx-char-edit-btn').click();
  const editedName = await page.locator('#nx-char-edit-name').inputValue();
  assert.ok((await page.locator('#nx-char-sheet-close').textContent()).includes(editedName));
  assert.equal(await page.locator('.char-edit-head #nx-char-edit-title').count(),0,'no duplicate editor heading');
  await page.evaluate(async()=>{
    await globalThis.__OMNI_FLUSH_CHARACTERS__();
    globalThis.uxSavedWriter=risuai.setCharacterToIndex;
    risuai.setCharacterToIndex=()=>new Promise((_resolve,reject)=>{globalThis.uxDeleteReject=reject;});
    globalThis.uxAlerts=[];window.alert=text=>uxAlerts.push(String(text));
  });
  await page.locator('#nx-char-edit-body [data-char-delete]').click();
  assert.equal(await page.locator('#nx-char-session-list [data-ux-character-tile]').count(),countBeforeDelete-1,'optimistic deletion must precede the host write');
  await page.waitForFunction(()=>!!globalThis.uxDeleteReject);
  await page.evaluate(()=>uxDeleteReject(new Error('deliberate storage failure')));
  await page.waitForFunction(()=>globalThis.uxAlerts.length>0 && !document.getElementById('nx-char-edit-body').inert);
  assert.equal(await page.locator('#nx-char-session-list [data-ux-character-tile]').count(),countBeforeDelete);
  assert.equal(await page.locator('#nx-char-edit-name').inputValue(),editedName);
  await page.evaluate(()=>{risuai.setCharacterToIndex=globalThis.uxSavedWriter;});
  await page.locator('#nx-char-edit-body [data-char-delete]').click();
  await page.waitForFunction(n=>document.querySelectorAll('#nx-char-session-list [data-ux-character-tile]').length===n,countBeforeDelete-1);
  assert.notEqual(await page.locator('#nx-char-edit-name').inputValue(),editedName,'next character is selected immediately');
  await page.locator('#nx-char-sheet-close').click();
  await page.evaluate(()=>{window.confirm=()=>true;});
  // 전체삭제 is 선택 → 전체 선택 → 삭제.
  await page.locator('#nx-char-select').click();
  await page.locator('#nx-char-select-bar [data-sel="all"]').click();
  await page.locator('#nx-char-select-bar [data-sel="delete"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#nx-char-session-list [data-ux-character-tile]').length===0);
  assert.equal(await page.locator('#nx-char-empty').isVisible(),true);
  await page.evaluate(async()=>{const {t,paint}=uxTestRuntime;t.uiTab='dashboard';await paint();t.uiTab='characters';await paint();});
  assert.equal(await page.locator('#nx-char-session-list [data-ux-character-tile]').count(),0,'deleted records stay deleted after remount');
  assert.deepEqual(errors, [], 'real vendor handlers must mount without runtime errors');
  // Drive the actual runtime, not a static lightbox copy: old body nodes survived P().
  await page.evaluate(async()=>{
    const N=globalThis.__INLAY_NATIVE__;
    globalThis.exReads=0; globalThis.base64Reads=0;
    const src='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="832" height="1216"></svg>');
    N.resolveExplorerThumbUrl=()=>src;
    N.ensureExplorerThumbUrl=async()=>{exReads++;return src;};
    N.ensureImageUrl=async()=>{base64Reads++;throw new Error('unexpected base64 path');};
    globalThis.seedExplorer=async()=>{
      const {t,paint,paintExplorerWindow}=uxTestRuntime;t.uiTab='explorer';t.explorer.loadedAt=Date.now();await paint();
      t.explorer.items=Array.from({length:300},(_,i)=>({id:'ex-'+i,folder_key:'a|chat',character_order:0,asset_order:300-i}));
      t.explorer.folders=[{key:'a|chat',character_id:'a',chat_id:'chat'}];
      t.explorer.folderKey='__all__';t.explorer.folderScroll={};paintExplorerWindow(false);
    };
  });
  for (const width of [320,1440]) {
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>seedExplorer());
    const first=await page.locator('#nx-explorer-grid').evaluate(grid=>({height:grid.clientHeight,parent:grid.parentElement.clientHeight,mounted:grid.querySelectorAll('[data-explorer-id]').length}));
    assert.ok(first.height<=first.parent+1 && first.mounted<100,'viewport must not expand to the whole virtual list');
    await page.locator('#nx-explorer-grid').evaluate(grid=>{grid.scrollTop=grid.scrollHeight;grid.dispatchEvent(new Event('scroll'));});
    await page.waitForFunction(()=>!!document.querySelector('[data-explorer-id="ex-299"]'));
    assert.ok(await page.locator('#nx-explorer-grid [data-explorer-id]').count()<100);
    // A tile: ☆ in its top right over the picture (it lay under it, in a column with ✓, and a tap reached the tile),
    // ✓ in its top left; ☆ pressed is a favourite at once and selects nothing.
    await page.evaluate(()=>{uxTestRuntime.t.explorer.favorites=[];uxTestRuntime.t.explorer.selection=null;return seedExplorer();});
    const tile=await page.locator('[data-explorer-id="ex-0"]').evaluate(card=>{
      const r=card.getBoundingClientRect(),star=card.querySelector('[data-explorer-star]').getBoundingClientRect(),check=card.querySelector('.ex-check').getBoundingClientRect();
      const hit=document.elementFromPoint(star.left+star.width/2,star.top+star.height/2);
      return {card:[r.left,r.top,r.right],star:[star.left,star.top,star.right],check:[check.left,check.top],starOnTop:!!hit?.closest?.('[data-explorer-star]')};
    });
    assert.ok(tile.starOnTop,'☆ lies over the picture, so a tap reaches it: '+JSON.stringify(tile));
    assert.ok(tile.star[2]<=tile.card[2] && tile.card[2]-tile.star[2]<=12 && tile.star[1]-tile.card[1]<=12,'☆ in the tile\'s top right: '+JSON.stringify(tile));
    assert.ok(tile.check[0]-tile.card[0]<=12 && tile.check[1]-tile.card[1]<=12,'✓ in its top left: '+JSON.stringify(tile));
    await page.locator('[data-explorer-id="ex-0"] [data-explorer-star]').click();
    await page.waitForFunction(()=>document.querySelector('[data-explorer-id="ex-0"] [data-explorer-star]')?.classList.contains('is-on'));
    assert.equal(await page.evaluate(()=>uxTestRuntime.t.explorer.favorites.includes('ex-0')),true);
    assert.equal(await page.locator('[data-explorer-id="ex-0"]').evaluate(card=>card.classList.contains('selected')),false,'☆ selects nothing');
    await page.evaluate(()=>seedExplorer());
    await page.locator('[data-explorer-id="ex-0"]').dblclick();
    await page.locator('#nx-explorer-lightbox.show').waitFor({state:'visible',timeout:5000});
    await page.locator('#nx-explorer-lightbox').click({position:{x:2,y:2}});
    assert.equal(await page.locator('#nx-explorer-lightbox.show').count(),0);
    await page.evaluate(()=>seedExplorer());
    await page.locator('[data-explorer-id="ex-0"]').dblclick();
    assert.equal(await page.locator('#nx-explorer-lightbox').count(),1,'repaint must not leave duplicate lightboxes');
    const before=await page.evaluate(()=>({reads:exReads,base64:base64Reads}));
    await page.evaluate(()=>{for(let i=0;i<20;i++){uxTestRuntime.t.explorer.lbPanX=i;uxTestRuntime.t.explorer.lbZoom=2;uxTestRuntime.t._explorerLbPaint();}});
    assert.deepEqual(await page.evaluate(()=>({reads:exReads,base64:base64Reads})),before,'pan/zoom must not reload pixels');
    assert.equal(before.base64,0,'lightbox must reuse original explorer blob');
    await page.evaluate(()=>{uxTestRuntime.t.explorer.favorites=['ex-0'];uxTestRuntime.t._explorerLbPaint();});
    assert.equal(await page.locator('#nx-lb-fav').evaluate(n=>n.classList.contains('active')),true);
    await page.locator('#nx-lb-close').click();
    assert.equal(await page.locator('#nx-explorer-lightbox.show').count(),0);
  }
  const geometry = await build({ stdin: {contents: "export {inrayDisplayOut,spinnerDisplayRegexScript} from './src/domain/inray-display'; export {inlineChatStackStyle,inlineChatSpinnerImgStyle,inlineChatOverlayImgStyle,inlineChatOverlayPhotoStyle} from './src/ui-contract/viewer-core';", resolveDir:process.cwd(),loader:'ts'}, bundle:true,write:false,format:'iife',globalName:'ChatGeometry'});
  await page.goto('about:blank');
  await page.addScriptTag({content:geometry.outputFiles[0].text});
  for (const width of [320,1440]) {
    await page.setViewportSize({width,height:900});
    for (const [w,h] of [[832,1216],[1216,832],[1024,1024]]) for (const scale of [50,100,200]) {
      const dimensions = await page.evaluate(async ({w,h,scale}) => {
        const src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="purple"/></svg>`);
        document.body.style.margin='0';
        const baked = ChatGeometry.inrayDisplayOut(false,scale).replaceAll('$1','test').replace('{{$'+'2}}',src).replaceAll('{{raw::$2}}',src).replaceAll('$3',String(w)).replaceAll('$4',String(h));
        // Match markerBlockHtml: the real placeholder carries its intrinsic dimensions.
        document.body.innerHTML=`<div style="text-align:center"><span data-inlay-inline-stack="1" style="${ChatGeometry.inlineChatStackStyle(scale,{width:w,height:h})}"><img id="spinner-test" src="${src}" style="${ChatGeometry.inlineChatSpinnerImgStyle(scale,{width:w,height:h})}"><span style="${ChatGeometry.inlineChatOverlayImgStyle(true,scale)}"><img id="photo-test" src="${src}" style="${ChatGeometry.inlineChatOverlayPhotoStyle()}"></span></span></div>`+baked;
        const rule=ChatGeometry.spinnerDisplayRegexScript(scale);
        document.body.insertAdjacentHTML('beforeend',`[[@inrayspinner::job_0::${w}::${h}]]`.replace(new RegExp(rule.in,rule.flag),rule.out));
        await Promise.all([...document.images].map(image=>image.decode()));
        const spin=document.getElementById('spinner-test').getBoundingClientRect(), bake=document.querySelector('.inray-shot-img').getBoundingClientRect();
        const persisted=document.querySelector('[data-inray-spinner] svg').getBoundingClientRect();
        return {persisted:{width:persisted.width,height:persisted.height},spin:{width:spin.width,height:spin.height},bake:{width:bake.width,height:bake.height},photo:{width:document.getElementById("photo-test").getBoundingClientRect().width,height:document.getElementById("photo-test").getBoundingClientRect().height}};
      },{w,h,scale});
      assert.ok(Math.abs(dimensions.persisted.width-dimensions.bake.width)<=1 && Math.abs(dimensions.persisted.height-dimensions.bake.height)<=1, `persisted spinner mismatch ${width}/${w}x${h}/${scale}: ${JSON.stringify(dimensions)}`);
      assert.ok(dimensions.photo.width<=dimensions.spin.width+1 && dimensions.photo.height<=dimensions.spin.height+1, "overlay must not exceed spinner bounds");
      assert.ok(Math.abs(dimensions.spin.width-dimensions.bake.width)<=1 && Math.abs(dimensions.spin.height-dimensions.bake.height)<=1, `bake/spinner size mismatch ${width}/${w}x${h}/${scale}`);
    }
  }
  console.log('Settings UX: values, responsive layouts, and real bundle tab mounting passed.');
} finally {
  await browser.close();
}
