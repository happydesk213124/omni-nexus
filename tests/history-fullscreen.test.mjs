import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const source = readFileSync('dist/omninexus.js','utf8');
const section = (start, end) => {
  const at=source.indexOf(start), stop=source.indexOf(end,at);
  assert.ok(at>=0 && stop>at,start);
  return source.slice(at,stop);
};
const inspect = section('nxEnsureInspectSurface = async () => {','findActHit = async');
const opener = section('      const nxOpenAssetInspect = async','      t._nxInspectOpener = nxOpenAssetInspect;') + 't._nxInspectOpener = nxOpenAssetInspect;';
const history = readFileSync('tools/vendor-patches/image-history-runtime.js','utf8');

async function setup(page) {
    await page.addScriptTag({content:readFileSync('node_modules/dompurify/dist/purify.min.js','utf8')});
    await page.evaluate(()=>{
      DOMPurify.addHook('uponSanitizeAttribute',(_n,data)=>{if(data.attrName==='class')data.attrValue=data.attrValue.split(' ').map(v=>v.startsWith('x-risu-')?v:'x-risu-'+v).join(' ');});
      window.risuSanitize=html=>DOMPurify.sanitize(html,{FORCE_BODY:true});
    });
    const ui=await build({entryPoints:['src/ui-contract/viewer-core.ts'],bundle:true,write:false,format:'iife',globalName:'HistoryUi'});
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div x-inlay-inline-shot="shot_r2"><img width="832" height="1216" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'832\' height=\'1216\'%3E%3C/svg%3E"></div>');
    await page.addScriptTag({content:ui.outputFiles[0].text});
    await page.evaluate(({inspect,opener,history})=>{
      class Safe {
        constructor(node){this.node=node;}
        async querySelector(s){const n=this.node.querySelector(s);return n instanceof HTMLElement?new Safe(n):null;}
        async querySelectorAll(s){return [...this.node.querySelectorAll(s)].filter(n=>n instanceof HTMLElement).map(n=>new Safe(n));}
        async setAttribute(k,v){if(!k.startsWith('x-'))throw Error('unsafe attribute');this.node.setAttribute(k,v);}
        async getAttribute(k){if(!k.startsWith('x-'))throw Error('unsafe attribute');return this.node.getAttribute(k);}
        async setStyleAttribute(v){this.node.style.cssText=v;}
        async setStyle(k,v){this.node.style.setProperty(k,v);}
        async setInnerHTML(v){this.node.innerHTML=risuSanitize(v);}
        async setOuterHTML(v){this.node.outerHTML=risuSanitize(v);}
        async setTextContent(v){this.node.textContent=v;}
        async setClassName(v){this.node.className=v;}
        async getOuterHTML(){return this.node.outerHTML;}
        async getBoundingClientRect(){return this.node.getBoundingClientRect();}
        async getParent(){return this.node.parentElement?new Safe(this.node.parentElement):null;}
        async appendChild(n){this.node.appendChild(n.node);}
        async cloneNode(deep){return new Safe(this.node.cloneNode(deep));}
        async remove(){this.node.remove();}
        async scrollIntoView(o){const shot=this.node.getAttribute('x-inlay-inline-shot');if(shot)fixture.scrolled.push(shot);this.node.scrollIntoView(o);}
        // Upstream Risu (#1610): on the element itself; the document wrapper binds to document.
        async addEventListener(kind,fn){(this.node===document.documentElement?document:this.node).addEventListener(kind,event=>{void fn({clientX:event.clientX,clientY:event.clientY,key:event.key});});}
      }
      // Risu answers each call across its bridge, a while later: with hostLag set every call takes that long, and
      // what a press starts is still in flight when the next press lands (as on a phone).
      for(const name of Object.getOwnPropertyNames(Safe.prototype)) {
        if(name==='constructor'||name==='addEventListener')continue;
        const call=Safe.prototype[name];
        Safe.prototype[name]=async function(...args){if(globalThis.hostLag)await new Promise(done=>setTimeout(done,globalThis.hostLag));return call.apply(this,args);};
      }
      globalThis.__INLAY_VIEWER_CORE__=HistoryUi;
      const doc=new Safe(document.documentElement),body=new Safe(document.body),pins=[],actions=[],pixels=[],reads=[],errors=[];
      const src=id=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="832" height="1216"><title>${id}</title><rect width="100%" height="100%" fill="#725a91"/></svg>`);
      globalThis.__INLAY_NATIVE__={ensureImageUrl:async id=>(pixels.push(id),src(id))};
      const t={hostDoc:doc};
      const H=async(_doc,tag,opts={})=>{if(tag==='style')throw Error('standalone stylesheet unavailable');await new Promise(resolve=>setTimeout(resolve,5));const node=new Safe(document.createElement(tag));if(opts.text)await node.setTextContent(opts.text);if(opts.style)await node.setStyleAttribute(opts.style);return node;};
      const K=async(path,opts)=>{
        if(path.endsWith('/pin')){pins.push(path);return {ok:true};}
        if(path.endsWith('/history')){reads.push(path);return {ok:true,cards:['shot_r2','shot_r1','shot'].map(id=>({id,asset_name:`inxshot_${id}.webp`}))};}
        return {};
      };
      const hitEl=async(el,x,y)=>{const r=await el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;};
      // What a step within a message reads: the bubble's tags off the page. Z is the whole character and chat across
      // the host's bridge: asked for a picture's neighbours it held Risu still, so a call to it is counted.
      const Z=async()=>{fixture.chatReads++;return {};};
      const omniDomScope=()=>({own:v=>v,all:async raw=>raw,close:async()=>{}});
      const omniOpeningTag=async node=>{const html=await node.getOuterHTML();return html.slice(0,html.indexOf('>')+1);};
      // The floating viewer's way to a picture in the chat (float-viewer-nav.js): where 크게보기 sends the chat at each
      // step, before the picture is shown, and once more as it closes. revealLag: a chat slow to get there.
      const nxFloatReveal=async(index,id)=>{fixture.order.push('scroll:'+id);if(fixture.revealLag)await new Promise(done=>setTimeout(done,fixture.revealLag));fixture.revealed.push(index+':'+id);return true;};
      const deps={t,H,K,Z,omniDomScope,omniOpeningTag,nxFloatReveal,e:doc,o:body,nxFloatHide:async()=>{},nxFloatPause:async()=>{},nxFloatShow:async()=>{},nxUnwrapSafeNodes:async n=>n,omniRelease:async()=>{},ue:async()=>doc,hitEl,
        nxFloatHtmlAttr:(html,name)=>new RegExp('(?:^|\\s)'+name+'=["\']([^"\']*)["\']','i').exec(html)?.[1]||'',
        h:v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),w:v=>String(v),Ie:card=>card.image_url||'',hidePressFill:async()=>{},y:(...args)=>errors.push(args)};
      const setup=`let inspectOpen=false,actionCard=null,pendingSheetHit=null,inspectGuardUntil=0,inspectZones=[],inspectSheetEl=null;
        let nxInspectSurface=null,nxInspectSurfaceBuild=null,nxInspectShell=null,nxInspectBuild=null,nxInspectImageHtml='',nxInspectMirroredImage=null,nxInspectPaint=Promise.resolve();
        const nxInspectDroppedImages=new WeakSet();let nxPhysical=null,nxInspectOpeningPointer=null;
        const runInspectAction=async(act,card)=>{actions.push([act,card?.id]);if(act==='close'){inspectOpen=false;++t._inspectGen;++t._inspectEpoch;await nxHideInspectQueued();}};`;
      // As the plugin is built: the chat's image history stands outside, and 크게보기's state and code inside a function
      // of their own. What stands outside cannot see that state: evaluated in one scope, as this was, a use of it from
      // outside passed here and threw in Risu (tests/inspect-scope.test.mjs holds the built plugin to the same).
      const api=new Function(...Object.keys(deps),'actions',history+'\nreturn (function(){'+setup+'\nconst '+inspect+'end=null;\n'+opener+`;return {open:nxOpenAssetInspect,hover:omniInspectHistoryHover,state:()=>({id:actionCard?.id,open:inspectOpen}),held:()=>!!t._nxHostInspectOpen,shown:()=>document.querySelector('[x-inray-history-host]')?.parentElement.style.display,wait:()=>t._inspectLoad,openingPress:()=>{nxPhysical={held:new Set()};nxInspectOpeningPointer=nxPhysical;},press:()=>{nxPhysical={held:new Set()};}};})();`)(...Object.values(deps),actions);
      // The shipped pointermove hook shares chat and fullscreen hover handling.
      document.addEventListener('pointermove',event=>{if(t._nxHostInspectOpen&&fixture.hoverEnabled)void api.hover({clientX:event.clientX,clientY:event.clientY});});
      window.fixture={api,pins,actions,pixels,reads,errors,scrolled:[],revealed:[],order:[],revealLag:0,chatReads:0,hoverEnabled:true};
    },{inspect,opener,history});
}

test('shipped fullscreen hides navigation and pin, shows count on hover and highlights actions',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage({viewport:{width:1200,height:900}});
    await setup(page);
    await page.evaluate(()=>fixture.api.open({id:'shot_r2'},'inxshot_shot_r2.webp'));
    await page.evaluate(()=>fixture.api.wait());
    await page.waitForFunction(()=>document.querySelector('[data-inray-history-dots] span')?.textContent==='3/3');
    assert.equal(await page.locator('[data-inray-history-dots] small').textContent(),'↻2');
    assert.equal(await page.locator('[data-inray-active="1"]').count(),1);
    assert.equal(await page.locator('.x-risu-inray-history').count(),1,'overlapping image/cast paints create one history layer');
    assert.equal(await page.getByRole('button',{name:'이전 이미지',exact:true}).count(),0);
    assert.equal(await page.getByRole('button',{name:'다음 이미지',exact:true}).count(),0);
    assert.equal(await page.getByRole('button',{name:'이 이미지 고정',exact:true}).count(),0);
    assert.equal(await page.locator('[data-inray-history-dots]').evaluate(n=>getComputedStyle(n).opacity),'0','fullscreen count stays hidden without image hover even without a stylesheet');
    await page.locator('[x-inray-history-host] img').hover({force:true});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-inray-history-dots]')).opacity==='1');
    const gap=await page.locator('[data-inray-history-dots]').evaluate(n=>n.getBoundingClientRect().top-document.querySelector('[x-inray-history-host] img').getBoundingClientRect().top);
    assert.ok(Math.abs(gap-8)<1,'fullscreen count sits close to the image top');
    await page.mouse.move(0,0);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-inray-history-dots]')).opacity==='0');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(()=>fixture.api.state().id==='shot_r1');
    assert.equal(await page.evaluate(()=>fixture.api.state().open),true);
    await page.waitForFunction(()=>document.querySelector('[data-inray-history-dots] span')?.textContent==='2/3');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(()=>fixture.api.state().id==='shot_r2');
    const labels=await page.locator('button span[data-inray-inspect-action]').allTextContents();
    // ‹ › of the message's pictures are in the bar, not on the picture.
    assert.equal(await page.getByRole('button',{name:'이전 그림',exact:true}).count(),1);
    assert.equal(await page.getByRole('button',{name:'다음 그림',exact:true}).count(),1);
    // ⭐ (이미지 탐색's favourite) stands where 🔃 did: the whole message again is the chat row's.
    assert.deepEqual(labels,['태그 생성','즐겨찾기','리롤','샷 태그','원본','닫기']);
    assert.equal(await page.evaluate(()=>fixture.reads.length),1,'fullscreen navigation caches metadata and loads only the chosen pixels');
    assert.deepEqual(await page.evaluate(()=>fixture.pixels),['shot_r1','shot_r2']);
    for(const [name,act] of [['태그 생성','retag'],['즐겨찾기','fav'],['이 이미지 리롤','reroll'],['샷 태그 수정','base'],['PNG 원본 · 업스케일','upscale']]) {
      const button=page.getByRole('button',{name,exact:true});
      await page.mouse.move(0,0);
      await page.waitForFunction(want=>{const n=[...document.querySelectorAll('button')].find(n=>n.textContent===want);return getComputedStyle(n).backgroundColor==='rgba(0, 0, 0, 0)';},await button.textContent());
      await button.hover();
      await page.waitForFunction(want=>{const n=[...document.querySelectorAll('button')].find(n=>n.textContent===want);return getComputedStyle(n).backgroundColor==='rgba(65, 55, 90, 0.85)';},await button.textContent());
      await button.click();
      await page.waitForFunction(want=>fixture.actions.some(row=>row[0]===want&&row[1]==='shot_r2'),act);
    }
    assert.deepEqual(await page.evaluate(()=>fixture.errors),[]);
    await page.mouse.move(0,0);
    await page.waitForFunction(()=>[...document.querySelectorAll('[data-inray-inspect-action]')].every(n=>['rgba(0, 0, 0, 0)','rgba(251, 191, 36, 0.3)'].includes(getComputedStyle(n.parentElement).backgroundColor)));
    await page.evaluate(()=>{fixture.hoverEnabled=false;const style=document.createElement('style');style.textContent=HistoryUi.imageHistoryCss();document.head.appendChild(style);});
    const cssButton=page.getByRole('button',{name:'태그 생성',exact:true});
    await cssButton.hover();
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-inray-inspect-action]').parentElement).backgroundColor==='rgba(65, 55, 90, 0.85)');
    await page.evaluate(()=>{fixture.hoverEnabled=true;});
    await page.locator('[x-inray-history-host]').hover();
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-inray-history-dots]')).opacity==='1');
    await page.screenshot({path:'.test-build/history-fullscreen-desktop.png'});
    await page.setViewportSize({width:320,height:900});
    await page.evaluate(()=>fixture.api.open({id:'shot_r2'},'inxshot_shot_r2.webp'));
    await page.evaluate(()=>fixture.api.wait());
    await page.locator('[x-inray-history-host] img').hover({force:true});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-inray-history-dots]')).opacity==='1');
    assert.equal(await page.locator('[data-inray-history-layer] button').count(),0,'mobile fullscreen also has no arrows');
    await page.screenshot({path:'.test-build/history-fullscreen-mobile.png'});
    const bounds = await page.locator('button span[role=img]').evaluateAll(nodes=>nodes.map(n=>n.closest('button').getBoundingClientRect()).map(r=>({left:r.left,right:r.right})));
    assert.ok(bounds.every(r=>r.left>=0&&r.right<=320),'all emoji actions fit on mobile');
    await page.getByRole('button',{name:'닫기',exact:true}).click();
    await page.waitForFunction(()=>!fixture.api.state().open);
  } finally {await browser.close();}
});

test('fullscreen backdrop closes on the next press even when the chat gesture listener is inactive',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    for(const mobile of [false,true]) {
      const page=await browser.newPage({viewport:{width:mobile?390:1200,height:900},hasTouch:mobile,isMobile:mobile});
      await setup(page);
      await page.evaluate(()=>{fixture.api.openingPress();return fixture.api.open({id:'shot_r2'},'inxshot_shot_r2.webp');});
      await page.evaluate(()=>fixture.api.wait());
      if(mobile)await page.touchscreen.tap(2,2);else await page.mouse.click(2,2);
      await page.waitForFunction(()=>!fixture.api.state().open,null,{timeout:1000});
      await page.evaluate(()=>{fixture.api.openingPress();return fixture.api.open({id:'shot_r2'},'inxshot_shot_r2.webp');});
      await page.evaluate(()=>fixture.api.wait());
      const image=await page.locator('[x-inray-history-host] img').boundingBox();
      assert.ok(image && image.height>0);
      if(mobile)await page.touchscreen.tap(image.x+image.width/2,image.y+image.height/2);
      else await page.mouse.click(image.x+image.width/2,image.y+image.height/2);
      assert.equal(await page.evaluate(()=>fixture.api.state().open),true,'image pixels keep the viewer open');
      if(mobile)await page.touchscreen.tap(2,2);else await page.mouse.click(2,2);
      await page.waitForFunction(()=>!fixture.api.state().open,null,{timeout:1000});
      assert.deepEqual(await page.evaluate(()=>fixture.errors),[]);
      await page.close();
    }
  }finally{await browser.close();}
});

test('fullscreen steps through the pictures of its own message and no further: ‹ › in the bar, ← →; no part of the picture is a button; a step scrolls the chat to the picture, then shows it',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage({viewport:{width:1200,height:900}});
    await setup(page);
    await chatMessage(page);
    // A ring in the picture's place, counted: a step shows none (the picture on show stays until the other is copied in).
    // And which picture is on show, in the order they came (beside the scrolls: fixture.order).
    await page.evaluate(()=>{fixture.rings=0;let last='';new MutationObserver(()=>{
      if(document.querySelector('[x-inray-history-host] [role=status]'))fixture.rings++;
      const pic=document.querySelector('[x-inray-history-host] img')?.getAttribute('data-pic')||'';
      if(pic&&pic!==last){last=pic;fixture.order.push('picture:'+pic);}
    }).observe(document.body,{childList:true,subtree:true});});
    // Each press is a physical press of its own, as the chat's pointerdown makes it (gesture-repairs.mjs): the surface
    // drops the click of the press that opened it, and a step, which points the surface anew, is not an opening.
    await page.evaluate(()=>document.addEventListener('pointerdown',()=>fixture.api.press(),true));
    const counted=text=>page.waitForFunction(want=>[...document.querySelectorAll('[x-inray-history-host] div')].some(n=>n.textContent===want),text);
    const at=id=>page.waitForFunction(want=>fixture.api.state().id===want&&document.querySelector('[x-inray-history-host] img')?.getAttribute('data-pic')===want,id);
    const prev=page.getByRole('button',{name:'이전 그림',exact:true}), next=page.getByRole('button',{name:'다음 그림',exact:true});
    const faint=(button,want)=>button.evaluate((node,want)=>new Promise(done=>{const ask=()=>(getComputedStyle(node).opacity==='1')!==want?done(true):setTimeout(ask,20);ask();}),want);
    await page.evaluate(()=>fixture.api.open({id:'b'},'inxshot_b.webp'));
    await page.evaluate(()=>fixture.api.wait());
    await counted('2 / 3');
    assert.equal(await page.locator('[x-inray-history-host]').evaluate(n=>/[‹›◀▶]/.test(n.textContent)),false,'no arrow is drawn on the picture');
    // ‹ › stand at the two ends of the bar, over the first and the last button of the row below, and take a finger.
    const [left,right,first,last]=await Promise.all([prev,next,page.getByRole('button',{name:'태그 생성',exact:true}),page.getByRole('button',{name:'닫기',exact:true})].map(one=>one.boundingBox()));
    assert.ok(Math.abs(left.x-first.x)<10 && Math.abs(right.x+right.width-(last.x+last.width))<10,'at the ends: '+JSON.stringify([left,right,first,last]));
    assert.ok(left.y+left.height<=first.y+1 && right.y+right.height<=last.y+1 && Math.abs(left.y-right.y)<1,'in the row above the buttons');
    assert.ok(left.width>=44 && left.height>=44 && right.width>=44 && right.height>=44,'large enough for a finger');
    // The middle one of three: a picture either way, both full.
    await faint(prev,false); await faint(next,false);
    // (The opening itself may turn a ring while the first copy comes: counted from here.)
    await page.evaluate(()=>{fixture.rings=0;fixture.order=[];});

    await page.keyboard.press('ArrowRight');
    await at('c');
    await counted('3 / 3');
    // The chat was taken to the picture first, and the picture shown then.
    assert.deepEqual(await page.evaluate(()=>fixture.order),['scroll:c','picture:c']);
    // It is the chat's own picture, copied in (as at the opening, and as the floating viewer shows one): not a file
    // read back from storage and drawn anew.
    assert.equal(await page.locator('[x-inray-history-host] img').getAttribute('alt'),null);
    // The last of the message: › is faint, and neither it nor → goes on to the next message's picture.
    await faint(next,true); await faint(prev,false);
    await page.keyboard.press('ArrowRight');
    await next.click();
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>fixture.api.state().id),'c');

    // ‹ twice with no wait between: two steps, neither dropped.
    await page.evaluate(()=>fixture.api.wait());
    await prev.click();
    await prev.click();
    await at('a');
    await counted('1 / 3');
    await faint(prev,true); await faint(next,false);
    const order=await page.evaluate(()=>fixture.order);
    assert.ok(order.indexOf('scroll:a')>=0 && order.indexOf('scroll:a')<order.indexOf('picture:a'),'the chat first, then the picture: '+order);
    // The picture's sides are the picture's own: a press there steps nowhere and closes nothing.
    await page.evaluate(()=>fixture.api.wait());
    const image=await page.locator('[x-inray-history-host] img').boundingBox();
    for(const x of [image.x+12,image.x+image.width-12,image.x+image.width/2]) {
      await page.mouse.click(x,image.y+image.height/2);
      await page.waitForTimeout(200);
      assert.deepEqual(await page.evaluate(()=>fixture.api.state()),{id:'a',open:true});
    }
    await next.click();
    await at('b');

    // Nothing was read for any of it: no picture's file, and not the chat (the message's pictures came off its bubble
    // on the page). No ring turned between two pictures.
    assert.deepEqual(await page.evaluate(()=>({pixels:fixture.pixels,chat:fixture.chatReads,rings:fixture.rings,last:fixture.revealed.at(-1)})),{pixels:[],chat:0,rings:0,last:'1:b'});

    // A chat slow to get there: a ring turns in the picture's place meanwhile, and the picture comes after the scroll.
    await page.evaluate(()=>{fixture.revealLag=900;fixture.order=[];});
    await prev.click();
    await page.waitForFunction(()=>!!document.querySelector('[x-inray-history-host] [role=status]'));
    assert.deepEqual(await page.evaluate(()=>[fixture.order,fixture.revealed.at(-1)]),[['scroll:a'],'1:b'],'still on its way through the chat');
    await at('a');
    assert.deepEqual(await page.evaluate(()=>fixture.order),['scroll:a','picture:a']);
    await page.evaluate(()=>{fixture.revealLag=0;});
    await next.click();
    await at('b');

    // A picture the chat has not drawn yet when the scroll gets there (Risu fills one in a moment after its message
    // comes into view): it is waited for, a ring meanwhile. It was looked for once, and said not to be there.
    await page.evaluate(()=>{
      const place=document.querySelector('.risu-chat [x-inlay-inline-shot="c"]'), img=place.querySelector('img');
      img.remove(); setTimeout(()=>place.appendChild(img),1000);
    });
    await next.click();
    await page.waitForFunction(()=>document.querySelector('[x-inray-history-host] [role=status]')?.getAttribute('aria-label')==='이미지 불러오는 중');
    await at('c');
    assert.equal(await page.locator('[x-inray-history-host] [role=status]').count(),0,'the picture, and no words that it was not found');
    await prev.click();
    await at('b');

    // After the steps its buttons still take a press (they went dead, and nothing closed it), on the picture stepped to.
    await page.evaluate(()=>fixture.api.wait());
    await page.getByRole('button',{name:'즐겨찾기',exact:true}).click();
    await page.waitForFunction(()=>fixture.actions.some(row=>row[0]==='fav'&&row[1]==='b'));
    assert.deepEqual(await page.evaluate(()=>fixture.errors),[]);
    await page.getByRole('button',{name:'닫기',exact:true}).click();
    await page.waitForFunction(()=>!fixture.api.state().open&&!fixture.api.held());
    // Closed, the chat is at the picture the reader was last looking at.
    assert.equal(await page.evaluate(()=>fixture.revealed.at(-1)),'1:b');
    // Opened and closed with no step, the chat is left where it is.
    const before=await page.evaluate(()=>fixture.revealed.length);
    await page.evaluate(()=>fixture.api.open({id:'a'},'inxshot_a.webp'));
    await page.evaluate(()=>fixture.api.wait());
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!fixture.api.state().open&&!fixture.api.held());
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>fixture.revealed.length),before);
  } finally {await browser.close();}
});

// One message with three pictures as Risu draws them, and the next message's picture after them.
async function chatMessage(page) {
  await page.evaluate(()=>{
    const picture=document.querySelector('[x-inlay-inline-shot] img').getAttribute('src'), screen=document.createElement('div');
    screen.className='default-chat-screen';
    // data-pic: which of them a copy on show in 크게보기 is (the copy keeps the chat picture's own attributes).
    const shot=id=>'<div x-inlay-inline-shot="'+id+'"><img data-pic="'+id+'" width="83" height="121" src="'+picture+'"></div>';
    screen.innerHTML='<div class="risu-chat" data-chat-index="1">'+['a','b','c'].map(shot).join('')+'</div><div class="risu-chat" data-chat-index="2">'+shot('d')+'</div>';
    for(const node of screen.querySelectorAll('[x-inlay-inline-shot]'))node.setAttribute('data-inlay-inline-shot',node.getAttribute('x-inlay-inline-shot'));
    document.body.appendChild(screen);
  });
}

test('on a phone, the host answering late: a tap on ‹ › steps, and every button still takes a tap after it',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await setup(page);
    await chatMessage(page);
    // The chat's pictures fit the phone's width, as Risu draws them (else the page is laid out as wide as a picture).
    await page.addStyleTag({content:'body{margin:0}[x-inlay-inline-shot]>img{max-width:100%;height:auto}'});
    const at=id=>page.waitForFunction(want=>fixture.api.state().id===want&&!!document.querySelector('[x-inray-history-host] img'),id,{timeout:5000});
    const side=dir=>page.getByRole('button',{name:dir<0?'이전 그림':'다음 그림',exact:true}).tap();
    // No chat press is heard while it is open (the chat's listener stands aside): the surface's own press is all there is.
    await page.evaluate(()=>{globalThis.hostLag=25;fixture.api.openingPress();return fixture.api.open({id:'b'},'inxshot_b.webp');});
    await page.evaluate(()=>fixture.api.wait());
    await at('b');
    await side(1);
    await at('c');
    await page.getByRole('button',{name:'닫기',exact:true}).tap();
    await page.waitForFunction(()=>!fixture.api.state().open&&!fixture.api.held(),null,{timeout:5000});
    // The chat went to the picture at the step, and is there as it closes.
    assert.deepEqual(await page.evaluate(()=>[...new Set(fixture.revealed)]),['1:c']);

    // Two taps with no wait between, the first as soon as the picture is up (before it was measured or its message
    // read); then a button at once, a step, and 닫기 at once.
    await page.evaluate(()=>{fixture.api.openingPress();return fixture.api.open({id:'c'},'inxshot_c.webp');});
    await page.waitForFunction(()=>!!document.querySelector('[x-inray-history-host] img'),null,{timeout:5000});
    await side(-1);
    await side(-1);
    await at('a');
    await page.getByRole('button',{name:'즐겨찾기',exact:true}).tap();
    await page.waitForFunction(()=>fixture.actions.some(row=>row[0]==='fav'&&row[1]==='a'),null,{timeout:5000});
    await side(1);
    await page.getByRole('button',{name:'닫기',exact:true}).tap();
    await page.waitForFunction(()=>!fixture.api.state().open&&!fixture.api.held(),null,{timeout:5000});

    // A host too slow to hand the copy over in time: a ring turns in the picture's place, then the picture comes.
    await page.evaluate(()=>{fixture.api.openingPress();return fixture.api.open({id:'a'},'inxshot_a.webp');});
    await page.evaluate(()=>fixture.api.wait());
    await at('a');
    await page.waitForFunction(()=>[...document.querySelectorAll('[x-inray-history-host] div')].some(n=>n.textContent==='1 / 3'),null,{timeout:5000});
    await page.evaluate(()=>{globalThis.hostLag=260;});
    await side(1);
    await page.waitForFunction(()=>!!document.querySelector('[x-inray-history-host] [role=status]'),null,{timeout:8000});
    await page.evaluate(()=>{globalThis.hostLag=10;});
    await at('b');
    await page.waitForFunction(()=>!document.querySelector('[x-inray-history-host] [role=status]'),null,{timeout:8000});
    assert.deepEqual(await page.evaluate(()=>fixture.errors),[]);
  } finally {await browser.close();}
});
