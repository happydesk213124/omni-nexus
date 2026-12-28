import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

test('SafeDOM direct input ignores blank clicks, survives replacement and isolates document-only hosts',async()=>{
  const built=await build({stdin:{contents:`import {installHostInput} from './src/services/host-input';
    import {hideJobControls,hideBatchControls} from './src/services/wait-controls';
    import {waitDisplayRegexScript} from './src/domain/inray-display';
    Object.assign(window,{installHostInput,hideJobControls,hideBatchControls,waitDisplayRegexScript});`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'});
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  const errors=[];
  async function open(legacy=false,broken=false,shared=false,touch=false) {
    const page=await browser.newPage({hasTouch:touch,isMobile:touch});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main><div class="default-chat-screen" style="height:300px"><div id="rows"><button data-omni-action="tag">tag</button><div data-inlay-inline-shot="42"><div class="inray-clip"><div class="inray-image-plane">image</div><button data-inray-fav="42">fav</button><button data-inray-del="42">delete</button><button data-inray-fs="42">open</button><button data-inray-refresh="42">reroll</button><button data-inray-history="pin">pin</button></div></div></div></div></main>');
    if(shared)await page.evaluate(()=>{
      const screen=document.querySelector('.default-chat-screen');
      screen.classList.add('flex-col-reverse');
      screen.style.overflow='auto';
      const rows=document.querySelector('#rows');
      rows.className='flex-col-reverse';
      rows.innerHTML='<article class="risu-chat" data-chat-index="3">'+rows.innerHTML+'</article>';
    });
    await page.addScriptTag({content:built.outputFiles[0].text});
    await page.evaluate(async({legacy,broken,source})=>{
      window.calls=[];window.wired=new WeakSet();window.stats={cb:0,read:0,active:0};
      let serial=0;
      class Safe {
        constructor(el){this.el=el;this.ids=new Map();}
        async createElement(tag){return new Safe(document.createElement(tag));}
        async matches(selector){stats.read++;return this.el.matches(selector);}
        async setInnerHTML(value){this.el.innerHTML=value;}
        async setTextContent(value){this.el.textContent=value;}
        async appendChild(child){this.el.appendChild(child.el);}
        async remove(){this.el.remove();}
        async getParent(){return this.el.parentElement?new Safe(this.el.parentElement):null;}
        async getOuterHTML(){stats.read++;return this.el.outerHTML;}
        async getBoundingClientRect(){stats.read++;return this.el.getBoundingClientRect();}
        async querySelector(s){stats.read++;const el=this.el.querySelector(s);return el?new Safe(el):null;}
        async querySelectorAll(s){stats.read++;return [...this.el.querySelectorAll(s)].map(el=>new Safe(el));}
        async setAttribute(name,value){if(!name.startsWith('x-'))throw Error(name);this.el.setAttribute(name,value);}
        async addEventListener(type,fn,opt) {
          const el=broken?document:this.el, id=String(++serial);
          const listener=e=>{stats.cb++;fn({type,clientX:e.clientX,clientY:e.clientY,button:e.button,buttons:e.buttons});};
          el.addEventListener(type,listener,opt);stats.active++;if(type==='click')wired.add(el);
          this.ids.set(id,()=>{el.removeEventListener(type,listener,opt);stats.active--;});return id;
        }
        async removeEventListener(type,id){this.ids.get(id)?.();this.ids.delete(id);}
      }
      const doc=new Safe(document.documentElement);
      window.risuai={getRootDocument:async()=>doc,onUnload:async fn=>{window.shutdown=fn;},
        createMutationObserver:async fn=>{const ob=new MutationObserver(fn);return {observe:async(n,o)=>ob.observe(n.el,o),disconnect:async()=>ob.disconnect()};}};
      await window.installHostInput(legacy);
      if(legacy)return;
      Object.assign(window,{t:{},omniBindModuleButton:async n=>({kind:n.el.dataset.omniAction,index:1}),
        runMsgChipAction:kind=>calls.push(kind),omniRelease:()=>{},omniHistoryHit:()=>calls.push('history'),
        omniChatImageAction:(doc,ev,node,kind)=>calls.push(kind)});
      window.stop=new Function(source+';return nxBindChatControls')()(window.__OMNI_INPUT__,doc,
        ev=>calls.push(ev.nxKind),()=>calls.push('up'),()=>calls.push('cancel'));
    },{legacy,broken,source:readFileSync('tools/vendor-patches/direct-input.js','utf8')});
    if(!legacy)await page.waitForFunction(n=>stats.active>=n,shared?8:12);
    return page;
  }
  try{
    const page=await open();
    const before=await page.evaluate(()=>({...stats}));
    for(let i=0;i<20;i++)await page.mouse.click(200,240);
    assert.deepEqual(await page.evaluate(()=>stats),before);
    for(const name of ['tag','fav','open','reroll','pin'])await page.getByText(name,{exact:true}).click();
    await page.mouse.move(10,35);await page.mouse.down();await page.mouse.move(300,230);await page.mouse.up();
    assert.deepEqual(await page.evaluate(()=>calls),['tag','fav','fs','up','refresh','up','history','image','up']);
    const retire=await page.evaluate(()=>{
      const node=document.querySelector('#rows');
      window.oldButton=node.querySelector('button');
      node.innerHTML='<button data-omni-action="next">next</button>';
      return stats.active;
    });
    await page.waitForFunction(n=>stats.active<n,retire);
    await page.evaluate(()=>{oldButton.click();document.querySelector('button').click();});
    assert.deepEqual(await page.evaluate(()=>calls.slice(9)),['next']);
    await page.evaluate(()=>{
      const button=document.querySelector('button');
      button.replaceWith(button.cloneNode(true));
    });
    await page.waitForFunction(()=>wired.has(document.querySelector('button')));
    await page.getByText('next',{exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>calls.slice(9)),['next','next']);
    await page.evaluate(async()=>{await stop();await shutdown();});
    assert.equal(await page.evaluate(()=>stats.active),0);
    const unsafe=await open(false,true);
    await unsafe.getByText('fav',{exact:true}).click();
    assert.ok(await unsafe.evaluate(()=>stats.cb>5),'old host sends one click to unrelated buttons');
    assert.deepEqual(await unsafe.evaluate(()=>calls),[],'never run delete, reroll or favorite on unrelated clicks');
    const compat=await open(true,true);
    assert.equal(await compat.evaluate(()=>typeof window.__OMNI_INPUT__),'undefined');
    for(const touch of [false,true]){
      const surface=await open(false,false,true,touch);
      const snapshot=await surface.evaluate(()=>({...stats}));
      await surface.evaluate(()=>{
        const rows=document.querySelector('#rows');
        const copy=rows.firstElementChild.cloneNode(true);
        for(let i=0;i<150;i++)rows.append(copy.cloneNode(true));
        rows.firstElementChild.replaceWith(copy.cloneNode(true));
        document.querySelector('article button').textContent='new';
      });
      await surface.mouse.move(12,55);
      await surface.mouse.wheel(0,360);
      await surface.waitForTimeout(1350);
      assert.deepEqual(await surface.evaluate(()=>stats),snapshot,'history insert, replacement, wheel and idle cause no button reads or listeners');
      const row=surface.locator('article').first();
      await row.scrollIntoViewIfNeeded();
      const hit=async name=>{const button=row.getByText(name,{exact:true});if(touch)await button.tap();else await button.click();};
      for(const name of ['new','fav','open','reroll','pin','image','image'])await hit(name);
      await surface.waitForFunction(()=>calls.length>=11);
      assert.deepEqual(await surface.evaluate(()=>calls),['tag','fav','fs','up','refresh','up','history','image','up','image','up']);
      await surface.evaluate(()=>{calls.length=0;});
      const area=await row.getByText('image',{exact:true}).boundingBox();
      await surface.mouse.move(area.x+10,area.y+5);
      await surface.mouse.down();
      await surface.waitForFunction(()=>calls[0]==='image');
      await surface.mouse.up();
      await surface.waitForFunction(()=>calls[1]==='up');
      await surface.evaluate(()=>{const n=document.querySelector('.inray-image-plane'); for(const type of ['pointerdown','pointercancel'])n.dispatchEvent(new PointerEvent(type,{bubbles:true}));});
      await surface.waitForTimeout(160);
      assert.deepEqual(await surface.evaluate(()=>calls),['image','up']);
      await surface.evaluate(async()=>{await stop();await shutdown();});
      assert.equal(await surface.evaluate(()=>stats.active),0);
    }
    const hover=await open(false,false,true);
    await hover.evaluate(async()=>{
      await stop();
      const rows=document.getElementById('rows');
      rows.innerHTML='<article class="risu-chat" data-chat-index="3"><button data-omnitts-kind="dialogue">A</button><button data-omnitts-kind="dialogue">B</button><p>text</p></article>';
      for(const button of rows.querySelectorAll('button'))button.style='display:block;height:50px;width:100px';
      window.stopTts=__OMNI_INPUT__.chat('[data-omnitts-kind]',async()=>async()=>{},undefined,{hover:n=>calls.push(n.el.innerText)});
    });
    await hover.waitForSelector('[x-omni-signal]',{state:'attached'});
    await hover.waitForTimeout(350);
    const counts=()=>hover.evaluate(()=>({...stats}));
    const idle=await counts();
    await hover.mouse.move(270,180);
    await hover.mouse.move(15,125);
    await hover.mouse.wheel(0,50);
    await hover.waitForTimeout(120);
    assert.deepEqual(await counts(),idle,'ordinary text and wheel do not cross the bridge');
    for(const [i,y] of [25,75,25].entries()){
      await hover.mouse.move(20,y);
      await hover.waitForFunction(i=>calls.length>i,i);
    }
    await hover.mouse.move(220,110);
    await hover.waitForTimeout(120);
    assert.deepEqual(await hover.evaluate(()=>calls),['A','B','A'],'direct hover transitions play once each');
    await hover.evaluate(async()=>{await stopTts();await shutdown();});
    assert.equal(await hover.locator('[x-omni-signal]').count(),0);
    assert.equal((await counts()).active,0);
    const waits=await open(false,false,true);
    await waits.evaluate(()=>{
      const rule=waitDisplayRegexScript();
      const slot='[[@inraywait::b1::832::1216]]'.replace(new RegExp(rule.in,'g'),rule.out);
      document.querySelector('#rows').innerHTML=[3,2].map(i=>'<article class="risu-chat" data-chat-index="'+i+'">'+slot+'</article>').join('');
      window.restore=hideJobControls('job',{inline_wait:'b1',message_index:3});
    });
    const frames=waits.locator('article [data-inray-actions]');
    await frames.first().waitFor({state:'hidden'});
    assert.equal(await frames.count(),2);
    assert.ok(await frames.last().isVisible(),'other replies can have the same slot number');
    await waits.evaluate(()=>restore());
    await frames.first().waitFor({state:'visible'});
    const one=await frames.first().locator('button').first().boundingBox();
    const all=await frames.first().locator('button').last().boundingBox();
    assert.ok(one.height>30 && Math.abs(one.height-all.height)<1 && Math.abs(one.y+one.height-all.y)<1);
    await waits.evaluate(()=>{window.undo=hideBatchControls(3);});
    await frames.first().waitFor({state:'hidden'});
    await waits.evaluate(()=>undo());
    await frames.first().waitFor({state:'visible'});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
