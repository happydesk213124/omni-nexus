import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const streamSource=readFileSync(new URL('../tools/vendor-patches/stream-runtime.js',import.meta.url),'utf8');
const scrollSource=readFileSync(new URL('../tools/vendor-patches/scroll-runtime.js',import.meta.url),'utf8');
// The opening-tag reader the viewer shares with the scroll holds (a shallow copy's HTML).
const streamHelpers=streamSource.slice(streamSource.indexOf('async function omniRelease'),streamSource.indexOf('let omniObserverWork'))
  +scrollSource.slice(scrollSource.indexOf('let omniShallowTags=true;'),scrollSource.indexOf('const OMNI_SLOT_ID'));
const parts = ['style', 'picture', '', 'render', 'input', 'position', 'drag', 'nav'];
let runtime = parts.map(part => readFileSync(new URL(`../tools/vendor-patches/float-viewer${part ? '-'+part : ''}.js`,import.meta.url),'utf8')).join('\n');
// Reintroduce hiding during a refresh beneath fullscreen to exercise the position check.
if(process.env.BREAK_FLOAT_INSPECT) runtime=runtime.replace('function nxFloatAway() {','function nxFloatAway() { if (t._nxHostInspectOpen) return true;');
const inspectRuntime=readFileSync(new URL('../tools/vendor-patches/inspect-runtime.js',import.meta.url),'utf8');
const pictures=readFileSync(new URL('../tools/vendor-patches/inspect-pictures.js',import.meta.url),'utf8');
const leave=pictures.match(/^omniInspectMessageLeave = [\s\S]*?^\},/m);
assert.ok(leave, 'the fullscreen close handler must be present in inspect-pictures');
const inspectShow=inspectRuntime.slice(inspectRuntime.indexOf('showStickyInspect = async')).trim().replace(/,$/,'');
const inspectHide=inspectRuntime.slice(inspectRuntime.indexOf('nxHideInspectQueued ='),inspectRuntime.indexOf(', nxEnsureInspectSheet ='));
const inspectHarness=`
 let inspectOpen=false,actionCard=null,pendingSheetHit=null,inspectGuardUntil=0,inspectZones=[],inspectSheetEl=null;
 let nxInspectShell=null,nxInspectMirroredImage=null,nxInspectImageHtml='',nxInspectPaint=Promise.resolve();
 const surface={setAttribute:async()=>{},setStyleAttribute:async()=>{},setInnerHTML:async()=>{}};
 const nxEnsureInspectSurface=async()=>({root:surface,fullscreen:surface,actionMenu:surface});
 const nxDropInspectImage=async()=>{},hidePressFill=async()=>{},nxPaintInspect=async()=>{};
 const ${leave[0].slice(0,-1)};
 const ${inspectShow}; const ${inspectHide};
`;
const messageRuntime=readFileSync(new URL('../tools/vendor-patches/message-runtime.js',import.meta.url),'utf8');
const countRuntime=messageRuntime.slice(messageRuntime.indexOf('let omniCountWrites='),messageRuntime.indexOf('async function omniDisposeMessageRuntime('));
async function clickAt(page, selector) {
  const rect = await page.locator(selector).boundingBox();
  assert.ok(rect, selector+' must be visible');
  await page.locator('body').dispatchEvent('click',{clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2,button:0});
  await page.evaluate(()=>fixture.api.apply());
}
// A tap on the tucked deck's mark: a press and a release where it is (its drag handler unfolds the deck on a release
// that did not move). Waited out on fake timers as on real ones.
async function tapMark(page) {
  const rect = await page.locator('[x-nx-float-icon]').boundingBox();
  assert.ok(rect, 'the mark must be visible');
  const at = {clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2,button:0};
  await page.locator('body').dispatchEvent('pointerdown',at);
  await page.locator('body').dispatchEvent('pointerup',at);
  for (let i=0;i<60 && await page.evaluate(()=>globalThis.__nxFloatState().compact);i++) { try { await page.clock.runFor(25); } catch { await page.waitForTimeout(25); } }
  await page.evaluate(()=>fixture.api.apply());
}
async function hoverAt(page, inside) {
  await page.mouse.move(inside?30:900,inside?30:650);
  await page.waitForFunction(want=>fixture.api.hovered()===want,inside);
}

async function setup(page, width = 1000, cacheGallery = true, runtimeSource = runtime, opts = {}) {
  await page.setViewportSize({width,height:700});
  await page.setContent(`<style>html,body{margin:0;height:100%}.default-chat-screen{height:100vh;overflow:auto}.risu-chat{padding:20px;margin-left:390px}.shot{height:260px;margin-bottom:100px}.shot img{width:80px;height:80px}</style>
    <div class="default-chat-screen"><div class="risu-chat" data-chat-index="4" data-chat-id="message-four"><div class="chattext">
    <div class="shot" x-inlay-inline-shot="a" x-inray-asset="asset-a"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"></div>
    <div class="shot" x-inlay-inline-shot="b" x-inray-asset="asset-b"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='red'/%3E"></div>
    </div></div></div>`);
  await page.evaluate(({runtime,cacheGallery,inspectHarness,opts}) => {
    const wrap = n => n ? new Safe(n) : null;
    const listeners = new Map(); let serial = 0;
    const stats={bubbleRects:0,bubbleHandles:0,shotQueries:0,galleryLoads:0,floatRects:0,styleWrites:0,textWrites:0};
    class Safe {
      constructor(n) { this.n = n; }
      async querySelector(q) { return wrap(this.n.querySelector(q)); }
      async querySelectorAll(q) {
        if(this.n.matches('.risu-chat'))stats.shotQueries++;
        if(q==='[x-nx-float-btn]')stats.buttonQueries=(stats.buttonQueries||0)+1;
        const nodes=this.n.querySelectorAll(q);
        if(q==='.risu-chat' && window.fixture?.lazy) return {length:async()=>nodes.length,at:async i=>{stats.bubbleHandles++;return wrap(nodes[i]);}};
        return [...nodes].map(wrap);
      }
      async getOuterHTML() { if(this.n.isConnected&&this.n.closest?.('.risu-chat'))stats.chatHtml=(stats.chatHtml||0)+1;return this.n.outerHTML; }
      async cloneNode(deep) { if(this.n.closest?.('.default-chat-screen'))stats.chatCopies=(stats.chatCopies||0)+1;return wrap(this.n.cloneNode(!!deep)); }
      async matches(q) { return this.n.matches(q); }
      async setClassName(v) { this.n.className=v; }
      async getParent() { return wrap(this.n.parentElement); }
      async getProperty(key) { return this.n[key]; }
      async clientWidth() {return this.n.clientWidth;}
      async clientHeight() {return this.n.clientHeight;}
      async getBoundingClientRect() { if(this.n.isConnected&&this.n.closest?.('.default-chat-screen'))stats.chatRects=(stats.chatRects||0)+1;if(this.n.matches('.risu-chat'))stats.bubbleRects++;if(this.n.matches('[x-nx-float]'))stats.floatRects++;if(this.n.closest?.('[x-nx-float]'))stats.viewerReads=(stats.viewerReads||0)+1;return this.n.getBoundingClientRect().toJSON(); }
      async setAttribute(k,v) { if(!k.startsWith('x-')) throw Error('Unsafe attribute'); this.n.setAttribute(k,v); }
      async getAttribute(k) { if(!k.startsWith('x-')) throw Error('Unsafe attribute'); return this.n.getAttribute(k); }
      async setStyle(k,v) { this.n.style[k]=v; }
      async setStyleAttribute(v) { stats.styleWrites++;this.n.style.cssText = v; }
      async setInnerHTML(v) { this.n.innerHTML = v; }
      async setTextContent(v) {
        if(opts.rejectStyle && this.n.matches('style')) throw Error('host refused style change');
        stats.textWrites++;this.n.textContent = v;
      }
      async appendChild(n) { this.n.appendChild(n.n); }
      async remove() { this.n.remove(); }
      async scrollIntoView(o) { this.n.scrollIntoView(o); window.fixture?.onScrollInto?.(this.n); }
      async addEventListener(kind,fn,options) {
        // Risu apiV3/v3.svelte.ts: callbacks attach to document, even when
        // registered through an individual SafeElement, and omit the target.
        const allowed=['click','dblclick','contextmenu','pointerdown','mouseup','pointermove','mouseover','mouseleave','pointercancel','pointerdown','pointerenter','pointerleave','pointermove','pointerout','pointerover','pointerup','scroll','scrollend','keydown','keyup','keypress'];
        if(!allowed.includes(kind))throw Error(`Event listener of type '${kind}' is not allowed for security reasons.`);
        const callback = e => {
          if(kind.startsWith('scroll'))stats.scrollCB=(stats.scrollCB||0)+1;
          return fn({clientX:e.clientX,clientY:e.clientY,button:e.button,key:e.key});
        };
        const node = (opts.direct && !opts.documentEvents) || kind === 'pointerenter' || kind === 'pointerleave' ? this.n : document;
        const id = ++serial; listeners.set(id,{node,kind,callback,options});
        node.addEventListener(kind,callback,options); return id;
      }
      async removeEventListener(kind,id,options) {
        const record = listeners.get(id);
        if (!record || record.kind !== kind) throw Error('Bad listener id');
        if(!!record.options?.capture !== !!options?.capture) throw Error('Capture options must match');
        record.node.removeEventListener(kind,record.callback,options); listeners.delete(id);
      }
    }
    if (opts.rounds) {
      let pending = null; stats.rounds = 0;
      const hop = () => pending || (stats.rounds++, pending = new Promise(resolve => setTimeout(() => { pending = null; resolve(); }, 0)));
      for (const name of Object.getOwnPropertyNames(Safe.prototype)) {
        if (name === 'constructor') continue;
        const call = Safe.prototype[name];
        Safe.prototype[name] = async function (...args) { await hop(); return call.apply(this, args); };
      }
      window.__hop = hop;
    }
    const doc = wrap(document.documentElement), calls = [], targets = new Map();
    const t = {hostDoc:doc,backendSettings:{card:{floating_viewer:true,viewer_minimize_mode:'buttons'}},gallery:[]};
    if(opts.direct){
      globalThis.__OMNI_INPUT__={accept:()=>true,press:async()=>async()=>{},listen:async()=>async()=>{}};
      doc.createElement=async tag=>wrap(document.createElement(tag));
      t.backendSettings.card.picture_window=opts.mode;
      if(opts.clip)document.querySelector('.chattext').style.overflow='hidden';
      if(opts.reverseWheel){
        const root=document.querySelector('.default-chat-screen'),chat=root.firstElementChild;
        root.classList.add('relative','flex-col-reverse');
        root.style.cssText='position:relative;display:flex;flex-direction:column-reverse;height:700px';
        chat.style.flexShrink='0';
        const third=chat.querySelector('.shot').cloneNode(true);
        third.setAttribute('x-inlay-inline-shot','c');
        third.setAttribute('x-inray-asset','asset-c');
        third.querySelector('img').src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='blue'/%3E";
        chat.querySelector('.chattext').appendChild(third);
      }
      for(const n of document.querySelectorAll('.shot'))n.style.height='800px';
    }
    let scope = {sessionId:'s',characterId:'char',chatId:'chat',charIndex:1,chatIndex:2};
    const cards = ['a','b'].map((id,i)=>({id,session_id:'s',character_id:'char',chat_id:'chat',message_index:4,paragraph:i,shot_index:0}));
    t.gallery=cards;
    if(cacheGallery)t._galleryCache={sessionId:'s'};
    const H = async(_doc,tag,opts={}) => {
      if (window.__hop) await window.__hop();
      const n = document.createElement(tag);
      if(opts.text) n.textContent=opts.text;
      if(opts.style) n.style.cssText=opts.style;
      return wrap(n);
    };
    globalThis.__INLAY_NATIVE__ = {resolveImageUrl:c=>'data:image/png;base64,'+c.id,ensureImageUrl:async id=>'data:image/png;base64,'+id};
    t._nxInspectOpener = async (...args) => calls.push(['full',...args]);
    const k = {showContainer:async()=>{stats.container=true;},hideContainer:async()=>{stats.container=false;},getChatFromIndex:async()=>{stats.chatReads=(stats.chatReads||0)+1;return structuredClone(window.fixture?.chat ?? null);},createMutationObserver:async fn=>{const observer=new MutationObserver(fn);return {observe:async(node,opts)=>observer.observe(node.n,opts),disconnect:async()=>observer.disconnect()};}};
    const deps = {omniFavoriteIds:async()=>(window.favs||=new Set()),omniToggleFavorite:async id=>{const all=(window.favs||=new Set());if(all.has(id))all.delete(id);else all.add(id);calls.push(['fav',id]);},formatViewerJob:job=>job?{busy:job.state!=='done',stage:job.stage,shot:job.shot}:null,omniScope:{pending:null},omniPerf:{released:0,viewerPasses:0},omniReadScope:async()=>scope,t,H,k,pe:async patch=>{await new Promise(r=>setTimeout(r,10));Object.assign(t.backendSettings.card,patch.card);calls.push(['save',patch]);},ue:async()=>doc,Z:async()=>scope,ce:async sid=>{stats.galleryLoads++;t.gallery=sid==='s'?cards:[];t._galleryCache={sessionId:sid};},
      Aa:async()=>(opts.geo||{left:10,top:10,w:360,h:560}),loadViewerIconGeo:async()=>({left:10,top:10}),loadViewerMinimized:async()=>false,
      saveViewerMinimized:async v=>calls.push(['collapsed',v]),saveViewerIconGeo:async v=>v,qt:async v=>calls.push(['geo',v]),
      omniFooterTargets:targets,omniFooterAction:async(kind,key)=>calls.push([kind,targets.get(key)]),
      nxUnwrapSafeNodes:async v=>v,hitEl:async(el,x,y)=>{const r=await el.getBoundingClientRect();return r.width>0&&r.height>0&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;},
      // Browser animation frames cannot drive work in Risu's hidden plugin iframe.
      requestAnimationFrame:()=>{throw Error('animation frames unavailable in hidden plugin iframe');},
      y:()=>{},$e:()=>{},withImageRerollToast:async(_text,fn)=>fn(),K:async()=>({card:cards[0]})};
    const api = new Function(...Object.keys(deps),runtime+inspectHarness+`;return {inspect:showStickyInspect,closeInspect:async()=>{inspectOpen=false;++t._inspectGen;return nxHideInspectQueued();},ensure:nxFloatEnsure,apply:nxFloatApply,show:nxFloatShow,hide:nxFloatHide,scan:nxFloatScan,select:nxFloatShowCard,dispose:nxFloatDispose,
      passes:()=>omniPerf.viewerPasses, fold:optsFold=>nxFloatPicMode()==='alone'?nxFloatSetTucked(optsFold):nxFloatSetCollapsed(optsFold),
      state:()=>({id:nxFloatCardId,url:nxFloatLastUrl,idle:nxFloatIdle,collapsed:nxFloatCollapsed}),hovered:()=>nxFloatHovered,
      target:()=>omniFooterTargets.get(nxFloatKey),readTarget:nxFloatReadTarget,dragCount:()=>nxFloatDrag?1:0,finishMove:()=>nxFloatPaintMove(),armIdle:nxFloatArmIdle};`)(...Object.values(deps));
    window.fixture = {api,t,calls,targets,listeners,stats,scope:v=>{scope={...scope,...v};},wrap};
  },{runtime:streamHelpers+countRuntime+runtimeSource,cacheGallery,inspectHarness,opts});
  await page.evaluate(()=>Promise.all([fixture.api.ensure(),fixture.api.ensure(),fixture.api.ensure()]));
}

test('CSS picture tracking wakes only at picture boundaries, in the deck and separate picture windows',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    for(const mode of ['off','alone','with']){
      const page=await browser.newPage();
      await setup(page,1000,true,runtime,{direct:true,mode});
      const bindings=()=>page.evaluate(()=>[...fixture.listeners.values()].filter(l=>l.kind.startsWith('scroll')).map(l=>[l.kind,l.node===document.querySelector('[x-nx-float-signal]')]));
      assert.deepEqual(await bindings(),[['scroll',true],['scrollend',false]],mode);
      const scroll=top=>page.evaluate(async top=>{
        document.querySelector('.default-chat-screen').scrollTop=top;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      },top);
      const read=()=>page.evaluate(()=>[fixture.api.state().id,fixture.stats.scrollCB||0,fixture.api.passes()]);
      await scroll(0);
      const initial=await read();
      assert.equal(initial[0],'a');
      assert.equal(initial[1],0,'mount should not send a second position request');
      for(const y of [50,100,170,210])await scroll(y);
      assert.deepEqual(await read(),initial,'no picture enters or leaves: no callback or scan');
      for(const y of [320,400,490])await scroll(y);
      assert.deepEqual(await read(),initial,'entry alone must not wake the plugin');
      await scroll(550);
      await page.waitForFunction(()=>fixture.api.state().id==='b',null,{timeout:2500});
      await scroll(900);
      await scroll(250);
      await page.waitForFunction(()=>fixture.api.state().id==='a',null,{timeout:2500});
      assert.equal((await read())[1]-initial[1],2,'one handover and one jump back');
      await page.evaluate(()=>fixture.api.fold(true));
      assert.deepEqual(await bindings(),[]);
      assert.equal(await page.locator('[x-nx-float-signal]').count(),0);
      await scroll(900);
      assert.equal((await read())[0],'a');
      await page.evaluate(()=>fixture.api.fold(false));
      assert.equal((await read())[0],'b');
      await page.evaluate(()=>fixture.api.dispose());
      assert.deepEqual(await bindings(),[]);
      await page.close();
    }
  }finally{await browser.close();}
});

test('continuous wheel updates each floating picture without waiting for scrollend or a timer',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    for(const mode of ['alone','with']){
      const page=await browser.newPage();
      await setup(page,1000,true,runtime,{direct:true,mode,reverseWheel:true});
      const before=await page.evaluate(async()=>{
        // Firefox can report a saturated message timeline while scrolling up.
        // Simulate that failure even when the test browser is Chromium.
        document.querySelector('.risu-chat').style.setProperty('view-timeline','none','important');
        // The reverse list initially snaps to its last picture.
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        // Keep the gesture open. The scan must have started by the time the box event returns.
        window.addEventListener('scrollend',e=>e.stopImmediatePropagation(),true);
        fixture.edges=[];
        const box=document.querySelector('[x-nx-float-signal]');
        box.addEventListener('scroll',()=>{
          fixture.edges.push([fixture.api.passes(),box.scrollTop]);
        });
        return {passes:fixture.api.passes(),calls:fixture.stats.scrollCB||0};
      });
      await page.mouse.move(840,350);
      const current=()=>page.evaluate(()=>fixture.api.state().url);
      assert.equal(await current(),'shot:c|asset-c');
      for(const [dy,id] of [[-90,'b'],[-90,'a'],[90,'b'],[90,'c']]){
        for(let step=0;step<11;step++)await page.mouse.wheel(0,dy);
        await page.waitForFunction(id=>fixture.api.state().url==='shot:'+id+'|asset-'+id,id,{timeout:2000});
      }
      const {edges,calls}=await page.evaluate(()=>({edges:fixture.edges,calls:fixture.stats.scrollCB}));
      assert.equal(edges[0][0],before.passes+1,'first crossing starts a scan in the scroll event');
      assert.equal(calls-before.calls,edges.length,'only the private box wakes the plugin');
      assert.equal(edges.length,4,'one callback per wheel handover '+JSON.stringify(edges));
      await page.close();
    }
  }finally{await browser.close();}
});

test('CSS picture tracking wakes only for a handover through a clipped message',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    for(const mode of ['alone','with']){
      const page=await browser.newPage();
      await setup(page,1000,true,runtime,{direct:true,mode,clip:true});
      const scroll=async y=>{
        await page.evaluate(y=>{document.querySelector('.default-chat-screen').scrollTop=y;},y);
        await page.waitForTimeout(300);
        return page.evaluate(()=>[fixture.api.state().id,fixture.stats.scrollCB||0]);
      };
      assert.deepEqual(await scroll(160),['a',0]);
      assert.deepEqual(await scroll(260),['a',0],'second picture entered but first is still nearer');
      assert.deepEqual(await scroll(400),['a',0],'no extra callback inside the same interval');
      assert.deepEqual(await scroll(620),['b',1],'second picture takes over before the first leaves');
      assert.deepEqual(await scroll(900),['b',1],'first picture left');
      assert.deepEqual(await scroll(0),['a',2],'jump back across both boundaries');
      await page.close();
    }
  }finally{await browser.close();}
});

test('CSS signal still reaches a host that redirects the box listener to document',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try{
    const page=await browser.newPage();
    await setup(page,1000,true,runtime,{direct:true,documentEvents:true,mode:'alone'});
    assert.equal(await page.locator('[x-nx-float-signal]').count(),1);
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTo({top:900,behavior:'smooth'}));
    await page.waitForFunction(()=>fixture.api.state().id==='b',null,{timeout:3000});
    const calls=await page.evaluate(()=>fixture.stats.scrollCB||0);
    assert.ok(calls>0 && calls<=4,'only picture signals and the end of the gesture');
    await page.evaluate(()=>fixture.api.dispose());
    assert.equal(await page.evaluate(()=>fixture.listeners.size),0);
  }finally{await browser.close();}
});

test('CSS tracking sees a jump across the opening position in separate messages with repeated pictures',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try{
    const page=await browser.newPage();
    await setup(page,1000,true,runtime,{direct:true,mode:'with'});
    await page.evaluate(()=>{
      const screen=document.querySelector('.default-chat-screen');
      const items=['a','a','b','b'].map((id,i)=>{
        const message=screen.firstElementChild.cloneNode(true);
        message.dataset.chatIndex=String(i);
        message.dataset.chatId='msg'+i;
        message.querySelector('.chattext').style.overflow='hidden';
        message.querySelector('.shot:not([x-inlay-inline-shot="'+id+'"])').remove();
        return message;
      });
      screen.replaceChildren(...items);
      screen.scrollTop=items[2].offsetTop+50;
    });
    const waitFor=id=>page.waitForFunction(id=>fixture.api.state().id===id,id,{timeout:2500});
    await waitFor('b');
    for(const [index,id] of [[1,'a'],[3,'b'],[1,'a']]){
      await page.evaluate(i=>{
        const screen=document.querySelector('.default-chat-screen');
        screen.scrollTop=screen.children[i].offsetTop+50;
      },index);
      await waitFor(id);
    }
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});

test('a host rejecting signal styles keeps picture tracking and releases listeners',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await setup(page,1000,true,runtime,{direct:true,rejectStyle:true});
    assert.equal(await page.locator('[x-nx-float-signal]').count(),0);
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTop=900);
    await page.waitForFunction(()=>fixture.api.state().id==='b',null,{timeout:2500});
    await page.evaluate(()=>fixture.api.dispose());
    assert.equal(await page.evaluate(()=>fixture.listeners.size),0);
  }finally{await browser.close();}
});

test('CSS picture tracking follows reverse layouts across text gaps and a replaced message',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await setup(page,1000,true,runtime,{direct:true,mode:'with'});
    await page.evaluate(async()=>{
      const root=document.querySelector('.default-chat-screen');
      root.style.cssText='display:flex;flex-direction:column-reverse;height:600px';
      const chat=root.firstElementChild;
      chat.style.flexShrink='0';
      chat.querySelector('.shot').style.marginBottom='1400px';
      const pic=chat.querySelector('[x-inlay-inline-shot="b"]');
      pic.setAttribute('data-inlay-inline-shot','b');
      pic.removeAttribute('x-inlay-inline-shot');
      chat.replaceWith(chat.cloneNode(true));
    });
    const waitFor=id=>page.waitForFunction(id=>fixture.api.state().id===id,id,{timeout:2500});
    await waitFor('b');
    const callbacks=()=>page.evaluate(()=>fixture.stats.scrollCB||0);
    await page.waitForTimeout(100);
    const initial=await callbacks();
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTop=-1300);
    await page.waitForTimeout(240);
    assert.equal(await page.evaluate(()=>fixture.api.state().id),'b','keep picture in a text-only gap');
    assert.equal(await callbacks(),initial,'no signal leaving b for text');
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTop=-2200);
    await waitFor('a');
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTop=-1300);
    await page.waitForTimeout(120);
    assert.equal(await callbacks(),initial+1,'same gap from the other direction keeps a');
    await page.evaluate(()=>document.querySelector('.default-chat-screen').scrollTop=0);
    await waitFor('b');
    assert.equal(await callbacks(),initial+2);
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});

test('fullscreen and settings cover the floating viewer; it stays drawn beneath them, at rest, and is never put back',async()=>{
 const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try {
  const page=await browser.newPage();await setup(page);
  const before=await page.locator('[x-nx-float]').boundingBox();
  // Under 크게보기 (100001) and Omni's settings (Risu's plugin frame, 1000), over 옴니 뷰어 (45).
  assert.equal(await page.evaluate(()=>Number(getComputedStyle(document.querySelector('[x-nx-float]')).zIndex)),940);
  await page.evaluate(()=>{fixture.t._nxInspectOpener=fixture.api.inspect;});
  await clickAt(page,'[x-nx-float-head] [x-nx-float-btn="full"]');
  assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),before,'fullscreen covers the floater; it stays drawn where it was');
  await page.evaluate(()=>fixture.api.show());
  assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),before,'a background refresh beneath it changes nothing');
  await page.evaluate(()=>fixture.api.closeInspect());
  assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),before,'closing finds it where it was');
  await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
  await page.evaluate(()=>fixture.api.inspect({id:'a'}));
  assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true,'opening from chat leaves the folded controls drawn beneath');
  await page.evaluate(()=>Promise.all([fixture.api.closeInspect(),fixture.api.inspect({id:'b'})]));
  assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true,'an old close over a newer fullscreen changes nothing either');
  await page.evaluate(()=>fixture.api.closeInspect());
  assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true);
  await page.evaluate(async()=>{await fixture.api.inspect({id:'a'});fixture.t.uiOpen=true;await fixture.api.closeInspect();});
  assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true,'settings over it: still drawn, never hidden for them');
  // Only where there is no chat to float over (Risu's own settings in its place) does it hide.
  await page.evaluate(async()=>{fixture.t.uiOpen=false;fixture.t._viewerHiddenForRisuSettings=true;await fixture.api.hide();});
  assert.equal(await page.locator('[x-nx-float]').isVisible(),false,'Risu\'s settings drawn in place of the chat: hidden');
  await page.evaluate(()=>fixture.api.dispose());
 }finally{await browser.close();}
});

async function verifyNoIdleBridgeWork(page, runtimeSource=runtime) {
  await setup(page,1000,true,runtimeSource);
  await page.evaluate(async()=>{
    const {stats,api}=fixture;
    stats.floatRects=stats.styleWrites=stats.textWrites=0;
    for(let i=0;i<100;i++)document.body.dispatchEvent(new PointerEvent('pointermove',{clientX:900,clientY:650,bubbles:true}));
    await Promise.all(Array.from({length:30},()=>api.apply()));
  });
  assert.equal(await page.evaluate(()=>[...fixture.listeners.values()].filter(l=>l.kind==='pointermove').length),0,'no idle pointermove subscription');
  const stats=await page.evaluate(()=>({...fixture.stats}));
  assert.equal(stats.floatRects,0,'mouse movement outside the fixed viewer does not read host geometry');
  assert.equal(stats.styleWrites,0,'unchanged maintenance performs no bridge style writes');
  assert.equal(stats.textWrites,0,'unchanged maintenance performs no bridge text writes');
}

test('floating viewer reuses fixed bounds and unchanged chrome; performance guard detects regressions',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await verifyNoIdleBridgeWork(page);
    assert.deepEqual(await page.locator('[x-nx-float-headbtns="l"] button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('x-nx-float-btn'))),['single','shot','full']);
    await page.close();
    const broken=await browser.newPage();
    const mutation=runtime.replace('nxFloatStyleCache.get(el) === css','false');
    assert.notEqual(mutation,runtime,'the guard mutation must change the runtime');
    await assert.rejects(()=>verifyNoIdleBridgeWork(broken,mutation),/unchanged maintenance performs no bridge style writes/);
    await broken.close();
  } finally {await browser.close();}
});

async function verifyConsumedScan(page,runtimeSource=runtime) {
  await setup(page,1000,true,runtimeSource);
  await page.clock.install();await page.clock.pauseAt(new Date(Date.now()+1000));
  await page.evaluate(async()=>{
    document.querySelector('.default-chat-screen').dispatchEvent(new Event('scroll'));
    await fixture.api.scan();fixture.completedPasses=fixture.api.passes();
  });
  await page.clock.runFor(200);
  assert.equal(await page.evaluate(()=>fixture.api.passes()),await page.evaluate(()=>fixture.completedPasses),'a direct action read must consume the queued scroll read');
}

test('direct viewer reads consume pending scroll scans; the scheduler guard detects a duplicate pass',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await verifyConsumedScan(page);await page.close();
    const mutation=runtime.replace('  clearTimeout(nxFloatScanTimer);nxFloatScanTimer=0;','');
    assert.notEqual(mutation,runtime);
    const broken=await browser.newPage();await assert.rejects(()=>verifyConsumedScan(broken,mutation),/a direct action read must consume/);await broken.close();
  } finally {await browser.close();}
});

test('floating viewer survives coordinate-only host events, scroll, idle, settings and remounts',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await setup(page);
    assert.equal(await page.locator('[x-nx-float]').count(),1,'concurrent boot mounts exactly one viewer');
    const beforeStreaming=await page.evaluate(()=>fixture.api.passes());
    await page.evaluate(async()=>{fixture.scope({chat:{isStreaming:true}});await fixture.api.scan();});
    assert.ok(await page.evaluate(()=>fixture.api.passes())>beforeStreaming,'streaming does not block viewer updates');
    assert.equal(await page.evaluate(()=>[...fixture.listeners.values()].filter(v=>v.kind==='click').length),1,'exactly one document click handler');
    await page.locator('body').dispatchEvent('click',{clientX:900,clientY:650,button:0});
    await page.locator('body').dispatchEvent('pointerdown',{clientX:900,clientY:650,button:0});
    await page.evaluate(()=>fixture.api.apply());
    assert.deepEqual(await page.evaluate(()=>fixture.calls),[],'chat clicks cannot trigger floating controls');
    assert.equal(await page.evaluate(()=>fixture.api.dragCount()),0,'chat press cannot drag the viewer');
    assert.equal(await page.locator('[x-nx-float-reroll]').count(),1,'initial image must retain reroll button');
    assert.equal(await page.evaluate(()=>fixture.api.state().id),'b','boot picks reading position');
    assert.equal(await page.evaluate(()=>fixture.api.target()),undefined,'a scan looks for pictures only: the message being read is asked when an action needs it');
    const target=await page.evaluate(()=>fixture.api.readTarget());
    assert.equal(target.index,4); assert.equal(target.chatIndex,2,'chat index is not message index');
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now()+1000));
    // Arm after clock installation so the deadline is deterministic.
    await hoverAt(page,true);
    await hoverAt(page,false);
    await page.clock.runFor(1999);
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),false);
    await page.clock.runFor(1);
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),true,'fades at two seconds');
    await page.evaluate(async()=>{
      document.querySelector('[x-inlay-inline-shot="a"]').style.transform='translateY(190px)';
      document.querySelector('[x-inlay-inline-shot="b"]').style.transform='translateY(1000px)';
      document.querySelector('.default-chat-screen').dispatchEvent(new Event('scroll'));
    });
    await page.clock.runFor(130);
    await page.evaluate(()=>fixture.api.scan());
    assert.equal(await page.evaluate(()=>fixture.api.state().id),'a');
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),true,'scroll must not wake chrome');
    await page.evaluate(()=>fixture.api.ensure());
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),true,'maintenance must not wake chrome');
    await hoverAt(page,true);
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),false);
    assert.equal(await page.locator('[x-nx-float]').evaluate(n=>getComputedStyle(n).backdropFilter),'none','hover keeps the alpha surface without background blur');
    assert.notEqual(await page.locator('[x-nx-float]').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)','hover restores the panel');
    await page.clock.runFor(2500);
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),false,'hovered controls remain usable');
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="tag"]');
    await clickAt(page,'[x-nx-float-head] [x-nx-float-btn="full"]');
    assert.deepEqual(await page.evaluate(()=>fixture.calls.map(c=>c[0])),['tag','full']);
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.locator('[x-nx-float-foldgrid] button:visible').count(),6);
    await page.evaluate(()=>{fixture.t.uiOpen=true;return fixture.api.hide();});
    await page.clock.runFor(3000);
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.locator('[x-nx-float]').isVisible(),false,'timer cannot resurrect settings-hidden viewer');
    await page.evaluate(()=>{fixture.t.uiOpen=false;return fixture.api.show();});
    assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true,'buttons-only restores after settings');
    await page.evaluate(()=>{fixture.t.backendSettings.card.viewer_minimize_mode='bubble';return fixture.api.ensure();});
    assert.equal(await page.locator('[x-nx-float-icon]').isVisible(),false,'the picture folded away is not the bubble');
    assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true);
    await clickAt(page,'[x-nx-float-foldgrip] [x-nx-float-btn="compact"]');
    assert.equal(await page.locator('[x-nx-float-icon]').isVisible(),true,'tucked away in bubble mode, the deck is the bubble');
    const bubble=await page.locator('[x-nx-float]').boundingBox(); assert.equal(bubble.width,52);
    assert.equal(await page.locator('[x-nx-float]').evaluate(n=>getComputedStyle(n).borderRadius),'50%');
    // A mode saved as buttons tucks into the mark as well (− always leaves the mark alone); a tap on it brings the rows back.
    await page.evaluate(()=>{fixture.t.backendSettings.card.viewer_minimize_mode='buttons';return fixture.api.ensure();});
    assert.equal(await page.locator('[x-nx-float-icon]').isVisible(),true,'tucked away, the deck is its mark whatever mode was saved');
    assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),false,'tucked away, no row is left');
    await tapMark(page);
    await page.evaluate(async()=>{
      document.querySelector('.default-chat-screen').outerHTML=document.querySelector('.default-chat-screen').outerHTML;
      document.querySelector('[x-nx-float]').remove();
      await fixture.api.ensure();
    });
    assert.equal(await page.locator('[x-nx-float]').count(),1);
    assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),true);
    await page.evaluate(async()=>{fixture.scope({sessionId:'empty',chatId:'empty'});document.querySelector('.default-chat-screen').innerHTML='';await fixture.api.ensure();});
    assert.equal(await page.evaluate(()=>fixture.api.state().url),'','chat switch clears stale pixels');
    assert.equal(await page.evaluate(()=>fixture.api.target()),undefined);
    await page.evaluate(()=>{fixture.t.backendSettings.card.floating_viewer=false;return fixture.api.ensure();});
    assert.equal(await page.locator('[x-nx-float]').count(),0);
    assert.equal(await page.evaluate(()=>fixture.listeners.size),0,'dispose releases every host listener');
    await page.close();
  } finally {await browser.close();}
});

test('floating position lookup stays bounded across a large jump and never searches for distant images',async()=>{
 const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try {
  const page=await browser.newPage();await setup(page,1000,false);
  await page.clock.install();await page.clock.pauseAt(new Date(Date.now()+1000));
  assert.equal(await page.evaluate(()=>fixture.stats.galleryLoads),0,'mount must not load the gallery or rehash the chat');
  await page.evaluate(()=>{
   fixture.retainedImage=document.querySelector('[x-nx-float-body] img');
   fixture.lazy=true;
   const screen=document.querySelector('.default-chat-screen');
   screen.innerHTML=Array.from({length:1000},(_,i)=>`<div class="risu-chat" data-chat-index="${i}" data-chat-id="m${i}" style="height:100px;box-sizing:border-box">${i===0?'<div x-inlay-inline-shot="a"><img src="data:image/png;base64,a"></div>':'text '+i}</div>`).join('');
   screen.scrollTop=80000;
  });
  assert.ok(await page.evaluate(()=>!!fixture.retainedImage),'the previously displayed image must exist');
  await page.evaluate(async()=>{fixture.stats.bubbleRects=0;fixture.stats.shotQueries=0;fixture.stats.chatHtml=0;await fixture.api.scan();});
  const stats=await page.evaluate(()=>({...fixture.stats}));
  // One query finds the pictures drawn: no message is walked for them, whatever the chat's length.
  assert.ok(stats.bubbleRects<40,JSON.stringify(stats));
  assert.ok(!stats.bubbleHandles,JSON.stringify(stats));
  assert.ok(stats.shotQueries<=3,JSON.stringify(stats));
  assert.ok(!stats.chatHtml,'no message\'s HTML is read: '+JSON.stringify(stats));
  assert.equal(await page.evaluate(()=>fixture.api.state().id),'b','missing nearby image must keep the previous selection');
  assert.equal(await page.evaluate(()=>document.querySelector('[x-nx-float-body] img')===fixture.retainedImage),true,'an image miss must not replace the displayed DOM image');
  assert.equal(await page.locator('[x-nx-float-empty]').count(),0);
  await page.clock.runFor(220);
  await page.evaluate(()=>fixture.api.scan());
  const before=await page.evaluate(()=>fixture.api.passes());
  await page.evaluate(()=>{document.querySelector('[data-chat-index="5"]').textContent='unrelated edit';});
  await page.clock.runFor(220);
  assert.equal(await page.evaluate(()=>fixture.api.passes()),before,'an unrelated message must not restart the viewer');
  // The message being read changes as Risu changes one: a new node in its place, here with a picture.
  await page.evaluate(async()=>{
   const index=(await fixture.api.readTarget()).index,old=document.querySelector('[data-chat-index="'+index+'"]'),next=old.cloneNode(false);
   next.innerHTML='<div x-inlay-inline-shot="a"><img style="width:60px;height:60px" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E"></div>';
   fixture.stats.chatCopies=0;fixture.stats.chatHtml=0;old.replaceWith(next);
  });
  await page.clock.runFor(200);
  await page.waitForFunction(()=>fixture.api.state().id==='a');
  const reread=await page.evaluate(()=>({...fixture.stats}));
  assert.ok(reread.chatCopies<=6 && !reread.chatHtml,'a changed list has its pictures read again, each off a shallow copy: '+JSON.stringify(reread));
  await page.evaluate(async()=>{fixture.stats.chatCopies=0;fixture.stats.shotQueries=0;await fixture.api.scan();});
  assert.equal(await page.evaluate(()=>fixture.stats.chatCopies||0),0,'unchanged pictures are not read again');
  // A scroll: where the screen, the list and the picture on show are, and nothing else.
  await page.evaluate(async()=>{document.querySelector('.default-chat-screen').scrollTop=80300;fixture.stats.chatRects=0;fixture.stats.chatCopies=0;await fixture.api.scan();});
  const scrolled=await page.evaluate(()=>({...fixture.stats}));
  assert.ok(scrolled.chatRects<=3 && !scrolled.chatCopies,'a scroll reads three places: '+JSON.stringify(scrolled));
  assert.equal(await page.evaluate(async()=>(await fixture.api.readTarget()).index),806,'a moderate scroll must still track the message at the reading position');
  await page.evaluate(async()=>{
   const screen=document.querySelector('.default-chat-screen');
   screen.style.display='flex';screen.style.flexDirection='column-reverse';
   for(const row of screen.querySelectorAll('.risu-chat'))row.style.flexShrink='0';
   screen.scrollTop=-60000;
   fixture.stats.bubbleRects=0;await fixture.api.readTarget();
  });
  const reverse=await page.evaluate(()=>({actual:fixture.api.target().index,
   expected:Number(document.elementFromPoint(600,350).closest('.risu-chat').dataset.chatIndex),rects:fixture.stats.bubbleRects}));
  assert.equal(reverse.actual,reverse.expected,'reverse chat layout must keep the reading position');
  assert.ok(reverse.rects<40,JSON.stringify(reverse));
  await page.evaluate(()=>fixture.api.dispose());
 }finally{await browser.close();}
});

test('floating snapshots refresh when bubble layout changes without a message mutation',async()=>{
 const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try {
  const page=await browser.newPage();await setup(page);
  assert.equal(await page.evaluate(()=>fixture.api.state().id),'b');
  await page.evaluate(async()=>{fixture.stats.chatCopies=0;document.querySelector('style').textContent+=' .shot{height:520px}';await fixture.api.scan();});
  assert.equal(await page.evaluate(()=>fixture.api.state().id),'a','external layout changes must not reuse old image positions');
  // The picture on show was not where it was read: where the same pictures are now is read (no tag read again), and
  // the new one's <img> is copied into the viewer.
  assert.equal(await page.evaluate(()=>fixture.stats.chatCopies),1,'moved pictures are placed again, not read again');
  await page.evaluate(async()=>{fixture.stats.chatCopies=0;await fixture.api.scan();});
  assert.equal(await page.evaluate(()=>fixture.stats.chatCopies),0);
  await page.evaluate(()=>fixture.api.dispose());
 }finally{await browser.close();}
});

test('floating count numbers open a numeric editor, cancel safely and save matching bounds',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(3000);
    await setup(page,320);
    await page.evaluate(()=>Object.assign(fixture.t.backendSettings.card,{image_min:3,image_max:7}));
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    const min=page.locator('[x-nx-float-quicknum="min"]'), max=page.locator('[x-nx-float-quicknum="max"]');
    assert.equal((await min.boundingBox()).y,(await max.boundingBox()).y);
    await min.click();
    const number=page.locator('dialog input[inputmode=numeric]');
    assert.equal(await number.inputValue(),'3');
    await number.fill('10');
    await number.press('Enter');
    await page.waitForFunction(()=>fixture.t.backendSettings.card.image_max===10 && !fixture.stats.container);
    assert.equal(await min.textContent(),'10');
    await max.click();
    await number.fill('0');
    assert.equal(await page.getByText('적용',{exact:true}).isDisabled(),true);
    await page.getByText('취소',{exact:true}).click();
    await page.waitForFunction(()=>!fixture.stats.container);
    assert.equal(await max.textContent(),'10');
    await max.click();
    await number.fill('2');
    await page.getByText('적용',{exact:true}).click();
    await page.waitForFunction(()=>fixture.t.backendSettings.card.image_min===2 && !fixture.stats.container);
    assert.equal(await max.textContent(),'2');
  } finally { await browser.close(); }
});

test('설정 opens a card right above the mini bar: it edits saved min/max, moves neither the frame, the picture nor a row, and works with the picture away',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page,320);
    await page.evaluate(()=>Object.assign(fixture.t.backendSettings.card,{image_min:3,image_max:7}));
    const frame=await page.locator('[x-nx-float]').boundingBox();
    const image=await page.locator('[x-nx-float-body]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    assert.equal(await page.locator('[x-nx-float-counts]').count(),1,'counts opens locally');
    const panel=page.locator('[x-nx-float-counts]');
    assert.equal(await panel.locator('[x-omni-count-value]').textContent(),'3~7');
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),frame);
    assert.deepEqual(await page.locator('[x-nx-float-body]').boundingBox(),image);
    const bounds=await panel.boundingBox(), mini=await page.locator('[x-nx-float-foldgrip]').boundingBox();
    assert.ok(bounds.y+bounds.height<=mini.y+1 && bounds.y>=frame.y && bounds.x>=frame.x-1 && bounds.x+bounds.width<=frame.x+frame.width+1,'the card lies right above the mini bar, inside the frame');
    assert.equal(await page.locator('[x-nx-float-btn="counts"]').getAttribute('x-nx-float-active'),'true','설정 is lit while its card is open');
    await clickAt(page,'[x-nx-float-btn="min-up"]');
    await page.waitForFunction(()=>fixture.t.backendSettings.card.image_min===4);
    await clickAt(page,'[x-nx-float-btn="max-down"]');
    await page.waitForFunction(()=>fixture.t.backendSettings.card.image_max===6);
    assert.equal(await panel.locator('[x-omni-count-value]').textContent(),'4~6');
    await page.evaluate(()=>{
      const r=document.querySelector('[x-nx-float-btn="max-up"]').getBoundingClientRect();
      for(let i=0;i<2;i++)document.body.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,button:0}));
    });
    await page.waitForFunction(()=>fixture.t.backendSettings.card.image_max===8);
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now()+1000));
    await page.mouse.move(bounds.x+20,bounds.y+20);
    await page.waitForFunction(()=>fixture.api.hovered());
    await page.clock.runFor(2500);
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),false,'hovering popup keeps controls visible');
    await hoverAt(page,false);
    await page.clock.runFor(2500);
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.evaluate(()=>fixture.api.state().idle),false,'an open card keeps the deck awake');
    await hoverAt(page,true);
    await page.evaluate(()=>fixture.api.apply());
    assert.equal(await page.evaluate(()=>fixture.calls.some(c=>c[0]==='counts')),false,'no settings-tab action');
    const rowsBefore=await page.locator('[x-nx-float-foldgrid]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    assert.equal(await panel.isVisible(),false,'same toggle closes while folded');
    const rowsFolded=await page.locator('[x-nx-float-foldgrid]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    assert.equal(await panel.isVisible(),true);
    assert.deepEqual(await page.locator('[x-nx-float-foldgrid]').boundingBox(),rowsFolded,'a card opening moves no row');
    assert.ok(rowsFolded.width>0 && rowsBefore.height===rowsFolded.height,'the rows are the same with the picture away');
    {
      // Out of the frame: over it or under it, flush against it.
      const card=await panel.boundingBox(), deck=await page.locator('[x-nx-float]').boundingBox();
      assert.ok(Math.abs(card.y+card.height-deck.y)<=2 || Math.abs(card.y-(deck.y+deck.height))<=2,'the card sits flush on the folded deck');
    }
    const folded=await page.locator('[x-nx-float]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrip] [x-nx-float-btn="compact"]');
    const compact=await page.locator('[x-nx-float]').boundingBox();
    assert.ok(compact.width===52 && compact.height===52,'tucked away, the deck is its mark alone');
    assert.ok(compact.width<folded.width && compact.height<folded.height,'the mark alone is smaller both ways');
    assert.equal(await page.locator('[x-nx-float-foldgrid]').isVisible(),false,'no row is left');
    assert.equal(await page.locator('[x-nx-float-icon]').isVisible(),true,'the mark stays to bring it back');
    assert.equal(await page.evaluate(()=>globalThis.__nxFloatState().compact),true);
    assert.equal(await panel.isVisible(),false,'tucking the deck away closes its card');
    await page.evaluate(()=>{fixture.t.uiOpen=true;return fixture.api.hide();});
    await page.evaluate(()=>{fixture.t.uiOpen=false;return fixture.api.show();});
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),compact,'settings round trip preserves compact mode');
    await tapMark(page);
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),folded,'restore keeps folded geometry');
    assert.equal(await panel.isVisible(),false,'the card stays closed');
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
    await clickAt(page,'[x-nx-float-foldgrip] [x-nx-float-btn="compact"]');
    assert.equal(await page.locator('[x-nx-float-body]').isVisible(),false);
    await tapMark(page);
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),frame,'restore also keeps expanded geometry');
    assert.deepEqual(await page.locator('[x-nx-float-body]').boundingBox(),image);
    await page.evaluate(()=>Object.assign(fixture.t.backendSettings.card,{image_min:6,image_max:6}));
    // The card was closed by tucking the deck away: 설정 opens it again.
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    await clickAt(page,'[x-nx-float-btn="min-up"]');
    await clickAt(page,'[x-nx-float-btn="max-down"]');
    assert.equal(await page.evaluate(()=>fixture.t.backendSettings.card.image_min),6);
    assert.equal(await page.evaluate(()=>fixture.t.backendSettings.card.image_max),6);
    await page.evaluate(()=>{fixture.t.uiOpen=true;return fixture.api.hide();});
    assert.equal(await panel.isVisible(),false);
    await page.evaluate(()=>fixture.api.dispose());
  } finally {await browser.close();}
});

test('floating drag cleans up on settings hide and late pixels cannot cross chats',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage(); await setup(page);
    const handle=await page.locator('[x-nx-float-resize]').boundingBox();
    await page.locator('[x-nx-float-resize]').dispatchEvent('pointerdown',{clientX:handle.x+20,clientY:handle.y+20,button:0});
    await page.waitForFunction(()=>fixture.api.dragCount()===1);
    await page.locator('body').dispatchEvent('pointermove',{clientX:handle.x+70,clientY:handle.y+50});
    await page.evaluate(()=>fixture.api.finishMove());
    const resized=await page.locator('[x-nx-float]').boundingBox();
    assert.equal(resized.width,410);
    await page.evaluate(()=>{fixture.t.uiOpen=true;return fixture.api.hide();});
    assert.equal(await page.evaluate(()=>fixture.api.dragCount()),0,'hiding cancels active gesture listeners');
    await page.evaluate(()=>{fixture.t.uiOpen=false;return fixture.api.show();});
    await page.evaluate(()=>{
      document.querySelector('.default-chat-screen').innerHTML='';
      __INLAY_NATIVE__.resolveImageUrl=()=>'';
      __INLAY_NATIVE__.ensureImageUrl=()=>new Promise(resolve=>{fixture.finishPixels=resolve;});
      fixture.pending=fixture.api.select('a');
    });
    await page.waitForFunction(()=>!!fixture.finishPixels);
    await page.evaluate(async()=>{fixture.scope({sessionId:'empty',chatId:'empty'});await fixture.api.ensure();fixture.finishPixels('data:image/png;base64,old');await fixture.pending;});
    assert.equal(await page.evaluate(()=>fixture.api.state().url),'');
    assert.equal(await page.evaluate(()=>fixture.api.target()),undefined);
    await page.evaluate(()=>fixture.api.dispose());
    assert.equal(await page.evaluate(()=>fixture.listeners.size),0);
  } finally {await browser.close();}
});

test('floating viewer fits narrow windows and preserves reroll across image replacement',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage(); await setup(page,320);
    await page.evaluate(()=>{document.querySelector('.default-chat-screen').innerHTML='';});
    await page.evaluate(()=>fixture.api.select('a'));
    await page.evaluate(()=>fixture.api.select('b'));
    assert.match(await page.evaluate(()=>fixture.api.state().url),/b$/,'no previous DOM URL leaks into next card');
    assert.equal(await page.locator('[x-nx-float-reroll]').count(),1);
    const bounds=await page.locator('[x-nx-float]').boundingBox();
    assert.ok(bounds.x>=0 && bounds.x+bounds.width<=320,'host viewport clamps window width');
    assert.ok(bounds.y>=0 && bounds.y+bounds.height<=700,'host viewport clamps window height');
    const image=await page.locator('[x-nx-float-body] img').boundingBox();
    assert.ok(image.height>100 && image.height<bounds.height,'image flexes between controls');
    await page.evaluate(()=>fixture.api.dispose());
  } finally {await browser.close();}
});


test('generation follows the central text-only message while the viewer keeps its previous image',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page);
    await page.evaluate(async()=>{
      document.querySelector('.default-chat-screen').innerHTML='<div class="risu-chat" data-chat-index="9" data-chat-id="text-nine" style="height:680px">Only text here</div>';
      await fixture.api.scan();
    });
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="tag"]');
    const action=await page.evaluate(()=>fixture.calls.find(c=>c[0]==='tag'));
    assert.equal(action[1].index,9);assert.equal(action[1].hostId,'text-nine');
    assert.equal(await page.evaluate(()=>fixture.api.state().id),'b');
    assert.equal(await page.locator('[x-nx-float-empty]').count(),0);
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});

test('mobile header drag updates immediately and stores geometry exactly once on release',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page);await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
    const grip=await page.locator('[x-nx-float-foldgrip]').boundingBox();assert.ok(grip&&grip.height>=40);
    const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
    await page.locator('body').dispatchEvent('pointerdown',{clientX:x,clientY:y,button:0,pointerType:'touch'});
    await page.waitForFunction(()=>fixture.api.dragCount()===1);
    for(let i=1;i<=20;i++)await page.locator('body').dispatchEvent('pointermove',{clientX:x+i*4,clientY:y+i*3,pointerType:'touch'});
    await page.evaluate(()=>fixture.api.finishMove());
    assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==='geo').length),0);
    // A one-frame glide smooths bursty input; it still moves before release.
    // Wait for the glide frame instead of a fixed sleep: a busy machine may need longer than 120ms.
    await page.waitForFunction(()=>{const r=document.querySelector('[x-nx-float]').getBoundingClientRect();return r.x>60&&r.y>50;},null,{timeout:3000});
    assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==='geo').length),0,'geometry is still not stored before release');
    await page.locator('body').dispatchEvent('pointerup',{clientX:x+80,clientY:y+60,pointerType:'touch'});
    await page.waitForFunction(()=>fixture.calls.filter(c=>c[0]==='geo').length===1);
    await page.evaluate(()=>fixture.api.dispose());assert.equal(await page.evaluate(()=>fixture.listeners.size),0);
  }finally{await browser.close();}
});

test('a press or a tap on the floating viewer asks Risu nothing once its layout is read: the drag starts at once, a button runs at once',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page);
    // Its buttons and handles are read a moment after it is drawn.
    await page.waitForTimeout(400);
    const stage=await page.locator('[x-nx-float-body]').boundingBox();
    const x=stage.x+stage.width/2,y=stage.y+stage.height/2;
    await page.evaluate(()=>{fixture.stats.viewerReads=0;fixture.stats.buttonQueries=0;});
    await page.locator('body').dispatchEvent('pointerdown',{clientX:x,clientY:y,button:0});
    await page.waitForFunction(()=>fixture.api.dragCount()===1);
    assert.deepEqual(await page.evaluate(()=>[fixture.stats.viewerReads,fixture.stats.buttonQueries]),[0,0],'the drag began with no read of the viewer: a busy bridge cannot lose it');
    for(let i=1;i<=10;i++)await page.locator('body').dispatchEvent('pointermove',{clientX:x-i*4,clientY:y+i*3});
    await page.evaluate(()=>fixture.api.finishMove());
    await page.locator('body').dispatchEvent('pointerup',{clientX:x-40,clientY:y+30});
    await page.waitForFunction(()=>fixture.calls.filter(c=>c[0]==='geo').length===1);
    // Moved, it is read again; a tap on 접기 then runs from that reading.
    await page.waitForTimeout(400);
    await page.evaluate(()=>{fixture.stats.buttonQueries=0;});
    const fold=await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="pic"]').boundingBox();
    await page.locator('body').dispatchEvent('click',{clientX:fold.x+fold.width/2,clientY:fold.y+fold.height/2,button:0});
    await page.waitForFunction(()=>fixture.api.state().collapsed===true);
    assert.equal(await page.evaluate(()=>fixture.stats.buttonQueries),0,'the button tapped is told from the reading, not by measuring every button');
    // A press on a button is never a drag.
    await page.waitForTimeout(400);
    const unfold=await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="pic"]').boundingBox();
    await page.locator('body').dispatchEvent('pointerdown',{clientX:unfold.x+unfold.width/2,clientY:unfold.y+unfold.height/2,button:0});
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>fixture.api.dragCount()),0,'a press on a button starts no drag');
    await page.locator('body').dispatchEvent('pointerup',{clientX:unfold.x+unfold.width/2,clientY:unfold.y+unfold.height/2});
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});

async function verifyTouchIdle(page,runtimeSource=runtime) {
  await setup(page,320,true,runtimeSource);
  await page.addStyleTag({content:'*{transition-duration:0s!important}'});
  assert.equal(await page.evaluate(()=>matchMedia('(hover: none)').matches),true);
  await page.clock.install();await page.clock.pauseAt(new Date(Date.now()+1000));
  await page.evaluate(()=>{fixture.api.armIdle();return fixture.api.apply();});
  await page.clock.runFor(2500);
  assert.equal(await page.evaluate(()=>fixture.api.state().idle),true);
  const button=await page.locator('[x-nx-float-head] [x-nx-float-btn="full"]').boundingBox();
  const point={clientX:button.x+button.width/2,clientY:button.y+button.height/2,button:0};
  await page.locator('body').dispatchEvent('pointerdown',point);
  await page.evaluate(()=>fixture.api.apply());
  await page.locator('body').dispatchEvent('pointermove',point);
  await page.locator('body').dispatchEvent('pointerup',point);
  await page.locator('body').dispatchEvent('click',point);
  await page.locator('body').dispatchEvent('pointermove',point);
  await page.evaluate(()=>fixture.api.apply());
  assert.equal(await page.evaluate(()=>fixture.api.state().idle),false,'touch reveals floating buttons');
  assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==='full').length),0,'the reveal tap cannot activate a hidden fullscreen button');
  await page.clock.runFor(2500);
  await page.evaluate(()=>fixture.api.apply());
  assert.equal(await page.evaluate(()=>fixture.api.state().idle),true,'stationary touch coordinates cannot keep hover alive after release');
  const buttons=page.locator('[x-nx-float-foldgrid]');
  assert.equal(await buttons.evaluate(n=>getComputedStyle(n).opacity),'0','touch hover cannot leave any generation button visible after idle');
  assert.equal(await buttons.evaluate(n=>getComputedStyle(n).pointerEvents),'none','hidden generation controls cannot receive touch clicks');
  await page.evaluate(()=>fixture.api.dispose());
}

test('touch-only floating controls reveal safely and hide after release; sticky-hover guard detects regression',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage({hasTouch:true,isMobile:true});await verifyTouchIdle(page);await page.close();
    const mutation=runtime.replace('if(nxFloatPointer)nxFloatPointer.held=false;\n    if(nxFloatTouchOnly()) {\n      nxFloatHovered=false;', 'if(nxFloatPointer)nxFloatPointer.held=false;\n    if(nxFloatTouchOnly()) {\n      nxFloatHovered=true;');
    assert.notEqual(mutation,runtime);
    const broken=await browser.newPage({hasTouch:true,isMobile:true});
    await assert.rejects(()=>verifyTouchIdle(broken,mutation),/stationary touch coordinates cannot keep hover alive/);
    await broken.close();
  } finally {await browser.close();}
});

test('expanded viewer: the picture, under it the two deck rows that never move, and on the picture only its own controls, shown on hover',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    for(const width of [1000,320,240]) {
      const page=await browser.newPage();await setup(page,width);
      await page.addStyleTag({content:'*{transition-duration:0s!important}'});
      const root=page.locator('[x-nx-float]'), body=page.locator('[x-nx-float-body]');
      const frame=await root.boundingBox(), image=await body.boundingBox(), deck=await page.locator('[x-nx-float-foldgrid]').boundingBox();
      // The picture has everything the deck rows leave: the full width, and the height down to them.
      assert.ok(image.width>=frame.width-18);
      assert.ok(image.y-frame.y<=10,'nothing sits over the picture');
      assert.ok(deck.y>=image.y+image.height-1,'the deck rows are under the picture, never on it');
      assert.ok(deck.y+deck.height<=frame.y+frame.height+1 && deck.x>=frame.x && deck.x+deck.width<=frame.x+frame.width+1,'the deck rows stay inside the frame');
      const mini=await page.locator('[x-nx-float-foldgrip]').boundingBox();
      assert.ok(mini.y>=image.y+image.height-1 && deck.y>=mini.y+mini.height-1,'top to bottom: the picture, the mini bar, the two rows');
      assert.ok(image.height>=frame.height-deck.height-mini.height-6,'only the mini bar and the deck rows take height from the picture');
      await page.mouse.move(width-1,699);
      const groups=['[x-nx-float-headbtns="l"]'], shown=['[x-nx-float-head]','[x-nx-float-nav="main"]'];
      for(const selector of shown)assert.equal(await page.locator(selector).evaluate(n=>getComputedStyle(n).opacity),'0');
      await page.mouse.move(frame.x+frame.width/2,frame.y+frame.height/2);
      for(const selector of shown)assert.equal(await page.locator(selector).evaluate(n=>getComputedStyle(n).opacity),'1');
      assert.equal(await page.locator('[x-nx-float-foldgrid]').evaluate(n=>getComputedStyle(n).opacity),'1','the deck rows show while the viewer is in use');
      const rects=await root.locator('[x-nx-float-head] button,[x-nx-float-foldgrid] button').evaluateAll(nodes=>nodes.map(node=>{
        const r=node.getBoundingClientRect();return {kind:node.getAttribute('x-nx-float-btn'),x:r.x,y:r.y,right:r.right,bottom:r.bottom};
      }));
      assert.equal(rects.filter(r=>r.right>r.x).length,9,'three on the picture, six on the deck (대사 and 음악 only while that sound is on)');
      const drawn=rects.filter(r=>r.right>r.x);
      for(const r of drawn)assert.ok(r.x>=frame.x && r.y>=frame.y && r.right<=frame.x+frame.width+1 && r.bottom<=frame.y+frame.height+1,r.kind+' stays inside the frame');
      for(let i=0;i<drawn.length;i++)for(let j=i+1;j<drawn.length;j++) {
        const a=drawn[i],b=drawn[j];
        assert.ok(a.right<=b.x || b.right<=a.x || a.bottom<=b.y || b.bottom<=a.y,a.kind+' cannot overlap '+b.kind);
      }
      // On the picture, over its foot: its reroll, its shot tags, 크게. On the deck: the first row, then three.
      const tools=await page.locator(groups[0]+' button').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {y:r.y,bottom:r.bottom};}));
      assert.ok(tools.every(r=>r.y>image.y+image.height/2 && r.bottom<image.y+image.height),'the picture\'s chips sit over its foot');
      assert.deepEqual(await page.locator(groups[0]+' button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('x-nx-float-btn'))),['single','shot','full']);
      assert.deepEqual(await page.locator('[x-nx-float-foldgrid] button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('x-nx-float-btn'))),['pic','voice','music','char','counts','tag','regen','stop']);
      assert.deepEqual(await page.locator('[x-nx-float-foldgrid] button:visible').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('x-nx-float-btn'))),['pic','char','counts','tag','regen','stop'],'no sound on: no 대사, no 음악');
      for(const selector of groups) {
        const tops=await page.locator(selector+' button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
        assert.ok(tops.every(top=>top===tops[0]),'each corner group stays on one line');
      }
      const rows=await page.locator('[x-nx-float-foldgrid] button:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {top:r.top,w:r.width,h:r.height};}));
      assert.ok(rows.slice(0,3).every(r=>r.top===rows[0].top) && rows.slice(3).every(r=>r.top===rows[3].top) && rows[3].top>rows[0].top,'two rows: the first, then three');
      assert.ok(Math.abs(rows[0].w*3-rows[3].w*3)<=3,'with three in each row they are as wide as each other');
      assert.ok(rows.every(r=>r.h>=44),'a deck button is tall enough for a finger');
      assert.equal(await page.locator('[x-nx-float-btn="pic"]').getAttribute('x-nx-float-active'),'true','그림 is lit while the picture is up');
      for(const [w,h] of [[832,1216],[1216,832],[1024,1024]]) {
        await body.locator('img').evaluate((node,{w,h})=>{node.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#7132f5"/><stop offset="1" stop-color="#e2e8f0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/4}" fill="#fff" opacity=".45"/></svg>`);},{w,h});
        await page.screenshot({path:`.test-build/float-overlay-${width}-${w}x${h}.png`});
        assert.deepEqual(await body.boundingBox(),image,'image aspect ratio cannot move the controls');
      }
      await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="tag"]').click();
      await page.waitForFunction(()=>fixture.calls.some(c=>c[0]==='tag'));
      await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="stop"]').click();
      await page.waitForFunction(()=>fixture.calls.some(c=>c[0]==='stop'));
      await page.evaluate(()=>fixture.api.dispose());await page.close();
    }
  }finally{await browser.close();}
});

test('인물 is a popup of one size whatever its list holds; 설정\'s style picker is as tall as its tiles up to that, and 설정 alone keeps its own size',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await page.evaluate(()=>{window.deck={state:{voice:false,music:false,cards:true},opened:[],watchers:[]};window.__OMNI_SOUND_DECK__={state:()=>window.deck.state,watch:fn=>{window.deck.watchers.push(fn);return()=>{};},dock:slots=>{window.deck.slots=slots;},open:kind=>{window.deck.opened.push(kind);}};});
    await setup(page,320);
    const paint=async rows=>{await page.evaluate(async rows=>{await window.deck.slots.panel.setInnerHTML('<div style="height:'+(rows*40)+'px">list</div>');window.deck.slots.resized();await fixture.api.apply();},rows);};
    const card=()=>page.locator('[x-nx-float-card]').boundingBox();
    const frame=await page.locator('[x-nx-float]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="char"]');
    await paint(1);
    const short=await card();
    await paint(30);
    const long=await card();
    assert.equal(Math.round(short.height),Math.round(long.height),'인물 is one size, a short list or a long one');
    assert.ok(short.height>frame.height/2,'as tall as the card can be over the picture: '+short.height);
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),frame,'the deck itself never moves');
    // 설정: its own size, then the picker over it, as tall as its tiles (a few styles: a short popup, not a tall empty
    // one), at most as tall as 인물 (many: the rest scroll), then back.
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    await paint(2);
    const own=await card();
    assert.ok(own.height<short.height,'설정 alone is its own size');
    await page.evaluate(async()=>{window.deck.slots.tall(true);await fixture.api.apply();});
    await paint(3);
    const few=await card();
    assert.ok(few.height<short.height-20,'a few styles: the popup is no taller than they need: '+few.height+' vs '+short.height);
    await paint(30);
    assert.equal(Math.round((await card()).height),Math.round(short.height),'many styles: as tall as it can be, the rest scrolling');
    await paint(3);
    assert.equal(Math.round((await card()).height),Math.round(few.height),'opened again with the same list: the same size');
    assert.equal(await page.locator('[x-nx-float-quick]').isVisible(),false,'its own row waits under the picker');
    await page.evaluate(async()=>{window.deck.slots.tall(false);await fixture.api.apply();});
    await paint(2);
    assert.equal(Math.round((await card()).height),Math.round(own.height),'and back to its size');
    assert.equal(await page.locator('[x-nx-float-quick]').isVisible(),true);
  } finally {await browser.close();}
});

test('a resize keeps the frame where it is drawn, though its saved place is lower (lifted to fit the screen)',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    // Saved 400 down with 560 of height on a 700 high screen: drawn lifted to 140.
    await setup(page,1000,true,runtime,{geo:{left:10,top:400,w:360,h:560}});
    const frame=()=>page.locator('[x-nx-float]').boundingBox();
    const before=await frame();
    assert.equal(Math.round(before.y),140);
    const resize=async(dx,dy)=>{
      const r=await page.locator('[x-nx-float-resize]').boundingBox(), x=r.x+r.width/2, y=r.y+r.height/2;
      await page.locator('body').dispatchEvent('pointerdown',{clientX:x,clientY:y,button:0});
      await page.waitForTimeout(80);
      await page.locator('body').dispatchEvent('pointermove',{clientX:x+dx/2,clientY:y+dy/2,button:0});
      await page.locator('body').dispatchEvent('pointermove',{clientX:x+dx,clientY:y+dy,button:0});
      await page.waitForTimeout(80);
      await page.locator('body').dispatchEvent('pointerup',{clientX:x+dx,clientY:y+dy,button:0});
      await page.waitForTimeout(150);await page.evaluate(()=>fixture.api.apply());
    };
    await resize(-30,-40);
    const smaller=await frame();
    assert.equal(Math.round(smaller.y),140,'smaller: the top stays (it dropped toward the saved 400)');
    assert.equal(Math.round(smaller.height),520);
    await resize(20,30);
    assert.equal(Math.round((await frame()).y),140,'and taller again: still there');
    assert.equal(Math.round((await frame()).height),550,'it can grow again (from where it is drawn, the room below is counted)');
  } finally {await browser.close();}
});

test('a fast pull the browser cancels (its point 0,0) leaves the viewer where the finger took it; a grab just past the corner resizes',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await setup(page,1000,true,runtime,{geo:{left:200,top:60,w:360,h:520}});
    const frame=()=>page.locator('[x-nx-float]').boundingBox();
    const fire=(kind,x,y)=>page.locator('body').dispatchEvent(kind,{clientX:x,clientY:y,button:0});
    // A move from the head, then the browser cancels the touch with a point of 0,0.
    const head=await page.locator('[x-nx-float-head]').boundingBox(), start=await frame();
    const hx=head.x+head.width/2, hy=head.y+head.height/2;
    await fire('pointerdown',hx,hy);await page.waitForTimeout(80);
    await fire('pointermove',hx+30,hy+20);await fire('pointermove',hx+60,hy+40);await page.waitForTimeout(80);
    await fire('pointercancel',0,0);await page.waitForTimeout(150);await page.evaluate(()=>fixture.api.apply());
    const moved=await frame();
    assert.deepEqual([Math.round(moved.x),Math.round(moved.y)],[Math.round(start.x)+60,Math.round(start.y)+40],'where the last move left it, not the top-left');
    // A grab 6 px past the bottom-right corner, pulled out: a resize, the frame where it was.
    const corner=await page.locator('[x-nx-float-resize]').boundingBox(), cx=corner.x+corner.width+6, cy=corner.y+corner.height+6;
    await fire('pointerdown',cx,cy);await page.waitForTimeout(80);
    await fire('pointermove',cx+20,cy+20);await fire('pointermove',cx+40,cy+40);await page.waitForTimeout(80);
    await fire('pointerup',cx+40,cy+40);await page.waitForTimeout(150);await page.evaluate(()=>fixture.api.apply());
    const grown=await frame();
    assert.deepEqual([Math.round(grown.x),Math.round(grown.y)],[Math.round(moved.x),Math.round(moved.y)],'it did not move');
    assert.deepEqual([Math.round(grown.width),Math.round(grown.height)],[Math.round(moved.width)+40,Math.round(moved.height)+40],'it grew');
  } finally {await browser.close();}
});

test('인물 with the 2.0 window there opens 이 채팅 노트 on its 인물 tab, and the deck opens no card of its own',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await page.evaluate(()=>{window.asked=[];window.__OMNI_UI2_OPEN__=async spec=>{window.asked.push(spec);return true;};window.deck={state:{voice:false,music:false,cards:true},opened:[],watchers:[]};window.__OMNI_SOUND_DECK__={state:()=>window.deck.state,watch:fn=>{window.deck.watchers.push(fn);return()=>{};},dock:slots=>{window.deck.slots=slots;},open:kind=>{window.deck.opened.push(kind);}};});
    await setup(page,320);
    const frame=await page.locator('[x-nx-float]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="char"]');
    await page.waitForFunction(()=>window.asked.length>0);
    // With who the reply being read names, for its search (as 1.x's 옷 상태 search was filled).
    assert.deepEqual(await page.evaluate(()=>window.asked.map(({people,...spec})=>({...spec,people:typeof people}))),[{place:'notes',sheet:'note',tab:1,people:'function'}]);
    assert.equal(await page.locator('[x-nx-float-card]').isVisible(),false,'no 인물 card in the deck');
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),frame,'the deck keeps its size');
  } finally {await browser.close();}
});

test('대사 and 음악 are deck buttons only while that sound is on; their card is painted by the sound side, told which one is open',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    // What src/services/sound-deck.ts is to the deck: which sound is on, the slots it is handed, the card it is told of.
    await page.evaluate(()=>{window.deck={state:{voice:false,music:false},opened:[],docks:[],watchers:[]};window.__OMNI_SOUND_DECK__={state:()=>window.deck.state,watch:fn=>{window.deck.watchers.push(fn);return()=>{window.deck.stopped=true;};},dock:slots=>{window.deck.docks.push(slots);window.deck.slots=slots;},open:kind=>{window.deck.opened.push(kind);}};});
    await setup(page,320);
    const row=()=>page.locator('[x-nx-float-foldgrid] button:visible').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('x-nx-float-btn')));
    assert.deepEqual(await row(),['pic','char','counts','tag','regen','stop']);
    assert.equal(await page.evaluate(()=>!!window.deck.slots?.card&&!!window.deck.slots?.mini&&typeof window.deck.slots.toggle==='function'),true,'the deck hands the sound side its card and mini bar slots');
    assert.equal(await page.locator('[x-nx-float-minilabel]').isVisible(),true,'no voice: the mini bar names the deck');
    // TTS comes on: the sound side says so, and 대사 is there; BGM too, and 음악.
    await page.evaluate(async()=>{window.deck.state={voice:true,music:false};for(const fn of window.deck.watchers)fn();await fixture.api.apply();});
    assert.deepEqual(await row(),['pic','voice','char','counts','tag','regen','stop']);
    assert.equal(await page.locator('[x-nx-float-minilabel]').isVisible(),false);
    assert.equal(await page.locator('[x-nx-float-mini]').evaluate(n=>getComputedStyle(n).display),'flex','what is being read is written by the sound side, into its slot');
    await page.evaluate(async()=>{window.deck.state={voice:true,music:true};for(const fn of window.deck.watchers)fn();await fixture.api.apply();});
    assert.deepEqual(await row(),['pic','voice','music','char','counts','tag','regen','stop']);
    const widths=await page.locator('[x-nx-float-foldgrid] button:visible').evaluateAll(nodes=>nodes.slice(0,5).map(n=>Math.round(n.getBoundingClientRect().width)));
    assert.ok(Math.max(...widths)-Math.min(...widths)<=1,'five share the row evenly: '+widths);
    const rows=await page.locator('[x-nx-float-foldgrid]').boundingBox(), frame=await page.locator('[x-nx-float]').boundingBox();
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="voice"]');
    assert.equal(await page.evaluate(()=>window.deck.opened.at(-1)),'voice');
    assert.equal(await page.locator('[x-nx-float-sound]').evaluate(n=>getComputedStyle(n).display),'block','the sound slot is the card');
    assert.equal(await page.locator('[x-nx-float-quick]').isVisible(),false);
    assert.equal(await page.locator('[x-nx-float-btn="voice"]').getAttribute('x-nx-float-active'),'true');
    assert.deepEqual(await page.locator('[x-nx-float-foldgrid]').boundingBox(),rows,'a card opening moves no row');
    assert.deepEqual(await page.locator('[x-nx-float]').boundingBox(),frame);
    // One card at a time: 음악 takes its place, 설정 is the deck's own (the sound side is told no card of its is open).
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="music"]');
    assert.equal(await page.evaluate(()=>window.deck.opened.at(-1)),'music');
    assert.equal(await page.locator('[x-nx-float-btn="voice"]').getAttribute('x-nx-float-active'),'false');
    await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="counts"]');
    assert.equal(await page.evaluate(()=>window.deck.opened.at(-1)),'quick','설정 is told too: its panel is painted by the plugin');
    assert.equal(await page.locator('[x-nx-float-sound]').isVisible(),false);
    assert.equal(await page.locator('[x-nx-float-quick]').isVisible(),true);
    // The sound side may ask for its card (a tap on the line in the mini bar), and its card is no handle: a press on it moves nothing.
    await page.evaluate(async()=>{window.deck.slots.toggle('voice');await fixture.api.apply();});
    assert.equal(await page.evaluate(()=>window.deck.opened.at(-1)),'voice');
    await page.evaluate(async()=>{document.querySelector('[x-nx-float-sound]').innerHTML='<div style="height:120px">card</div>';window.deck.slots.resized();await fixture.api.apply();});
    await page.waitForTimeout(300);
    const card=await page.locator('[x-nx-float-card]').boundingBox();
    await page.locator('body').dispatchEvent('pointerdown',{clientX:card.x+card.width/2,clientY:card.y+card.height/2,button:0});
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>fixture.api.dragCount()),0,'a press on a card starts no drag');
    await page.locator('body').dispatchEvent('pointerup',{clientX:card.x+card.width/2,clientY:card.y+card.height/2});
    // TTS goes off with its card open: the button and the card go.
    await page.evaluate(async()=>{window.deck.state={voice:false,music:true};for(const fn of window.deck.watchers)fn();await fixture.api.apply();});
    assert.deepEqual(await row(),['pic','music','char','counts','tag','regen','stop']);
    assert.equal(await page.locator('[x-nx-float-card]').isVisible(),false,'its card goes with it');
    assert.equal(await page.evaluate(()=>window.deck.opened.at(-1)),'');
    await page.evaluate(()=>fixture.api.dispose());
    assert.equal(await page.evaluate(()=>window.deck.docks.at(-1)),null,'gone, the deck says so: the sound side has its own window again');
    assert.equal(await page.evaluate(()=>window.deck.stopped),true);
  }finally{await browser.close();}
});

test('★ on the picture is that picture\u2019s favourite, lit while it is one; a running job is said on the mini bar and goes when it ends',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page,320);
    await page.evaluate(()=>{fixture.t.backendSettings.card.picture_favorites=true;return fixture.api.ensure();});
    const star=page.locator('[x-nx-float-head] [x-nx-float-btn="fav"]');
    await page.mouse.move(100,200);await page.evaluate(()=>fixture.api.apply());
    const shown=await page.evaluate(()=>fixture.api.state().id);
    assert.notEqual(await star.getAttribute('x-nx-float-active'),'true','not a favourite yet');
    await clickAt(page,'[x-nx-float-head] [x-nx-float-btn="fav"]');
    await page.waitForFunction(()=>document.querySelector('[x-nx-float-btn="fav"]').getAttribute('x-nx-float-active')==='true');
    assert.deepEqual(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==='fav')),[['fav',shown]],'the picture shown is the one made a favourite');
    await clickAt(page,'[x-nx-float-head] [x-nx-float-btn="fav"]');
    await page.waitForFunction(()=>document.querySelector('[x-nx-float-btn="fav"]').getAttribute('x-nx-float-active')==='false');
    // A job: its stage and how far it is, on the mini bar; done, nothing is said.
    const job=page.locator('[x-nx-float-job]');
    assert.equal(await job.isVisible(),false);
    await page.evaluate(()=>{fixture.t.jobProgress={state:'generating',stage:'이미지 생성',shot:'2/4'};return fixture.api.apply();});
    assert.equal(await job.textContent(),'이미지 생성 2/4');
    assert.equal(await job.isVisible(),true);
    const bar=await page.locator('[x-nx-float-foldgrip]').boundingBox(),chip=await job.boundingBox();
    assert.ok(chip.x>=bar.x&&chip.x+chip.width<=bar.x+bar.width&&chip.y>=bar.y&&chip.y+chip.height<=bar.y+bar.height,'the chip sits on the mini bar');
    await page.evaluate(()=>{fixture.t.jobProgress={state:'done'};return fixture.api.apply();});
    assert.equal(await job.isVisible(),false,'the job done, the chip goes');
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});

test('building the viewer crosses the bridge in a few rounds, not one per node',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();await setup(page,1000,true,runtime,{rounds:true});
    const rounds=await page.evaluate(()=>fixture.stats.rounds);
    // Each round is one host round trip; on RisuNest one cost ~35ms. Building every
    // node and listener one after another took ~90 rounds (measured 1.4s there).
    assert.ok(rounds<=60,'first mount took '+rounds+' rounds');
    assert.equal(await page.locator('[x-nx-float] [x-nx-float-head] [x-nx-float-headbtns="l"] [x-nx-float-reroll]').count(),1,'the tree is still built in order');
    await page.evaluate(()=>fixture.api.dispose());
  }finally{await browser.close();}
});


// ‹ › and the dots: a chat of 21 messages, pictures in 2 (x,y), 9 (z) and 15 (w1..w3).
// Risu has drawn only 8..20; showing the oldest drawn one draws the rest, as Risu does.
async function setupNav(page, runtimeSource = runtime) {
  await setup(page, 1000, true, runtimeSource);
  await page.evaluate(() => {
    const shots = {2: ['x', 'y'], 9: ['z'], 15: ['w1', 'w2', 'w3']};
    const img = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E';
    const msg = i => `<div class="risu-chat" data-chat-index="${i}" data-chat-id="m${i}" style="min-height:300px"><div class="chattext">text ${i}`
      + (shots[i] || []).map(id => `<div class="shot" x-inlay-inline-shot="${id}" data-inlay-inline-shot="${id}"><img src="${img}#${id}"></div>`).join('') + '</div></div>';
    const screen = document.querySelector('.default-chat-screen');
    screen.innerHTML = Array.from({length: 13}, (_, i) => msg(i + 8)).join('');
    fixture.chat = {message: Array.from({length: 21}, (_, i) => ({data: 'line ' + i + (shots[i] || []).map(id => `\n[[@inray::${id}::inxshot_${id}::512::768]]`).join('')}))};
    fixture.onScrollInto = node => {
      if (node.matches('.risu-chat[data-chat-index="8"]') && !screen.querySelector('[data-chat-index="0"]'))
        setTimeout(() => node.insertAdjacentHTML('beforebegin', Array.from({length: 8}, (_, i) => msg(i)).join('')), 50);
    };
  });
  const center = async id => page.evaluate(id => {
    const node = document.querySelector(`[x-inlay-inline-shot="${id}"]`);
    if (!node) return false;
    const r = node.getBoundingClientRect();
    return r.top < 700 && r.bottom > 0;
  }, id);
  const look = () => page.evaluate(() => ({
    id: fixture.api.state().id,
    dots: document.querySelector('[x-nx-float-nav="main"] [x-nx-float-dots]').textContent,
    count: document.querySelector('[x-nx-float-nav="main"] [x-nx-float-count]').textContent,
    info: getComputedStyle(document.querySelector('[x-nx-float-navinfo]')).display,
    nextOff: document.querySelector('[x-nx-float-nav="main"]').getAttribute('x-nx-float-next-off'),
    prevOff: document.querySelector('[x-nx-float-nav="main"]').getAttribute('x-nx-float-prev-off'),
    reads: fixture.stats.chatReads || 0,
  }));
  const settle = async () => {
    await page.evaluate(() => new Promise(r => setTimeout(r, 30)));
    await page.evaluate(() => fixture.api.scan());
    await page.evaluate(() => fixture.api.apply());
  };
  const press = async (kind, where = 'main') => {
    await clickAt(page, `[x-nx-float-nav="${where}"] [x-nx-float-btn="${kind}"]`);
    await settle();
  };
  return {center, look, press, settle};
}

test('‹ › step through a message\'s pictures and on to the next message\'s, the chat following; the dots count one message', async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const page = await browser.newPage();
    const {center, look, press, settle} = await setupNav(page);
    // Reading w2: its message's three dots, the second filled, and no chat read for it.
    await page.evaluate(() => { document.querySelector('[x-inlay-inline-shot="w2"]').scrollIntoView({block: 'center'}); return fixture.api.scan(); });
    await page.evaluate(() => fixture.api.apply());
    assert.deepEqual(await look(), {id: 'w2', dots: '○●○', count: '2/3', info: 'flex', nextOff: 'false', prevOff: 'false', reads: 0});
    // › within the message, then at the chat's last picture: dimmed, nothing moves.
    await press('next');
    assert.deepEqual(await look(), {id: 'w3', dots: '○○●', count: '3/3', info: 'flex', nextOff: 'true', prevOff: 'false', reads: 1});
    assert.ok(await center('w3'), 'the chat follows to w3');
    await press('next');
    assert.equal((await look()).id, 'w3', 'the last picture stays');
    // ‹ across messages: back through w2, w1 to z (one picture: no dots); the chat read once.
    await press('prev'); await press('prev');
    assert.deepEqual(await look(), {id: 'w1', dots: '●○○', count: '1/3', info: 'flex', nextOff: 'false', prevOff: 'false', reads: 1});
    await press('prev');
    const z = await look();
    assert.equal(z.id, 'z');
    assert.equal(z.info, 'none', 'one picture in the message: no dots');
    assert.ok(await center('z'), 'the chat follows to message 9');
    // Message 2 is not drawn yet: ‹ pulls the older messages in and lands on its last picture.
    await press('prev');
    await page.waitForFunction(() => { const n = document.querySelector('[x-inlay-inline-shot="y"]'); if (!n) return false; const r = n.getBoundingClientRect(); return r.top < 700 && r.bottom > 0; });
    await settle();
    assert.deepEqual(await look(), {id: 'y', dots: '○●', count: '2/2', info: 'flex', nextOff: 'false', prevOff: 'false', reads: 1});
    await press('prev');
    assert.deepEqual(await look(), {id: 'x', dots: '●○', count: '1/2', info: 'flex', nextOff: 'false', prevOff: 'true', reads: 1}, 'the first picture dims ‹');

    // Two taps on the picture bring the chat back to it after reading elsewhere.
    await page.evaluate(() => { document.querySelector('.default-chat-screen').scrollTop = 1e6; });
    assert.equal(await center('x'), false);
    const stage = await page.locator('[x-nx-float-body]').boundingBox();
    const tap = () => page.locator('body').dispatchEvent('click', {clientX: stage.x + stage.width / 2, clientY: stage.y + stage.height / 2, button: 0});
    await tap(); await page.evaluate(() => new Promise(r => setTimeout(r, 450))); await tap();
    assert.equal(await center('x'), false, 'two taps far apart in time are not a double tap');
    await tap(); await tap();
    await page.waitForFunction(() => { const r = document.querySelector('[x-inlay-inline-shot="x"]').getBoundingClientRect(); return r.top < 700 && r.bottom > 0; });
    assert.equal((await look()).id, 'x');

    // With the picture folded there is no live index. Opening follows the new reading point.
    const toggle = () => clickAt(page, '[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
    await toggle();
    assert.equal(await page.locator('[x-nx-float-nav="fold"]').count(), 0);
    assert.equal(await page.locator('[x-nx-float-nav="main"]').isVisible(), false);
    const before = await page.evaluate(() => {
      const passes = fixture.api.passes();
      document.querySelector('[x-inlay-inline-shot="y"]').scrollIntoView({block:'center'});
      document.querySelector('.default-chat-screen').dispatchEvent(new Event('scrollend'));
      return passes;
    });
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(() => fixture.api.passes()), before);
    assert.equal((await look()).id, 'x');
    await toggle();
    await page.waitForFunction(() => fixture.api.state().id === 'y');
    await settle();
    assert.equal((await look()).count, '2/2');
    assert.ok(await center('y'));
    await page.evaluate(() => fixture.api.dispose());
  } finally { await browser.close(); }
});

async function verifyNavHold(page, runtimeSource) {
  const {settle} = await setupNav(page, runtimeSource);
  await page.evaluate(() => { document.querySelector('[x-inlay-inline-shot="w2"]').scrollIntoView({block: 'center'}); return fixture.api.scan(); });
  await clickAt(page, '[x-nx-float-nav="main"] [x-nx-float-btn="next"]');
  await page.evaluate(() => new Promise(r => setTimeout(r, 30)));
  // The scroll lands with the neighbour nearer the middle (the chat's end can stop it short).
  await page.evaluate(() => { document.querySelector('[x-inlay-inline-shot="w2"]').scrollIntoView({block: 'center'}); });
  await settle();
  assert.equal(await page.evaluate(() => fixture.api.state().id), 'w3', 'the pressed picture stays while its scroll settles');
}

test('the scroll a ‹ › press causes cannot swap the picture back; the hold guard detects its removal', async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const page = await browser.newPage(); await verifyNavHold(page, runtime); await page.close();
    const broken = runtime.replace('if (nxFloatNavHold && Date.now() < nxFloatNavHold.until && best.id !== nxFloatNavHold.id) return;', '');
    assert.notEqual(broken, runtime);
    const bad = await browser.newPage();
    await assert.rejects(() => verifyNavHold(bad, broken), /the pressed picture stays/);
  } finally { await browser.close(); }
});

// PocketRisu/Risu (Chats.svelte): each message sits in its own div.chat-message-container
// [x-hashed] under one list; a message that changes (stream end, a bake) gets a new
// wrapper and the old one is removed. The viewer has to hear that list, not the
// first message's own wrapper.
async function verifyWrappedList(page, runtimeSource = runtime, {settleMs = 0, redo = true, fresh = true} = {}) {
  await setup(page, 1000, true, runtimeSource);
  const img = id => `<img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E#${id}">`;
  const wrap = (i, shot) => `<div class="chat-message-container" x-hashed="h${i}${shot || ''}"><div class="risu-chat" data-chat-index="${i}" data-chat-id="m${i}" style="min-height:400px"><div class="chattext">text ${i}`
    + (shot ? `<div class="shot" x-inlay-inline-shot="${shot}" data-inlay-inline-shot="${shot}">${img(shot)}</div>` : '') + '</div></div></div>';
  await page.evaluate(html => { document.querySelector('.default-chat-screen').innerHTML = '<div class="list">' + html + '</div>'; },
    [0, 1, 2, 3, 4, 5].map(i => wrap(i, i === 3 ? 'old' : '')).join(''));
  await page.evaluate(() => new Promise(r => setTimeout(r, 20)));
  await page.evaluate(() => { document.querySelector('[x-inlay-inline-shot="old"]').scrollIntoView({block: 'center'}); return fixture.api.scan(); });
  assert.equal(await page.evaluate(() => fixture.api.state().id), 'old');
  // The scroll's own end, heard and read, before the list changes.
  await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
  await page.evaluate(() => fixture.api.scan());
  // The message on screen is baked again, nothing scrolled: only the list's watch can tell the viewer.
  if (redo) {
    await page.evaluate(html => { const old = document.querySelector('[x-hashed="h3old"]'); old.insertAdjacentHTML('afterend', html); old.remove(); }, wrap(3, 'redo'));
    await page.evaluate(() => new Promise(r => setTimeout(r, 300)));
    assert.equal(await page.evaluate(() => fixture.api.state().id), 'redo', 'the list\'s watch hears a message redrawn in a new wrapper');
  }
  if (!fresh) { await page.evaluate(() => fixture.api.dispose()); return; }
  // Message 4 is baked: Risu swaps its wrapper for a new one holding the picture.
  await page.evaluate(html => { const old = document.querySelector('[x-hashed="h4"]'); old.insertAdjacentHTML('afterend', html); old.remove(); }, wrap(4, 'fresh'));
  await page.evaluate(() => new Promise(r => setTimeout(r, 20)));
  await page.evaluate(() => { document.querySelector('[x-inlay-inline-shot="fresh"]').scrollIntoView({block: 'center'}); return fixture.api.scan(); });
  if (settleMs) { await page.evaluate(ms => new Promise(r => setTimeout(r, ms)), settleMs); await page.evaluate(() => fixture.api.scan()); }
  assert.equal(await page.evaluate(() => fixture.api.state().id), 'fresh', 'a picture baked after the viewer opened is found');
  await page.evaluate(() => fixture.api.dispose());
}

test('a message Risu redraws in a new wrapper (stream end, bake) is read again; the guard detects watching the wrong parent', async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const page = await browser.newPage(); await verifyWrappedList(page); await page.close();
    const climb = "if (wrapped && list) {";
    const noClimb = runtime.replace(climb, 'if (false) {');
    assert.notEqual(noClimb, runtime);
    let p = await browser.newPage();
    await assert.rejects(() => verifyWrappedList(p, noClimb, {fresh: false}), /the list's watch hears a message redrawn/, 'watching the wrapper misses the swap');
    await p.close();
    // The recount at a scroll's end alone still recovers, a scan later.
    p = await browser.newPage(); await verifyWrappedList(p, noClimb, {settleMs: 300, redo: false}); await p.close();
    const neither = noClimb.replace('function nxFloatScrollEnded() { nxFloatShotsDirty = true;', 'function nxFloatScrollEnded() {');
    assert.notEqual(neither, noClimb);
    p = await browser.newPage();
    await assert.rejects(() => verifyWrappedList(p, neither, {settleMs: 300, redo: false}), /a picture baked after the viewer opened/, 'without either the stale list stays');
    await p.close();
  } finally { await browser.close(); }
});

// 그림 창 (card.picture_window, tools/vendor-patches/float-viewer-picture.js; mock .claude/picture-only-mock.html).
test('그림 창: alone, the window is the picture with its buttons in its corners and a card beside it; with, the picture hangs beside the deck and 그림 folds it',async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  const overlap=(a,b)=>!(a.x+a.width<=b.x+1 || b.x+b.width<=a.x+1 || a.y+a.height<=b.y+1 || b.y+b.height<=a.y+1);
  try {
    for(const width of [1000,390]) {
      const page=await browser.newPage();await setup(page,width);
      await page.addStyleTag({content:'*{transition-duration:0s!important}'});
      const shown=async selector=>page.locator(selector).first().evaluate(n=>getComputedStyle(n).display!=='none');
      // 그림 창만: no deck, the frame as tall as the picture is for its width.
      await page.evaluate(()=>{fixture.t.backendSettings.card.picture_window='alone';return fixture.api.apply();});
      const root=page.locator('[x-nx-float]'), body=page.locator('[x-nx-float-body]');
      // The picture painted with it off is copied in again so its shape is read (a scan, a moment later).
      await page.waitForTimeout(400);await page.evaluate(()=>fixture.api.apply());
      const frame=await root.boundingBox(), stage=await body.boundingBox();
      assert.equal(await shown('[x-nx-float-foldgrid]'),false,'alone: no deck rows');
      assert.equal(await shown('[x-nx-float-foldgrip]'),false,'alone: no mini bar');
      assert.ok(Math.abs(stage.width-frame.width)<=3 && Math.abs(stage.height-frame.height)<=3,'alone: the picture is the whole window');
      const img=await page.locator('.shot img').first().boundingBox();
      assert.ok(Math.abs(frame.height/frame.width-img.height/img.width)<0.05,'alone: the window has the picture\'s shape (no empty band)');
      await page.mouse.move(frame.x+frame.width/2,frame.y+frame.height/2);
      assert.equal(await page.locator('[x-nx-float-pvui]').evaluate(n=>getComputedStyle(n).opacity),'1','its buttons show over the picture while it is hovered');
      const corners=await page.locator('[x-nx-float-pvc] button:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {kind:n.getAttribute('x-nx-float-btn'),x:r.x,y:r.y,right:r.right,bottom:r.bottom};}));
      for(const r of corners)assert.ok(r.x>=frame.x-1 && r.y>=frame.y-1 && r.right<=frame.x+frame.width+1 && r.bottom<=frame.y+frame.height+1,r.kind+' stays on the picture');
      assert.deepEqual(corners.map(r=>r.kind).sort(),(frame.width<240?['pv-fold','pv-full','pv-menu','pv-single']:['pv-fold','pv-full','pv-menu','pv-shot','pv-single']).sort());
      await page.screenshot({path:`.test-build/picture-alone-${width}.png`});
      // ⋯ › 설정: the list goes, the card opens beside the picture, never over it.
      await clickAt(page,'[x-nx-float-btn="pv-menu"]');
      assert.equal(await shown('[x-nx-float-pvmenu]'),true,'⋯ opens its list');
      await page.screenshot({path:`.test-build/picture-alone-menu-${width}.png`});
      await clickAt(page,'[x-nx-float-pvmenu] [x-nx-float-btn="pv-counts"]');
      assert.equal(await shown('[x-nx-float-pvmenu]'),false,'a card from the list puts the list away');
      const card=await page.locator('[x-nx-float-card]').boundingBox();
      assert.ok(card && !overlap(card,frame),'the card is beside the picture, not over it');
      assert.ok(card.x>=-1 && card.x+card.width<=width+1,'the card stays on the screen');
      await page.screenshot({path:`.test-build/picture-alone-card-${width}.png`});
      await clickAt(page,'[x-nx-float-pvmenu] [x-nx-float-btn="pv-counts"]').catch(()=>{});
      await page.evaluate(()=>fixture.api.apply());
      // − folds the window to its mark.
      await clickAt(page,'[x-nx-float-btn="pv-fold"]');
      assert.equal(await page.evaluate(()=>globalThis.__nxFloatState().compact),true,'− folds the picture window to its mark');
      await tapMark(page);
      // Omni 창과 같이: the deck as with the picture away, the picture beside it; 그림 folds and brings it back.
      await page.evaluate(()=>{fixture.t.backendSettings.card.picture_window='with';return fixture.api.apply();});
      const deck=await root.boundingBox(), pic=await body.boundingBox();
      assert.equal(await shown('[x-nx-float-foldgrid]'),true,'with: the deck rows are there');
      assert.ok(pic && !overlap(pic,deck),'with: the picture hangs beside the deck, not in it');
      assert.ok(pic.x>=-1 && pic.y>=-1 && pic.x+pic.width<=width+1,'with: the picture stays on the screen');
      assert.equal(await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="pic"]').getAttribute('x-nx-float-active'),'true','그림 is lit while the picture is up');
      assert.equal(await shown('[x-nx-float-btn="pv-menu"]'),false,'with: no ⋯ on the picture (the deck holds all of it)');
      await page.screenshot({path:`.test-build/picture-with-${width}.png`});
      await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
      assert.equal(await shown('[x-nx-float-body]'),false,'그림 folds the picture away');
      await clickAt(page,'[x-nx-float-foldgrid] [x-nx-float-btn="pic"]');
      assert.equal(await shown('[x-nx-float-body]'),true,'그림 brings it back');
      await page.mouse.move(pic.x+pic.width/2,pic.y+pic.height/2);
      await clickAt(page,'[x-nx-float-btn="pv-fold"]');
      assert.equal(await shown('[x-nx-float-body]'),false,'− on the picture folds it away');
      assert.equal(await page.locator('[x-nx-float-foldgrid] [x-nx-float-btn="pic"]').getAttribute('x-nx-float-active'),'false','and 그림 goes off with it');
      await page.evaluate(()=>fixture.api.dispose());await page.close();
    }
  }finally{await browser.close();}
});
